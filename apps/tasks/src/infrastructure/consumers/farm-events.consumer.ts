import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { FarmEvents, type DomainEvent } from '@elevage/contracts';
import { EventBus } from '@elevage/messaging';
import { TaskRepository } from '../../domain/ports/ports';

/** Garde les tâches cohérentes avec la ferme : membre retiré ou suspendu = ses tâches à faire n'ont plus de responsable ; ferme supprimée = tâches supprimées. */
@Injectable()
export class FarmEventsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger('FarmEventsConsumer');
  constructor(private readonly bus: EventBus, private readonly tasks: TaskRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.bus.subscribe({ group: 'tasks', types: [FarmEvents.MemberRemoved, FarmEvents.MemberUpdated, FarmEvents.FarmDeleted], handler: (e) => this.handle(e) });
  }

  async handle(event: DomainEvent): Promise<void> {
    const p = event.payload as { farmId?: string; userId?: string; active?: boolean };
    if (!p.farmId) return;
    if (event.type === FarmEvents.FarmDeleted) this.logger.log(`Ferme supprimée : ${await this.tasks.deleteByFarm(p.farmId)} tâche(s) supprimée(s)`);
    else if (p.userId && (event.type === FarmEvents.MemberRemoved || p.active === false)) this.logger.log(`Membre retiré : ${await this.tasks.unassignMember(p.farmId, p.userId)} tâche(s) sans responsable`);
  }
}
