import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator, ValidationError } from '@elevage/common';
import { StockMoveKind, type Page } from '@elevage/contracts';
import { dayOf } from '../../domain/day';
import { ProductionNotAllowedError, StockItemNotFoundError, StockNameTakenError } from '../../domain/errors';
import { PageRequest, StockMovePlan, StockRepository } from '../../domain/ports/ports';
import { StockItem } from '../../domain/stock-item.entity';
import { ProductionMapper } from '../mappers';
import { ProductionAccess } from '../services/production-access.service';
import { StockItemView, StockMoveView } from '../views';
import type { Caller } from './caller';

@Injectable()
export class ListStockUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { farmId: string }): Promise<StockItemView[]> {
    await this.access.farm(c.farmId, c.bearer);
    return (await this.stock.listItems(c.farmId)).map((i) => this.mapper.stockItem(i));
  }
}

/** Crée un article de stock. Une quantité de départ crée aussi son mouvement d'entrée (« Stock initial »). */
@Injectable()
export class CreateStockItemUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { farmId: string; species: string; name: string; unit: string; qty?: number; dailyUse?: number; unitCost?: number }): Promise<StockItemView> {
    const farm = await this.access.manager(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (await this.stock.nameTaken(farm.farmId, c.name)) throw new StockNameTakenError();
    const now = this.clock.now();
    const item = StockItem.create({ id: this.ids.next(), farmId: farm.farmId, ownerId: farm.ownerId, species: c.species, name: c.name, unit: c.unit, qty: c.qty, dailyUse: c.dailyUse, unitCost: c.unitCost, now });
    const opening: StockMovePlan | null = item.snapshot.qty > 0 ? { id: this.ids.next(), itemId: item.id, farmId: farm.farmId, kind: StockMoveKind.Receipt, delta: item.snapshot.qty, label: 'Stock initial', occurredOn: dayOf(now), batchEventId: null, recordedBy: c.userId } : null;
    await this.stock.createItem(item, opening);
    return this.mapper.stockItem(item);
  }
}

@Injectable()
export class UpdateStockItemUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly clock: Clock, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { itemId: string; name?: string; unit?: string; species?: string; dailyUse?: number; unitCost?: number }): Promise<StockItemView> {
    const item = await this.load(c.itemId, c.bearer);
    const farm = await this.access.manager(item.snapshot.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    if (c.name !== undefined && (await this.stock.nameTaken(farm.farmId, c.name, item.id))) throw new StockNameTakenError();
    item.update({ name: c.name, unit: c.unit, species: c.species, dailyUse: c.dailyUse, unitCost: c.unitCost }, this.clock.now());
    await this.stock.saveItem(item);
    return this.mapper.stockItem((await this.stock.findItem(item.id))!);
  }
  private async load(id: string, bearer: string): Promise<StockItem> {
    const i = await this.stock.findItem(id);
    if (!i) throw new StockItemNotFoundError();
    await this.access.farmOf(i.snapshot.farmId, bearer, () => new StockItemNotFoundError());
    return i;
  }
}

@Injectable()
export class DeleteStockItemUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository) {}
  async execute(c: Caller & { itemId: string }): Promise<void> {
    const i = await this.stock.findItem(c.itemId);
    if (!i) throw new StockItemNotFoundError();
    const farm = await this.access.farmOf(i.snapshot.farmId, c.bearer, () => new StockItemNotFoundError());
    if (farm.myRole === 'AGENT') throw new ProductionNotAllowedError();
    await this.access.writable(farm.ownerId);
    await this.stock.deleteItem(i.id);
  }
}

/** Entrée de stock (réception notée) ou ajustement d'inventaire. Aucun paiement : la plateforme n'achète ni ne vend. */
@Injectable()
export class MoveStockUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { itemId: string; kind: 'RECEIPT' | 'ADJUST'; qty: number; label?: string; occurredOn?: Date }): Promise<StockItemView> {
    const item = await this.stock.findItem(c.itemId);
    if (!item) throw new StockItemNotFoundError();
    const farm = await this.access.farmOf(item.snapshot.farmId, c.bearer, () => new StockItemNotFoundError());
    if (farm.myRole === 'AGENT') throw new ProductionNotAllowedError();
    await this.access.writable(farm.ownerId);
    if (!Number.isFinite(c.qty) || c.qty === 0 || Math.abs(c.qty) > 10_000_000) throw new ValidationError('La quantité doit être un nombre non nul');
    if (c.kind === StockMoveKind.Receipt && c.qty < 0) throw new ValidationError('Une entrée de stock doit être positive (utilisez un ajustement pour retirer)');
    const label = c.label?.trim() || (c.kind === StockMoveKind.Receipt ? 'Entrée de stock' : 'Ajustement d\u2019inventaire');
    if (label.length > 120) throw new ValidationError('Le libellé est limité à 120 caractères');
    await this.stock.applyMove({ id: this.ids.next(), itemId: item.id, farmId: farm.farmId, kind: c.kind, delta: c.qty, label, occurredOn: c.occurredOn ?? dayOf(this.clock.now()), batchEventId: null, recordedBy: c.userId });
    return this.mapper.stockItem((await this.stock.findItem(item.id))!);
  }
}

@Injectable()
export class ListStockMovesUseCase {
  constructor(private readonly access: ProductionAccess, private readonly stock: StockRepository, private readonly mapper: ProductionMapper) {}
  async execute(c: Caller & { farmId: string; itemId?: string; page: PageRequest }): Promise<Page<StockMoveView>> {
    await this.access.farm(c.farmId, c.bearer);
    const r = await this.stock.listMoves({ farmId: c.farmId, itemId: c.itemId }, c.page);
    return { items: r.items.map((m) => this.mapper.stockMove(m)), meta: r.meta };
  }
}
