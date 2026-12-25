import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator, RequestContextStore } from '@elevage/common';
import type { DomainEvent } from '@elevage/contracts';
import type { DomainFact } from '../../domain/domain-fact';
import type { Prisma } from '../prisma/generated/client';

/** Transforme les faits du domaine en lignes d'outbox, écrites dans la même transaction que les données. La ferme sert de clé de partition. */
@Injectable()
export class OutboxWriter {
  constructor(private readonly ids: IdGenerator, private readonly clock: Clock) {}
  rows(facts: DomainFact[]): Array<{ id: string; type: string; payload: Prisma.InputJsonValue }> {
    const correlationId = RequestContextStore.correlationId();
    return facts.map((f) => {
      const farmId = typeof f.payload.farmId === 'string' ? f.payload.farmId : null;
      const event: DomainEvent = { id: this.ids.next(), type: f.type, version: 1, occurredAt: this.clock.now().toISOString(), farmId, actorId: f.actorId ?? null, correlationId, payload: f.payload };
      return { id: event.id, type: event.type, payload: event as unknown as Prisma.InputJsonValue };
    });
  }
}
