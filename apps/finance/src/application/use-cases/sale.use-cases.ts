import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { FeatureKey, type Page, type SaleKind } from '@elevage/contracts';
import { SaleNotFoundError } from '../../domain/errors';
import { PageRequest, SaleRepository, WithdrawalPort } from '../../domain/ports/ports';
import { Sale } from '../../domain/sale.entity';
import { FinanceMapper } from '../mappers';
import { FinanceAccess } from '../services/finance-access.service';
import { SaleResultView, SaleView, WithdrawalWarning } from '../views';
import type { Caller } from './expense.use-cases';

/** Enregistre une vente. Si des animaux sont vendus pendant un délai d'attente saisi dans le carnet de santé, la vente est enregistrée mais un avertissement est renvoyé : c'est le propriétaire qui décide. */
@Injectable()
export class RecordSaleUseCase {
  constructor(private readonly access: FinanceAccess, private readonly sales: SaleRepository, private readonly withdrawals: WithdrawalPort, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}

  async execute(c: Caller & { farmId: string; kind: SaleKind; label: string; quantity: number; unitPrice: number; buyerName?: string | null; soldOn?: Date; note?: string | null; batchId?: string | null }): Promise<SaleResultView> {
    const farm = await this.access.owner(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    const now = this.clock.now();
    const sale = Sale.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, batchId: c.batchId, kind: c.kind, label: c.label, quantity: c.quantity, unitPrice: c.unitPrice, buyerName: c.buyerName, soldOn: c.soldOn ?? now, note: c.note, recordedBy: c.userId, now });
    await this.sales.save(sale);
    const { warnings, checked } = await this.check(sale, c.bearer);
    return { sale: this.mapper.sale(sale), warnings, warningsChecked: checked };
  }

  private async check(sale: Sale, bearer: string): Promise<{ warnings: WithdrawalWarning[]; checked: boolean }> {
    if (sale.snapshot.kind !== 'ANIMALS') return { warnings: [], checked: true };
    const r = await this.withdrawals.active(sale.snapshot.farmId, bearer);
    const batchId = sale.snapshot.batchId;
    const relevant = r.items.filter((w) => w.batchId === null || batchId === null || w.batchId === batchId);
    return { warnings: relevant.map((w) => ({ code: 'WITHDRAWAL_ACTIVE', batchId: w.batchId, productName: w.productName, withdrawalEndsOn: w.withdrawalEndsOn, daysLeft: w.daysLeft })), checked: r.available };
  }
}

@Injectable()
export class SaleLoader {
  constructor(private readonly access: FinanceAccess, private readonly sales: SaleRepository) {}
  async load(id: string, bearer: string) {
    const sale = await this.sales.find(id);
    if (!sale) throw new SaleNotFoundError();
    const farm = await this.access.ownerOf(sale.snapshot.farmId, bearer, () => new SaleNotFoundError());
    return { sale, farm };
  }
}

@Injectable()
export class UpdateSaleUseCase {
  constructor(private readonly loader: SaleLoader, private readonly access: FinanceAccess, private readonly sales: SaleRepository, private readonly clock: Clock, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { saleId: string; kind?: SaleKind; label?: string; quantity?: number; unitPrice?: number; buyerName?: string | null; soldOn?: Date; note?: string | null; batchId?: string | null }): Promise<SaleView> {
    const { sale, farm } = await this.loader.load(c.saleId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    if (c.batchId) await this.access.batch(farm, c.batchId, c.bearer);
    sale.update({ kind: c.kind, label: c.label, quantity: c.quantity, unitPrice: c.unitPrice, buyerName: c.buyerName, soldOn: c.soldOn, note: c.note, batchId: c.batchId }, this.clock.now());
    await this.sales.save(sale);
    return this.mapper.sale(sale);
  }
}

@Injectable()
export class DeleteSaleUseCase {
  constructor(private readonly loader: SaleLoader, private readonly access: FinanceAccess, private readonly sales: SaleRepository) {}
  async execute(c: Caller & { saleId: string }): Promise<void> {
    const { sale, farm } = await this.loader.load(c.saleId, c.bearer);
    await this.access.writable(farm.ownerId, FeatureKey.Finance);
    sale.markDeleted(c.userId);
    await this.sales.delete(sale);
  }
}

@Injectable()
export class ListSalesUseCase {
  constructor(private readonly access: FinanceAccess, private readonly sales: SaleRepository, private readonly mapper: FinanceMapper) {}
  async execute(c: Caller & { farmId: string; kind?: string; batchId?: string; from?: Date; to?: Date; page: PageRequest }): Promise<Page<SaleView>> {
    await this.access.owner(c.farmId, c.bearer);
    const r = await this.sales.search({ farmId: c.farmId, kind: c.kind, batchId: c.batchId, from: c.from, to: c.to }, c.page);
    return { items: r.items.map((s) => this.mapper.sale(s)), meta: r.meta };
  }
}
