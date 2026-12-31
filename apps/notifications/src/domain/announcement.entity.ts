import type { AnnouncementAudience, AnnouncementKind, AnnouncementLevel } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';

export interface AnnouncementProps { id: string; title: string; body: string; level: AnnouncementLevel; kind: AnnouncementKind; audience: AnnouncementAudience; startsAt: Date; endsAt: Date | null; createdBy: string; createdAt: Date; updatedAt: Date }

/** Message d'Open Numeric à tous les utilisateurs, visible entre deux dates. */
export class Announcement {
  private constructor(private props: AnnouncementProps) {}
  static restore(p: AnnouncementProps): Announcement { return new Announcement({ ...p }); }

  static create(i: { id: string; title: string; body: string; level: AnnouncementLevel; kind?: AnnouncementKind; audience?: AnnouncementAudience; startsAt?: Date; endsAt?: Date | null; by: string; now: Date }): Announcement {
    const a = new Announcement({ id: i.id, title: '', body: '', level: i.level, kind: i.kind ?? 'INFO', audience: i.audience ?? 'ALL', startsAt: i.startsAt ?? i.now, endsAt: i.endsAt ?? null, createdBy: i.by, createdAt: i.now, updatedAt: i.now });
    a.apply({ title: i.title, body: i.body, level: i.level, startsAt: i.startsAt ?? i.now, endsAt: i.endsAt ?? null });
    return a;
  }
  get id() { return this.props.id; }
  get snapshot(): Readonly<AnnouncementProps> { return this.props; }
  isActive(now: Date): boolean { return this.props.startsAt.getTime() <= now.getTime() && (!this.props.endsAt || this.props.endsAt.getTime() > now.getTime()); }

  update(c: { title?: string; body?: string; level?: AnnouncementLevel; kind?: AnnouncementKind; audience?: AnnouncementAudience; startsAt?: Date; endsAt?: Date | null }, now: Date): void {
    this.apply({ title: c.title ?? this.props.title, body: c.body ?? this.props.body, level: c.level ?? this.props.level, startsAt: c.startsAt ?? this.props.startsAt, endsAt: c.endsAt !== undefined ? c.endsAt : this.props.endsAt });
    if (c.kind) this.props.kind = c.kind;
    if (c.audience) this.props.audience = c.audience;
    this.props.updatedAt = now;
  }
  private apply(c: { title: string; body: string; level: AnnouncementLevel; startsAt: Date; endsAt: Date | null }): void {
    const title = c.title.trim(); const body = c.body.trim();
    if (title.length < 3 || title.length > 120) throw new ValidationError('Titre : de 3 à 120 caractères');
    if (body.length < 3 || body.length > 2000) throw new ValidationError('Texte : de 3 à 2000 caractères');
    if (c.endsAt && c.endsAt.getTime() <= c.startsAt.getTime()) throw new ValidationError('La fin doit suivre le début');
    Object.assign(this.props, { title, body, level: c.level, startsAt: c.startsAt, endsAt: c.endsAt });
  }
}
