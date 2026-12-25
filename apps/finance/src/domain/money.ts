import { ValidationError } from '@elevage/common';

export const MAX_AMOUNT = 2_000_000_000;
export function amount(n: number, label: string, opts: { min?: number } = {}): number {
  if (!Number.isInteger(n) || n < (opts.min ?? 1) || n > MAX_AMOUNT) throw new ValidationError(`${label} : entier en francs CFA, de ${opts.min ?? 1} à ${MAX_AMOUNT}`);
  return n;
}
export function text(t: string | null | undefined, min: number, max: number, label: string): string {
  const v = (t ?? '').trim();
  if (v.length < min || v.length > max) throw new ValidationError(`${label} : de ${min} à ${max} caractères`);
  return v;
}
export function optionalText(t: string | null | undefined, max: number, label: string): string | null {
  const v = t?.trim();
  if (v && v.length > max) throw new ValidationError(`${label} : ${max} caractères au plus`);
  return v || null;
}
