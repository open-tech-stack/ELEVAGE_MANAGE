import { ContentEvents, GuideTopic, Species, VerificationMethod, VerificationStatus } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import type { DomainFact } from './domain-fact';
import { VerificationEvidenceRequiredError } from './errors';

export interface Attachment { name: string; url: string }
export interface GuideProps {
  id: string; title: string; summary: string; body: string; topic: GuideTopic; species: Species | null; ageFromDays: number | null; ageToDays: number | null;
  published: boolean; publishedAt: Date | null; verificationStatus: VerificationStatus; verificationMethod: VerificationMethod | null; verifierName: string | null; verifierContact: string | null;
  standardReference: string | null; verificationNote: string | null; verifiedAt: Date | null; verifiedBy: string | null; attachments: Attachment[]; version: number;
  createdBy: string; updatedBy: string; createdAt: Date; updatedAt: Date;
}
export interface GuideContent {
  title: string; summary: string; body: string; topic: GuideTopic; species?: Species | null; ageFromDays?: number | null; ageToDays?: number | null; attachments?: Attachment[];
}
export interface Verification { status: VerificationStatus; method?: VerificationMethod | null; name?: string | null; contact?: string | null; reference?: string | null; note?: string | null }

const need = (v: string | null | undefined, min: number, max: number, label: string): string => {
  const t = (v ?? '').trim();
  if (t.length < min || t.length > max) throw new ValidationError(`${label} : de ${min} à ${max} caractères`);
  return t;
};

export class Guide {
  private facts: DomainFact[] = [];
  private constructor(private props: GuideProps) {}
  static restore(p: GuideProps): Guide { return new Guide({ ...p, attachments: [...p.attachments] }); }

  static create(i: GuideContent & { id: string; by: string; now: Date }): Guide {
    const c = Guide.clean(i);
    return new Guide({
      id: i.id, ...c, published: false, publishedAt: null, verificationStatus: 'UNVERIFIED', verificationMethod: null, verifierName: null, verifierContact: null, standardReference: null,
      verificationNote: null, verifiedAt: null, verifiedBy: null, version: 1, createdBy: i.by, updatedBy: i.by, createdAt: i.now, updatedAt: i.now,
    });
  }

  get id() { return this.props.id; }
  get snapshot(): Readonly<GuideProps> { return this.props; }
  get isPublished() { return this.props.published; }

  /** Modifier le contenu d'un guide vérifié le remet « à vérifier » : la vérification portait sur l'ancien texte. */
  update(c: Partial<GuideContent>, by: string, now: Date): void {
    const before = this.props;
    const merged = Guide.clean({ title: c.title ?? before.title, summary: c.summary ?? before.summary, body: c.body ?? before.body, topic: c.topic ?? before.topic,
      species: c.species !== undefined ? c.species : before.species, ageFromDays: c.ageFromDays !== undefined ? c.ageFromDays : before.ageFromDays,
      ageToDays: c.ageToDays !== undefined ? c.ageToDays : before.ageToDays, attachments: c.attachments ?? before.attachments });
    const textChanged = merged.title !== before.title || merged.summary !== before.summary || merged.body !== before.body || merged.topic !== before.topic || merged.species !== before.species
      || merged.ageFromDays !== before.ageFromDays || merged.ageToDays !== before.ageToDays;
    Object.assign(this.props, merged, { updatedBy: by, updatedAt: now });
    if (textChanged) {
      this.props.version += 1;
      if (this.props.verificationStatus === 'VERIFIED') {
        this.props.verificationStatus = 'TO_REVIEW'; this.props.verifiedAt = null;
        this.facts.push({ type: ContentEvents.GuideVerificationChanged, payload: this.eventPayload(), actorId: by });
      }
    }
  }

  publish(by: string, now: Date): void {
    if (this.props.published) return;
    this.props.published = true; this.props.publishedAt = now; this.props.updatedBy = by; this.props.updatedAt = now;
    this.facts.push({ type: ContentEvents.GuidePublished, payload: this.eventPayload(), actorId: by });
  }
  unpublish(by: string, now: Date): void {
    if (!this.props.published) return;
    this.props.published = false; this.props.updatedBy = by; this.props.updatedAt = now;
    this.facts.push({ type: ContentEvents.GuideUnpublished, payload: this.eventPayload(), actorId: by });
  }

  /** « Vérifié » exige une preuve : un vétérinaire nommé avec son contact, ou la référence d'une norme (Open Numeric). Les autres statuts n'en gardent aucune. */
  verify(v: Verification, by: string, now: Date): void {
    const p = this.props;
    if (v.status === 'VERIFIED') {
      if (v.method === 'VETERINARIAN') {
        const name = (v.name ?? '').trim(); const contact = (v.contact ?? '').trim();
        if (name.length < 2 || contact.length < 6) throw new VerificationEvidenceRequiredError('Un guide vérifié par un vétérinaire exige son nom et un contact');
        Object.assign(p, { verificationMethod: 'VETERINARIAN', verifierName: name.slice(0, 100), verifierContact: contact.slice(0, 100), standardReference: null });
      } else if (v.method === 'STANDARD') {
        const ref = (v.reference ?? '').trim();
        if (ref.length < 2) throw new VerificationEvidenceRequiredError('Un guide vérifié par une norme exige la référence de cette norme');
        Object.assign(p, { verificationMethod: 'STANDARD', standardReference: ref.slice(0, 200), verifierName: null, verifierContact: null });
      } else throw new VerificationEvidenceRequiredError('Un guide vérifié exige une méthode : vétérinaire ou norme');
      p.verifiedAt = now; p.verifiedBy = by;
    } else {
      Object.assign(p, { verificationMethod: null, verifierName: null, verifierContact: null, standardReference: null, verifiedAt: null, verifiedBy: null });
    }
    const note = v.note?.trim(); if (note && note.length > 500) throw new ValidationError('Note : 500 caractères au plus');
    p.verificationStatus = v.status; p.verificationNote = note || null; p.updatedBy = by; p.updatedAt = now;
    this.facts.push({ type: ContentEvents.GuideVerificationChanged, payload: this.eventPayload(), actorId: by });
  }

  markDeleted(by: string): void { this.facts.push({ type: ContentEvents.GuideDeleted, payload: this.eventPayload(), actorId: by }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  /** Vrai si le guide convient à un lot de cette espèce et de cet âge. */
  fitsBatch(species: Species, ageDays: number): boolean {
    const p = this.props;
    if (p.species && p.species !== species) return false;
    if (p.ageFromDays !== null && ageDays < p.ageFromDays) return false;
    if (p.ageToDays !== null && ageDays > p.ageToDays) return false;
    return true;
  }
  get hasAgeRange(): boolean { return this.props.ageFromDays !== null || this.props.ageToDays !== null; }

  private eventPayload(): Record<string, unknown> {
    const p = this.props;
    return { guideId: p.id, title: p.title, topic: p.topic, species: p.species, published: p.published, verificationStatus: p.verificationStatus, version: p.version };
  }
  private static clean(i: GuideContent) {
    const from = i.ageFromDays ?? null; const to = i.ageToDays ?? null;
    for (const [n, label] of [[from, 'ageFromDays'], [to, 'ageToDays']] as const) if (n !== null && (!Number.isInteger(n) || n < 0 || n > 1500)) throw new ValidationError(`${label} : entier de 0 à 1500`);
    if (from !== null && to !== null && from > to) throw new ValidationError('L\u2019âge de début dépasse l\u2019âge de fin');
    const attachments = (i.attachments ?? []).map((a) => {
      const name = need(a.name, 1, 80, 'Nom de la pièce jointe'); const url = need(a.url, 8, 500, 'Lien de la pièce jointe');
      if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new ValidationError('Lien de la pièce jointe : adresse http(s) attendue');
      return { name, url };
    });
    if (attachments.length > 10) throw new ValidationError('Dix pièces jointes au plus');
    return { title: need(i.title, 3, 120, 'Titre'), summary: need(i.summary, 10, 300, 'Résumé'), body: need(i.body, 20, 20000, 'Texte'), topic: i.topic, species: i.species ?? null, ageFromDays: from, ageToDays: to, attachments };
  }
}
