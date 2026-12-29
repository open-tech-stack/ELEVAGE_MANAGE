import { ValidationError } from '@elevage/common';

export interface StockItemProps { id: string; farmId: string; ownerId: string; species: string; name: string; unit: string; qty: number; dailyUse: number; unitCost: number; createdAt: Date; updatedAt: Date }
export interface NewStockItem { id: string; farmId: string; ownerId: string; species: string; name: string; unit: string; qty?: number; dailyUse?: number; unitCost?: number; now: Date }
export interface StockItemChanges { name?: string; unit?: string; dailyUse?: number; unitCost?: number; species?: string }

const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const nonNegative = (v: number | undefined, label: string, integer = false): number => {
  const n = v ?? 0;
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000 || (integer && !Number.isInteger(n))) throw new ValidationError(`${label} doit être un nombre positif${integer ? ' entier' : ''}`);
  return integer ? n : round3(n);
};
const text = (v: string, min: number, max: number, label: string): string => {
  const t = v.trim();
  if (t.length < min || t.length > max) throw new ValidationError(`${label} : entre ${min} et ${max} caractères`);
  return t;
};

/** Un article de stock (aliment, produit…). La quantité ne change que par des mouvements enregistrés, jamais directement. */
export class StockItem {
  private constructor(private props: StockItemProps) {}
  static restore(p: StockItemProps): StockItem { return new StockItem({ ...p }); }
  static create(i: NewStockItem): StockItem {
    return new StockItem({
      id: i.id, farmId: i.farmId, ownerId: i.ownerId, species: i.species, name: text(i.name, 2, 80, 'Le nom'), unit: text(i.unit, 1, 12, 'L\u2019unité'),
      qty: nonNegative(i.qty, 'La quantité'), dailyUse: nonNegative(i.dailyUse, 'La consommation journalière'), unitCost: nonNegative(i.unitCost, 'Le coût unitaire', true), createdAt: i.now, updatedAt: i.now,
    });
  }
  get id() { return this.props.id; }
  get snapshot(): Readonly<StockItemProps> { return this.props; }
  update(c: StockItemChanges, now: Date): void {
    const p = this.props;
    if (c.name !== undefined) p.name = text(c.name, 2, 80, 'Le nom');
    if (c.unit !== undefined) p.unit = text(c.unit, 1, 12, 'L\u2019unité');
    if (c.dailyUse !== undefined) p.dailyUse = nonNegative(c.dailyUse, 'La consommation journalière');
    if (c.unitCost !== undefined) p.unitCost = nonNegative(c.unitCost, 'Le coût unitaire', true);
    if (c.species !== undefined) p.species = c.species;
    p.updatedAt = now;
  }
  /** Jours de stock restants au rythme de consommation estimé ; null si la consommation n'est pas renseignée. */
  daysLeft(): number | null { return this.props.dailyUse > 0 ? Math.floor(this.props.qty / this.props.dailyUse) : null; }
}
export const roundQty = round3;
