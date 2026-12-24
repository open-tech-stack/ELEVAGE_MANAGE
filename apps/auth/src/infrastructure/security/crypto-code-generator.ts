import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { CodeGenerator } from '../../domain/ports/security.ports';

@Injectable()
export class CryptoCodeGenerator extends CodeGenerator {
  generate(length: number): string { return Array.from({ length }, () => randomInt(0, 10)).join(''); }
}
