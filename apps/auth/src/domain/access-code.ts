import { InvalidCodeFormatError } from './errors';

/** Code d'accès numérique. La longueur est configurable (6 chiffres aujourd'hui). */
export const AccessCode = {
  assertValid(code: string, length: number): void {
    if (!new RegExp(`^\\d{${length}}$`).test(code)) throw new InvalidCodeFormatError(length);
  },
};
