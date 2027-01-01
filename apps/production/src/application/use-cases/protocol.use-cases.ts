import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '@elevage/common';
import { dayOf, DAY_MS } from '../../domain/day';
import { ProtocolAlreadyAppliedError, ProtocolSpeciesMismatchError, TemplateNotFoundError } from '../../domain/errors';
import { ProtocolApplicationRepository, TasksPort, TemplateValidationRepository, TemplateValidationView } from '../../domain/ports/ports';
import { PROTOCOLS } from '../../domain/protocols/protocols.data';
import { planProtocol } from '../../domain/protocols/protocol-planner';
import type { ProtocolTemplate } from '../../domain/protocols/protocol.types';
import { ProductionAccess } from '../services/production-access.service';
import type { Caller } from './caller';

export const findTemplate = (code: string): ProtocolTemplate => {
  const t = PROTOCOLS.find((p) => p.code === code.toLowerCase());
  if (!t) throw new TemplateNotFoundError();
  return t;
};

@Injectable()
export class ListProtocolsUseCase { execute(): ProtocolTemplate[] { return PROTOCOLS; } }

@Injectable()
export class GetProtocolUseCase { execute(code: string): ProtocolTemplate { return findTemplate(code); } }

export interface ProtocolApplyResult { batchId: string; templateCode: string; templateVersion: number; tasksCreated: number }

/**
 * Applique le protocole de l'espèce à un lot : crée les tâches datées dans le service tasks (avec le jeton du responsable, donc avec ses droits).
 * Les tâches déjà échues ne sont pas créées, sauf demande (`includePast`). Une seule application par lot. Si le service des tâches échoue en route, l'application est annulée côté production et peut être relancée :
 * les tâches déjà créées restent visibles et sont à supprimer ou à garder.
 */
@Injectable()
export class ApplyProtocolUseCase {
  private readonly logger = new Logger('ApplyProtocol');
  constructor(private readonly access: ProductionAccess, private readonly applications: ProtocolApplicationRepository, private readonly tasks: TasksPort, private readonly clock: Clock) {}

  async execute(c: Caller & { farmId: string; batchId: string; assigneeId?: string; includePast?: boolean }): Promise<ProtocolApplyResult> {
    const farm = await this.access.manager(c.farmId, c.bearer);
    await this.access.writable(farm.ownerId);
    const batch = await this.access.batch(farm, c.batchId, c.bearer, { active: true });
    const template = PROTOCOLS.find((t) => t.species === batch.species);
    if (!template) throw new ProtocolSpeciesMismatchError();
    const claimed = await this.applications.claim({ batchId: batch.id, farmId: farm.farmId, templateCode: template.code, templateVersion: template.version, tasksCreated: 0, appliedBy: c.userId, appliedAt: this.clock.now() });
    if (!claimed) throw new ProtocolAlreadyAppliedError();
    const today = dayOf(this.clock.now());
    const cycleDay = Math.floor((today.getTime() - batch.startedOn.getTime()) / DAY_MS) + 1;
    const planned = planProtocol(template, batch, c.includePast ? -Infinity : cycleDay);
    let created = 0;
    try {
      for (const t of planned) {
        await this.tasks.create({ farmId: farm.farmId, batchId: batch.id, title: t.title, description: t.description, category: t.category, priority: t.priority, dueAt: t.dueAt.toISOString(), recurrence: t.recurrence, proofRequired: t.proofRequired, ...(c.assigneeId && { assigneeId: c.assigneeId }) }, c.bearer);
        created++;
      }
    } catch (err) {
      this.logger.warn(`Protocole interrompu après ${created}/${planned.length} tâche(s) : ${(err as Error).message}`);
      await this.applications.release(batch.id);
      throw err;
    }
    await this.applications.update(batch.id, created);
    return { batchId: batch.id, templateCode: template.code, templateVersion: template.version, tasksCreated: created };
  }
}

/** Validation par Open Numeric : rattachée à la version du protocole au moment de la validation, elle tombe si le protocole change. */
export interface TemplateStatus { code: string; version: number; validatedBy: string | null; validatedAt: Date | null }

@Injectable()
export class ListTemplateStatusUseCase {
  constructor(private readonly validations: TemplateValidationRepository) {}
  async execute(): Promise<TemplateStatus[]> {
    const done = new Map((await this.validations.list()).map((v) => [v.code, v]));
    return PROTOCOLS.map((t) => { const v = done.get(t.code); const ok = v && v.version === t.version;
      return { code: t.code, version: t.version, validatedBy: ok ? v.validatedBy : null, validatedAt: ok ? v.validatedAt : null }; });
  }
}

@Injectable()
export class ValidateTemplateUseCase {
  constructor(private readonly validations: TemplateValidationRepository, private readonly clock: Clock) {}
  async execute(i: { code: string; validatedBy: string; userId: string }): Promise<TemplateStatus> {
    const t = findTemplate(i.code);
    const v: TemplateValidationView & { userId: string } = { code: t.code, version: t.version, validatedBy: i.validatedBy.trim(), validatedAt: this.clock.now(), userId: i.userId };
    await this.validations.save(v);
    return { code: t.code, version: t.version, validatedBy: v.validatedBy, validatedAt: v.validatedAt };
  }
}
