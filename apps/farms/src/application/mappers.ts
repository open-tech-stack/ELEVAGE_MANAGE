import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { Batch } from '../domain/batch.entity';
import { Farm } from '../domain/farm.entity';
import { Member } from '../domain/member.entity';
import { BatchView, FarmRole, FarmView, MemberView } from './views';

@Injectable()
export class FarmsMapper {
  constructor(private readonly clock: Clock) {}
  farm(f: Farm, myRole: FarmRole): FarmView {
    const s = f.snapshot;
    return { id: s.id, ownerId: s.ownerId, name: s.name, location: s.location, notes: s.notes, myRole, suspended: f.isSuspended, suspendedReason: s.suspendedReason, settings: { lateAfterHours: s.lateAfterHours, lowStockDays: s.lowStockDays, mortalityAlertPct: s.mortalityAlertPct, supervisorSeesMargin: s.supervisorSeesMargin }, createdAt: s.createdAt.toISOString() };
  }
  member(m: Member, withPay: boolean): MemberView {
    const s = m.snapshot;
    return {
      id: s.id, farmId: s.farmId, userId: s.userId, name: s.name, phone: s.phone, role: s.role, scopeSpecies: [...s.scopeSpecies], scopeBatchIds: [...s.scopeBatchIds], active: s.active, createdAt: s.createdAt.toISOString(),
      ...(withPay && { remuneration: { amount: s.salaryAmount, period: s.salaryPeriod } }),
    };
  }
  batch(b: Batch): BatchView {
    const s = b.snapshot;
    return { id: s.id, farmId: s.farmId, species: s.species, name: s.name, initialCount: s.initialCount, startedOn: s.startedOn.toISOString().slice(0, 10), status: s.status, closedOn: s.closedOn?.toISOString().slice(0, 10) ?? null, ageDays: b.ageDays(this.clock.now()), notes: s.notes, building: s.building, saleDay: s.saleDay, salePrice: s.salePrice, priceFeed: s.priceFeed, priceYoung: s.priceYoung };
  }
}
