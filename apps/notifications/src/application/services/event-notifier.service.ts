import { Injectable, Logger } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { NotificationKind, type DomainEvent } from '@elevage/contracts';
import { Notification, NotificationDraft } from '../../domain/notification.entity';
import { AccountPort, NotificationRepository, PreferenceRepository, SmsProvider, SmsRepository } from '../../domain/ports/ports';
import { SmsMessage } from '../../domain/sms.entity';
import { draftsFor } from '../../domain/templates';

/**
 * Transforme un événement en notifications et en SMS.
 * Un événement livré deux fois ne produit rien de plus (clé « événement : destinataire »).
 * Un SMS qui échoue n'annule pas la notification dans l'application : il est gardé « échoué » dans la boîte d'envoi.
 */
@Injectable()
export class EventNotifier {
  private readonly logger = new Logger('EventNotifier');
  constructor(
    private readonly notifications: NotificationRepository, private readonly sms: SmsRepository, private readonly prefs: PreferenceRepository, private readonly accounts: AccountPort,
    private readonly provider: SmsProvider, private readonly ids: IdGenerator, private readonly clock: Clock,
  ) {}

  async handle(event: DomainEvent): Promise<number> {
    let created = 0;
    for (const draft of draftsFor(event)) {
      const now = this.clock.now();
      // Un protocole crée une dizaine de tâches d'un coup : une seule notification regroupée plutôt qu'une par tâche.
      if (draft.kind === NotificationKind.TaskAssigned) {
        const title = String(draft.data?.title ?? '');
        if (await this.notifications.mergeAssigned(draft.userId, event.id, title, new Date(now.getTime() - 120_000))) { created += 1; continue; }
        draft.data = { ...draft.data, count: 1, first: title, eventIds: [event.id] };
      }
      const n = Notification.create({ ...draft, id: this.ids.next(), eventId: event.id, now });
      if (!(await this.notifications.insertIfNew(n))) continue;
      created += 1;
      if (draft.sms) await this.sendSms(draft, n.snapshot.dedupeKey, now);
    }
    return created;
  }

  private async sendSms(draft: NotificationDraft, dedupeKey: string, now: Date): Promise<void> {
    const msg = SmsMessage.create({ id: this.ids.next(), userId: draft.userId, kind: draft.kind, text: draft.sms!, dedupeKey, provider: this.provider.name, now });
    if (!(await this.sms.insertIfNew(msg))) return;
    try {
      if (!(await this.prefs.smsEnabled(draft.userId))) msg.skipped('SMS désactivés par l\u2019utilisateur');
      else {
        const contact = await this.accounts.contact(draft.userId);
        if (!contact) msg.skipped('Compte introuvable');
        else if (!contact.active) msg.skipped('Compte bloqué');
        else {
          const r = await this.provider.send(contact.phone, draft.sms!);
          if (r.ok) msg.sent(contact.phone, this.clock.now()); else msg.failed(contact.phone, r.error ?? 'Échec du fournisseur');
        }
      }
    } catch (e) {
      this.logger.warn(`SMS non envoyé : ${(e as Error).message}`);
      msg.failed(null, (e as Error).message);
    }
    await this.sms.save(msg);
  }
}
