import type { NotificationKind, SmsStatus } from '@elevage/contracts';

export interface SmsProps { id: string; userId: string; phone: string | null; text: string; kind: NotificationKind; status: SmsStatus; provider: string; error: string | null; dedupeKey: string; createdAt: Date; sentAt: Date | null }

/** Un SMS de la boîte d'envoi : envoyé (ou simulé), échoué ou ignoré (préférence désactivée, numéro introuvable). */
export class SmsMessage {
  private constructor(private props: SmsProps) {}
  static restore(p: SmsProps): SmsMessage { return new SmsMessage({ ...p }); }
  static create(i: { id: string; userId: string; kind: NotificationKind; text: string; dedupeKey: string; provider: string; now: Date }): SmsMessage {
    return new SmsMessage({ id: i.id, userId: i.userId, phone: null, text: i.text.slice(0, 320), kind: i.kind, status: 'SKIPPED', provider: i.provider, error: null, dedupeKey: i.dedupeKey, createdAt: i.now, sentAt: null });
  }
  get id() { return this.props.id; }
  get snapshot(): Readonly<SmsProps> { return this.props; }
  sent(phone: string, now: Date): void { this.props.phone = phone; this.props.status = 'SENT'; this.props.sentAt = now; this.props.error = null; }
  failed(phone: string | null, error: string): void { this.props.phone = phone; this.props.status = 'FAILED'; this.props.error = error.slice(0, 300); }
  skipped(reason: string): void { this.props.status = 'SKIPPED'; this.props.error = reason; }
}
