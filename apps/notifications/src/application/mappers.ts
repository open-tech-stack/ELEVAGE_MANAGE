import { Injectable } from '@nestjs/common';
import { Clock } from '@elevage/common';
import type { Announcement } from '../domain/announcement.entity';
import type { Notification } from '../domain/notification.entity';
import type { SmsMessage } from '../domain/sms.entity';
import { AnnouncementView, NotificationView, SmsView } from './views';

@Injectable()
export class NotificationMapper {
  constructor(private readonly clock: Clock) {}
  notification(n: Notification): NotificationView {
    const s = n.snapshot;
    return { id: s.id, kind: s.kind, title: s.title, body: s.body, data: s.data, read: !!s.readAt, readAt: s.readAt?.toISOString() ?? null, createdAt: s.createdAt.toISOString() };
  }
  announcement(a: Announcement): AnnouncementView {
    const s = a.snapshot;
    return { id: s.id, title: s.title, body: s.body, level: s.level, kind: s.kind, audience: s.audience, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt?.toISOString() ?? null, active: a.isActive(this.clock.now()), createdAt: s.createdAt.toISOString() };
  }
  sms(m: SmsMessage): SmsView {
    const s = m.snapshot;
    return { id: s.id, userId: s.userId, phone: s.phone, text: s.text, kind: s.kind, status: s.status, provider: s.provider, error: s.error, createdAt: s.createdAt.toISOString(), sentAt: s.sentAt?.toISOString() ?? null };
  }
}
