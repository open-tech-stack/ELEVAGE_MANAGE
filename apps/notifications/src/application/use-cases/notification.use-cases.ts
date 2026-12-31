import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { AnnouncementAudience, AnnouncementKind, AnnouncementLevel, Page } from '@elevage/contracts';
import { Announcement } from '../../domain/announcement.entity';
import { AnnouncementNotFoundError, NotificationNotFoundError } from '../../domain/errors';
import { AnnouncementRepository, NotificationRepository, PageRequest, PreferenceRepository, SmsFilter, SmsRepository } from '../../domain/ports/ports';
import { NotificationMapper } from '../mappers';
import { AnnouncementView, NotificationView, PreferencesView, SmsView, UnreadCountView, UserAnnouncementView } from '../views';

@Injectable()
export class ListNotificationsUseCase {
  constructor(private readonly repo: NotificationRepository, private readonly mapper: NotificationMapper) {}
  async execute(c: { userId: string; unread?: boolean; page: PageRequest }): Promise<Page<NotificationView>> {
    const r = await this.repo.search(c.userId, !!c.unread, c.page);
    return { items: r.items.map((n) => this.mapper.notification(n)), meta: r.meta };
  }
}

@Injectable()
export class UnreadCountUseCase {
  constructor(private readonly repo: NotificationRepository, private readonly announcements: AnnouncementRepository, private readonly clock: Clock) {}
  async execute(c: { userId: string }): Promise<UnreadCountView> {
    const [notifications, active] = await Promise.all([this.repo.countUnread(c.userId), this.announcements.active(this.clock.now())]);
    const read = await this.announcements.readIds(c.userId, active.map((a) => a.id));
    const announcements = active.filter((a) => !read.has(a.id)).length;
    return { notifications, announcements, total: notifications + announcements };
  }
}

/** Une notification n'est visible que de son destinataire ; pour les autres elle n'existe pas. */
@Injectable()
export class MarkNotificationReadUseCase {
  constructor(private readonly repo: NotificationRepository, private readonly clock: Clock, private readonly mapper: NotificationMapper) {}
  async execute(c: { userId: string; notificationId: string }): Promise<NotificationView> {
    const n = await this.repo.find(c.notificationId);
    if (!n || n.userId !== c.userId) throw new NotificationNotFoundError();
    n.markRead(this.clock.now());
    await this.repo.save(n);
    return this.mapper.notification(n);
  }
}

@Injectable()
export class MarkAllReadUseCase {
  constructor(private readonly repo: NotificationRepository, private readonly clock: Clock) {}
  async execute(c: { userId: string }): Promise<{ updated: number }> { return { updated: await this.repo.markAllRead(c.userId, this.clock.now()) }; }
}

@Injectable()
export class DeleteNotificationUseCase {
  constructor(private readonly repo: NotificationRepository) {}
  async execute(c: { userId: string; notificationId: string }): Promise<void> {
    const n = await this.repo.find(c.notificationId);
    if (!n || n.userId !== c.userId) throw new NotificationNotFoundError();
    await this.repo.delete(n.id);
  }
}

@Injectable()
export class PreferencesUseCase {
  constructor(private readonly prefs: PreferenceRepository) {}
  async get(userId: string): Promise<PreferencesView> { return { sms: await this.prefs.smsEnabled(userId) }; }
  async set(userId: string, sms: boolean): Promise<PreferencesView> { await this.prefs.setSmsEnabled(userId, sms); return { sms }; }
}

@Injectable()
export class ListActiveAnnouncementsUseCase {
  constructor(private readonly repo: AnnouncementRepository, private readonly clock: Clock, private readonly mapper: NotificationMapper) {}
  async execute(c: { userId: string }): Promise<UserAnnouncementView[]> {
    const active = await this.repo.active(this.clock.now());
    const read = await this.repo.readIds(c.userId, active.map((a) => a.id));
    return active.map((a) => ({ ...this.mapper.announcement(a), read: read.has(a.id) }));
  }
}

@Injectable()
export class MarkAnnouncementReadUseCase {
  constructor(private readonly repo: AnnouncementRepository, private readonly clock: Clock) {}
  async execute(c: { userId: string; announcementId: string }): Promise<void> {
    const a = await this.repo.find(c.announcementId);
    if (!a || !a.isActive(this.clock.now())) throw new AnnouncementNotFoundError();
    await this.repo.markRead(a.id, c.userId, this.clock.now());
  }
}

// --- Open Numeric ---
@Injectable()
export class AnnouncementAdminUseCases {
  constructor(private readonly repo: AnnouncementRepository, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: NotificationMapper) {}

  async create(c: { userId: string; title: string; body: string; level: AnnouncementLevel; kind?: AnnouncementKind; audience?: AnnouncementAudience; startsAt?: Date; endsAt?: Date | null }): Promise<AnnouncementView> {
    const a = Announcement.create({ id: this.ids.next(), title: c.title, body: c.body, level: c.level, kind: c.kind, audience: c.audience, startsAt: c.startsAt, endsAt: c.endsAt, by: c.userId, now: this.clock.now() });
    await this.repo.save(a);
    return this.mapper.announcement(a);
  }
  async update(c: { announcementId: string; title?: string; body?: string; level?: AnnouncementLevel; kind?: AnnouncementKind; audience?: AnnouncementAudience; startsAt?: Date; endsAt?: Date | null }): Promise<AnnouncementView> {
    const a = await this.repo.find(c.announcementId);
    if (!a) throw new AnnouncementNotFoundError();
    a.update({ title: c.title, body: c.body, level: c.level, kind: c.kind, audience: c.audience, startsAt: c.startsAt, endsAt: c.endsAt }, this.clock.now());
    await this.repo.save(a);
    return this.mapper.announcement(a);
  }
  async remove(announcementId: string): Promise<void> {
    if (!(await this.repo.find(announcementId))) throw new AnnouncementNotFoundError();
    await this.repo.delete(announcementId);
  }
  async list(page: PageRequest): Promise<Page<AnnouncementView>> {
    const r = await this.repo.searchAll(page);
    return { items: r.items.map((a) => this.mapper.announcement(a)), meta: r.meta };
  }
}

@Injectable()
export class ListSmsUseCase {
  constructor(private readonly repo: SmsRepository, private readonly mapper: NotificationMapper) {}
  async execute(c: SmsFilter & { page: PageRequest }): Promise<Page<SmsView>> {
    const r = await this.repo.search({ status: c.status, userId: c.userId }, c.page);
    return { items: r.items.map((s) => this.mapper.sms(s)), meta: r.meta };
  }
}
