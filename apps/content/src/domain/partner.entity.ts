import { ValidationError } from '@elevage/common';

export const PartnerKind = { Vendor: 'VENDOR', Buyer: 'BUYER' } as const;
export type PartnerKind = (typeof PartnerKind)[keyof typeof PartnerKind];
export const PartnerModel = { Ad: 'AD', Commission: 'COMMISSION' } as const;
export type PartnerModel = (typeof PartnerModel)[keyof typeof PartnerModel];

export interface PartnerProps {
  id: string; kind: PartnerKind; name: string; phone: string; region: string; species: string[]; description: string; model: PartnerModel; fee: number;
  visible: boolean; contacts: number; paid: boolean; createdAt: Date; updatedAt: Date;
}
export interface PartnerContent {
  kind: PartnerKind; name: string; phone: string; region?: string; species?: string[]; description?: string; model?: PartnerModel; fee?: number; visible?: boolean; paid?: boolean;
}

const need = (v: string | undefined, min: number, max: number, label: string): string => {
  const t = (v ?? '').trim();
  if (t.length < min || t.length > max) throw new ValidationError(`${label} : de ${min} à ${max} caractères`);
  return t;
};

/** Fournisseur ou acheteur référencé par Open Numeric. Les éleveurs le contactent directement ; aucun paiement ne passe par la plateforme. */
export class Partner {
  private constructor(private props: PartnerProps) {}
  static restore(p: PartnerProps): Partner { return new Partner({ ...p, species: [...p.species] }); }

  static create(i: PartnerContent & { id: string; now: Date }): Partner {
    const p = new Partner({
      id: i.id, kind: i.kind, name: 'x', phone: 'x', region: '', species: [], description: '', model: PartnerModel.Ad, fee: 0, visible: true, contacts: 0, paid: false, createdAt: i.now, updatedAt: i.now,
    });
    p.apply(i);
    return p;
  }

  get id(): string { return this.props.id; }
  get snapshot(): Readonly<PartnerProps> { return this.props; }

  update(c: Partial<PartnerContent>, now: Date): void { this.apply(c); this.props.updatedAt = now; }
  /** Un éleveur a demandé le numéro : on compte le contact (sert de preuve de service au partenaire). */
  registerContact(): void { this.props.contacts += 1; }

  private apply(c: Partial<PartnerContent>): void {
    const p = this.props;
    if (c.kind !== undefined) p.kind = c.kind;
    if (c.name !== undefined) p.name = need(c.name, 2, 100, 'Nom');
    if (c.phone !== undefined) p.phone = need(c.phone, 6, 20, 'Téléphone');
    if (c.region !== undefined) p.region = need(c.region || ' ', 0, 100, 'Région').trim();
    if (c.species !== undefined) p.species = [...new Set(c.species)];
    if (c.description !== undefined) p.description = need(c.description || ' ', 0, 600, 'Description').trim();
    if (c.model !== undefined) p.model = c.model;
    if (c.fee !== undefined) { if (!Number.isInteger(c.fee) || c.fee < 0 || c.fee > 100_000_000) throw new ValidationError('Montant invalide'); p.fee = c.fee; }
    if (c.visible !== undefined) p.visible = c.visible;
    if (c.paid !== undefined) p.paid = c.paid;
  }
}
