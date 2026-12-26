import type { NotificationKind } from '@elevage/contracts';

export interface NotificationProps {
  id: string; userId: string; kind: NotificationKind; title: string; body: string; data: Record<string, unknown>; dedupeKey: string; readAt: Date | null; createdAt: Date;
}

/** Ce qu'un événement demande d'envoyer à un destinataire : une notification dans l'application, et parfois un SMS. */
export interface NotificationDraft { userId: string; kind: NotificationKind; title: string; body: string; data: Record<string, unknown>; sms?: string }

export class Notification {
  private constructor(private props: NotificationProps) {}
  static restore(p: NotificationProps): Notification { return new Notification({ ...p }); }
  static create(d: NotificationDraft & { id: string; eventId: string; now: Date }): Notification {
    return new Notification({ id: d.id, userId: d.userId, kind: d.kind, title: d.title.slice(0, 120), body: d.body.slice(0, 500), data: d.data, dedupeKey: `${d.eventId}:${d.userId}`, readAt: null, createdAt: d.now });
  }
  get id() { return this.props.id; }
  get userId() { return this.props.userId; }
  get snapshot(): Readonly<NotificationProps> { return this.props; }
  markRead(now: Date): void { if (!this.props.readAt) this.props.readAt = now; }
}
