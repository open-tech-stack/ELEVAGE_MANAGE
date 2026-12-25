import { ValidationError } from '@elevage/common';

export const DAY_MS = 86_400_000;

/** Les dates du carnet de santé sont des jours entiers (UTC), sans heure. */
export const dayOf = (d: Date): Date => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * DAY_MS);
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
export function parseDay(value: string, label: string): Date {
  const d = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(d.getTime())) throw new ValidationError(`${label} : date invalide (AAAA-MM-JJ)`);
  return d;
}
/** Une date saisie ne peut pas être dans le futur (un jour de marge pour les fuseaux). */
export function assertNotFuture(d: Date, now: Date, label: string): void {
  if (d.getTime() > dayOf(now).getTime() + DAY_MS) throw new ValidationError(`${label} ne peut pas être dans le futur`);
}
