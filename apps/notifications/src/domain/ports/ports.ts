import type { Page } from '@elevage/contracts';
import type { Announcement } from '../announcement.entity';
import type { Notification } from '../notification.entity';
import type { SmsMessage } from '../sms.entity';

export interface PageRequest { page: number; pageSize: number }

export abstract class NotificationRepository {
  abstract find(id: string): Promise<Notification | null>;
  abstract search(userId: string, unreadOnly: boolean, page: PageRequest): Promise<Page<Notification>>;
  /** Faux si une notification existe déjà pour cet événement et ce destinataire. */
  abstract insertIfNew(n: Notification): Promise<boolean>;
  /** Ajoute la tâche à la dernière notification « nouvelle tâche » non lue, si elle date de moins de `since`. Faux : rien à regrouper. */
  abstract mergeAssigned(userId: string, eventId: string, title: string, since: Date): Promise<boolean>;
  abstract save(n: Notification): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract markAllRead(userId: string, now: Date): Promise<number>;
  abstract countUnread(userId: string): Promise<number>;
}

export abstract class AnnouncementRepository {
  abstract find(id: string): Promise<Announcement | null>;
  abstract searchAll(page: PageRequest): Promise<Page<Announcement>>;
  abstract active(now: Date): Promise<Announcement[]>;
  abstract save(a: Announcement): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract readIds(userId: string, ids: string[]): Promise<Set<string>>;
  abstract markRead(announcementId: string, userId: string, now: Date): Promise<void>;
}

export interface SmsFilter { status?: string; userId?: string }
export abstract class SmsRepository {
  /** Faux si ce SMS a déjà été traité (événement livré deux fois). */
  abstract insertIfNew(s: SmsMessage): Promise<boolean>;
  abstract save(s: SmsMessage): Promise<void>;
  abstract search(f: SmsFilter, page: PageRequest): Promise<Page<SmsMessage>>;
}

export abstract class PreferenceRepository {
  abstract smsEnabled(userId: string): Promise<boolean>;
  abstract setSmsEnabled(userId: string, enabled: boolean): Promise<void>;
}

export interface AccountContact { userId: string; name: string; phone: string; active: boolean }
/** Coordonnées d'un compte (service auth). `null` : compte introuvable. */
export abstract class AccountPort { abstract contact(userId: string): Promise<AccountContact | null> }

export interface SmsResult { ok: boolean; error?: string }
/** Fournisseur de SMS. Le fournisseur simulé n'envoie rien ; un vrai fournisseur s'ajoute derrière ce port. */
export abstract class SmsProvider {
  abstract readonly name: string;
  abstract send(phone: string, text: string): Promise<SmsResult>;
}
