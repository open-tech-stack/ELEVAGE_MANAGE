import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page, StockMoveKind } from '@elevage/contracts';
import { StockInsufficientError } from '../../domain/errors';
import { PageRequest, StockMovePlan, StockMoveRecord, StockRepository } from '../../domain/ports/ports';
import { StockItem } from '../../domain/stock-item.entity';
import type { Prisma, StockItem as ItemRow, StockMove as MoveRow } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

type Tx = Prisma.TransactionClient;

const toItem = (r: ItemRow): StockItem => StockItem.restore({ id: r.id, farmId: r.farmId, ownerId: r.ownerId, species: r.species, name: r.name, unit: r.unit, qty: r.qty, dailyUse: r.dailyUse, unitCost: r.unitCost, createdAt: r.createdAt, updatedAt: r.updatedAt });
const toMove = (r: MoveRow): StockMoveRecord => ({ id: r.id, itemId: r.itemId, farmId: r.farmId, kind: r.kind as StockMoveKind, delta: r.delta, label: r.label, occurredOn: r.occurredOn, batchEventId: r.batchEventId, recordedBy: r.recordedBy, createdAt: r.createdAt });
export const moveData = (p: StockMovePlan) => ({ id: p.id, itemId: p.itemId, farmId: p.farmId, kind: p.kind, delta: p.delta, label: p.label, occurredOn: p.occurredOn, batchEventId: p.batchEventId, recordedBy: p.recordedBy });

@Injectable()
export class PrismaStockRepository extends StockRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async findItem(id: string): Promise<StockItem | null> { const r = await this.prisma.stockItem.findUnique({ where: { id } }); return r ? toItem(r) : null; }
  async listItems(farmId: string): Promise<StockItem[]> { return (await this.prisma.stockItem.findMany({ where: { farmId }, orderBy: { name: 'asc' } })).map(toItem); }
  async nameTaken(farmId: string, name: string, exceptId?: string): Promise<boolean> {
    return (await this.prisma.stockItem.count({ where: { farmId, name: { equals: name.trim(), mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) } })) > 0;
  }

  async createItem(item: StockItem, opening: StockMovePlan | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.stockItem.create({ data: { ...item.snapshot } });
      if (opening) await tx.stockMove.create({ data: moveData(opening) });
    });
  }
  async saveItem(item: StockItem): Promise<void> {
    const s = item.snapshot;
    // La quantité n'est jamais écrasée ici : elle ne change que par les mouvements.
    await this.prisma.stockItem.update({ where: { id: s.id }, data: { species: s.species, name: s.name, unit: s.unit, dailyUse: s.dailyUse, unitCost: s.unitCost } });
  }
  async deleteItem(id: string): Promise<void> {
    await this.prisma.$transaction([this.prisma.stockMove.deleteMany({ where: { itemId: id } }), this.prisma.stockItem.delete({ where: { id } })]);
  }

  async applyMove(plan: StockMovePlan): Promise<number> { return this.prisma.$transaction((tx) => this.applyMoveIn(tx, plan)); }

  /** Mise à jour atomique : la condition qty >= sortie est évaluée par la base, donc deux distributions simultanées ne peuvent pas passer sous zéro. */
  async applyMoveIn(tx: Tx, plan: StockMovePlan): Promise<number> {
    const done = await tx.stockItem.updateMany({ where: { id: plan.itemId, farmId: plan.farmId, ...(plan.delta < 0 && { qty: { gte: -plan.delta } }) }, data: { qty: { increment: plan.delta } } });
    if (done.count === 0) {
      const item = await tx.stockItem.findFirst({ where: { id: plan.itemId, farmId: plan.farmId } });
      throw new StockInsufficientError(item?.qty ?? 0, item?.unit ?? '');
    }
    await tx.stockMove.create({ data: moveData(plan) });
    const events = plan.facts?.length ? this.outbox.rows(plan.facts) : [];
    if (events.length) await tx.outboxEvent.createMany({ data: events });
    const after = await tx.stockItem.findUniqueOrThrow({ where: { id: plan.itemId } });
    // Évite les résidus de virgule flottante (0,1 + 0,2) : la quantité est arrondie au gramme près.
    const rounded = Math.round(after.qty * 1000) / 1000;
    if (rounded !== after.qty) await tx.stockItem.update({ where: { id: plan.itemId }, data: { qty: rounded } });
    return rounded;
  }

  async listMoves(f: { farmId: string; itemId?: string }, page: PageRequest): Promise<Page<StockMoveRecord>> {
    const where = { farmId: f.farmId, ...(f.itemId && { itemId: f.itemId }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.stockMove.count({ where }),
      this.prisma.stockMove.findMany({ where, orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toMove), total, page);
  }
  async deleteByFarm(farmId: string): Promise<number> {
    const [, items] = await this.prisma.$transaction([this.prisma.stockMove.deleteMany({ where: { farmId } }), this.prisma.stockItem.deleteMany({ where: { farmId } })]);
    return items.count;
  }
}
