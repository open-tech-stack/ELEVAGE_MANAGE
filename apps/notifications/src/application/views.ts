import type { AnnouncementAudience, AnnouncementKind, AnnouncementLevel, NotificationKind, SmsStatus } from '@elevage/contracts';

export interface NotificationView { id: string; kind: NotificationKind; title: string; body: string; data: Record<string, unknown>; read: boolean; readAt: string | null; createdAt: string }
export interface AnnouncementView { id: string; title: string; body: string; level: AnnouncementLevel; kind: AnnouncementKind; audience: AnnouncementAudience; startsAt: string; endsAt: string | null; active: boolean; createdAt: string }
export interface UserAnnouncementView extends AnnouncementView { read: boolean }
export interface SmsView { id: string; userId: string; phone: string | null; text: string; kind: NotificationKind; status: SmsStatus; provider: string; error: string | null; createdAt: string; sentAt: string | null }
export interface UnreadCountView { notifications: number; announcements: number; total: number }
export interface PreferencesView { sms: boolean }
