import { ErrorCode } from '@elevage/contracts';
import { ValidationError } from './errors/domain-error';

class InvalidPhoneError extends ValidationError {
  constructor() { super('Numéro de téléphone invalide', ErrorCode.InvalidPhone); }
}

export interface PhoneRules { defaultCountryCode: string; nationalLength: number }

/** Numéro normalisé au format international (E.164). « 70 00 00 01 » devient « +22670000001 » avec les règles du Burkina Faso. */
export class PhoneNumber {
  private constructor(public readonly value: string) {}

  static parse(raw: string, rules: PhoneRules): PhoneNumber {
    const cleaned = raw.trim().replace(/[\s.\-()]/g, '');
    let digits: string;
    if (cleaned.startsWith('+')) digits = cleaned.slice(1);
    else if (cleaned.startsWith('00')) digits = cleaned.slice(2);
    else if (new RegExp(`^\\d{${rules.nationalLength}}$`).test(cleaned)) digits = rules.defaultCountryCode + cleaned;
    else throw new InvalidPhoneError();
    if (!/^[1-9]\d{7,14}$/.test(digits)) throw new InvalidPhoneError();
    return new PhoneNumber(`+${digits}`);
  }
  /** Reconstitue depuis la base (déjà normalisé). */
  static restore(value: string): PhoneNumber { return new PhoneNumber(value); }
  toString(): string { return this.value; }
}
