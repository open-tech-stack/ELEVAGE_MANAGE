import type { Species } from '@elevage/contracts';
import { Batch } from '../../domain/batch.entity';
import { Farm } from '../../domain/farm.entity';
import { Member } from '../../domain/member.entity';
import type { Batch as BatchRow, Farm as FarmRow, Member as MemberRow } from '../prisma/generated/client';

export const FarmMapper = {
  toDomain: (r: FarmRow): Farm => Farm.restore({ id: r.id, ownerId: r.ownerId, name: r.name, location: r.location, notes: r.notes, suspendedAt: r.suspendedAt, suspendedReason: r.suspendedReason, lateAfterHours: r.lateAfterHours, lowStockDays: r.lowStockDays, mortalityAlertPct: r.mortalityAlertPct, supervisorSeesMargin: r.supervisorSeesMargin, createdAt: r.createdAt, updatedAt: r.updatedAt }),
  toRow: (f: Farm) => ({ ...f.snapshot }),
};

export const MemberMapper = {
  toDomain: (r: MemberRow): Member => Member.restore({
    id: r.id, farmId: r.farmId, ownerId: r.ownerId, userId: r.userId, name: r.name, phone: r.phone, role: r.role, scopeSpecies: r.scopeSpecies as unknown as Species[], scopeBatchIds: r.scopeBatchIds as unknown as string[],
    salaryAmount: r.salaryAmount, salaryPeriod: r.salaryPeriod, active: r.active, createdAt: r.createdAt, updatedAt: r.updatedAt,
  }),
  toRow: (m: Member) => { const s = m.snapshot; return { ...s, scopeSpecies: s.scopeSpecies as string[], scopeBatchIds: s.scopeBatchIds }; },
};

export const BatchMapper = {
  toDomain: (r: BatchRow): Batch => Batch.restore({ id: r.id, farmId: r.farmId, ownerId: r.ownerId, species: r.species as Species, name: r.name, initialCount: r.initialCount, startedOn: r.startedOn, status: r.status, closedOn: r.closedOn, notes: r.notes, building: r.building, saleDay: r.saleDay, salePrice: r.salePrice, priceFeed: r.priceFeed, priceYoung: r.priceYoung, createdAt: r.createdAt, updatedAt: r.updatedAt }),
  toRow: (b: Batch) => ({ ...b.snapshot }),
};
