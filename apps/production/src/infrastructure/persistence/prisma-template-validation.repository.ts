import { Injectable } from '@nestjs/common';
import { TemplateValidationRepository, TemplateValidationView } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaTemplateValidationRepository extends TemplateValidationRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async list(): Promise<TemplateValidationView[]> {
    return (await this.prisma.templateValidation.findMany()).map((r) => ({ code: r.code, version: r.version, validatedBy: r.validatedBy, validatedAt: r.validatedAt }));
  }
  async save(v: TemplateValidationView & { userId: string }): Promise<void> {
    const data = { version: v.version, validatedBy: v.validatedBy, validatedAt: v.validatedAt, userId: v.userId };
    await this.prisma.templateValidation.upsert({ where: { code: v.code }, create: { code: v.code, ...data }, update: data });
  }
}
