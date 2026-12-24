import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { CodeHasher } from '../../domain/ports/security.ports';

/** Argon2id. Un code à 6 chiffres reste faible : la protection vient du verrouillage et de la limitation de débit. */
@Injectable()
export class Argon2CodeHasher extends CodeHasher {
  hash(code: string): Promise<string> { return argon2.hash(code, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }); }
  async verify(hash: string, code: string): Promise<boolean> {
    try { return await argon2.verify(hash, code); } catch { return false; }
  }
}
