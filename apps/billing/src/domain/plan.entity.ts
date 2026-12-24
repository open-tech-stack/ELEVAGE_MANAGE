import type { FeatureKey, PlanLimits } from '@elevage/contracts';
import { ValidationError } from '@elevage/common';

export interface PlanProps { id: string; name: string; priceMonthly: number; limits: PlanLimits; features: FeatureKey[]; active: boolean; sortOrder: number }

export class Plan {
  constructor(public readonly props: PlanProps) {}
  get id() { return this.props.id; }
  get active() { return this.props.active; }
  /** Prix pour `months` mois : montants entiers en francs CFA. */
  priceFor(months: number): number { return this.props.priceMonthly * months; }
  static assertValid(p: PlanProps): void {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(p.id)) throw new ValidationError('Identifiant de formule invalide (lettres minuscules, chiffres, tirets)');
    if (!Number.isInteger(p.priceMonthly) || p.priceMonthly < 0) throw new ValidationError('Le prix doit être un entier positif ou nul');
    for (const [k, v] of Object.entries(p.limits)) if (!Number.isInteger(v) || v < 0) throw new ValidationError(`Limite invalide : ${k}`);
  }
}
