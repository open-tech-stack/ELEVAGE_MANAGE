import { Injectable } from '@nestjs/common';
import { PreferenceRepository } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaPreferenceRepository extends PreferenceRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async smsEnabled(userId: string): Promise<boolean> { return (await this.prisma.preference.findUnique({ where: { userId } }))?.smsEnabled ?? true; }
  async setSmsEnabled(userId: string, enabled: boolean): Promise<void> {
    await this.prisma.preference.upsert({ where: { userId }, create: { userId, smsEnabled: enabled }, update: { smsEnabled: enabled } });
  }
}
