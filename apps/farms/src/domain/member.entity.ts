import { FarmEvents, MemberRole, SalaryPeriod, Species } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';
import type { DomainFact } from './domain-fact';

export interface MemberProps {
  id: string; farmId: string; ownerId: string; userId: string; name: string; phone: string; role: MemberRole;
  scopeSpecies: Species[]; scopeBatchIds: string[]; salaryAmount: number; salaryPeriod: SalaryPeriod; active: boolean; createdAt: Date; updatedAt: Date;
}
export interface Remuneration { amount: number; period: SalaryPeriod }

/** Membre de l'équipe d'une ferme : rôle, périmètre et rémunération. La rémunération n'est jamais montrée aux autres membres. */
export class Member {
  private facts: DomainFact[] = [];
  private constructor(private props: MemberProps) {}
  static restore(p: MemberProps): Member { return new Member({ ...p, scopeSpecies: [...p.scopeSpecies], scopeBatchIds: [...p.scopeBatchIds] }); }

  static add(i: { id: string; farmId: string; ownerId: string; userId: string; name: string; phone: string; role: MemberRole; scopeSpecies?: Species[]; scopeBatchIds?: string[]; remuneration: Remuneration; now: Date }): Member {
    Member.assertRemuneration(i.remuneration);
    const m = new Member({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, userId: i.userId, name: i.name, phone: i.phone, role: i.role,
      scopeSpecies: [...new Set(i.scopeSpecies ?? [])], scopeBatchIds: [...new Set(i.scopeBatchIds ?? [])],
      salaryAmount: i.remuneration.amount, salaryPeriod: i.remuneration.period, active: true, createdAt: i.now, updatedAt: i.now,
    });
    m.facts.push({ type: FarmEvents.MemberAdded, payload: { farmId: i.farmId, ownerId: i.ownerId, memberId: m.id, userId: i.userId, role: i.role }, actorId: i.ownerId });
    return m;
  }

  get id() { return this.props.id; }
  get farmId() { return this.props.farmId; }
  get userId() { return this.props.userId; }
  get role() { return this.props.role; }
  get snapshot(): Readonly<MemberProps> { return this.props; }

  /** Un agent ne voit que son périmètre ; un superviseur et le propriétaire voient tout. Périmètre vide = toute la ferme. */
  canSee(batch: { id: string; species: string }): boolean {
    if (this.props.role === 'SUPERVISOR') return true;
    const { scopeSpecies: sp, scopeBatchIds: ids } = this.props;
    if (sp.length === 0 && ids.length === 0) return true;
    return ids.includes(batch.id) || sp.includes(batch.species as Species);
  }

  update(c: { role?: MemberRole; scopeSpecies?: Species[]; scopeBatchIds?: string[]; remuneration?: Remuneration; active?: boolean }, now: Date): void {
    if (c.role) this.props.role = c.role;
    if (c.scopeSpecies) this.props.scopeSpecies = [...new Set(c.scopeSpecies)];
    if (c.scopeBatchIds) this.props.scopeBatchIds = [...new Set(c.scopeBatchIds)];
    if (c.remuneration) { Member.assertRemuneration(c.remuneration); this.props.salaryAmount = c.remuneration.amount; this.props.salaryPeriod = c.remuneration.period; }
    if (c.active !== undefined) this.props.active = c.active;
    this.props.updatedAt = now;
    this.facts.push({ type: FarmEvents.MemberUpdated, payload: { farmId: this.farmId, ownerId: this.props.ownerId, memberId: this.id, userId: this.userId, role: this.props.role, active: this.props.active }, actorId: this.props.ownerId });
  }

  markRemoved(): void { this.facts.push({ type: FarmEvents.MemberRemoved, payload: { farmId: this.farmId, ownerId: this.props.ownerId, memberId: this.id, userId: this.userId }, actorId: this.props.ownerId }); }
  pullFacts(): DomainFact[] { const f = this.facts; this.facts = []; return f; }

  private static assertRemuneration(r: Remuneration): void {
    if (!Number.isInteger(r.amount) || r.amount < 0) throw new ValidationError('La rémunération doit être un entier positif ou nul (F CFA)');
  }
}
