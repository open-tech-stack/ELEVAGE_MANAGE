import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import type { Care } from '../domain/care.entity';
import { dayOf, isoDay } from '../domain/day';
import type { Incident } from '../domain/incident.entity';
import type { Mortality } from '../domain/mortality.entity';
import { CareView, IncidentView, MortalityView } from './views';

const day = (d: Date | null): string | null => (d ? isoDay(d) : null);

@Injectable()
export class HealthMapper {
  constructor(private readonly clock: Clock) {}

  incident(i: Incident): IncidentView {
    const s = i.snapshot;
    return {
      id: s.id, farmId: s.farmId, batchId: s.batchId, category: s.category, severity: s.severity, status: s.status, title: s.title, description: s.description, affectedCount: s.affectedCount,
      observedOn: isoDay(s.observedOn), reportedBy: s.reportedBy, createdAt: s.createdAt.toISOString(), resolvedOn: day(s.resolvedOn), resolvedBy: s.resolvedBy, resolutionNote: s.resolutionNote, checklist: s.checklist,
    };
  }
  mortality(m: Mortality): MortalityView {
    const s = m.snapshot;
    return { id: s.id, farmId: s.farmId, batchId: s.batchId, count: s.count, cause: s.cause, occurredOn: isoDay(s.occurredOn), note: s.note, incidentId: s.incidentId, recordedBy: s.recordedBy, createdAt: s.createdAt.toISOString() };
  }
  care(c: Care): CareView {
    const s = c.snapshot;
    return {
      id: s.id, farmId: s.farmId, batchId: s.batchId, incidentId: s.incidentId, kind: s.kind, productName: s.productName, administeredOn: isoDay(s.administeredOn), withdrawalDays: s.withdrawalDays,
      withdrawalEndsOn: day(s.withdrawalEndsOn), withdrawalActive: !!s.withdrawalEndsOn && s.withdrawalEndsOn.getTime() >= dayOf(this.clock.now()).getTime(), nextDueOn: day(s.nextDueOn),
      followUpOpen: s.followUpOpen, note: s.note, recordedBy: s.recordedBy, createdAt: s.createdAt.toISOString(),
    };
  }
}
