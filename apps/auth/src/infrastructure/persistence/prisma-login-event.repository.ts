import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LoginEventRecord, LoginEventRepository } from '../../domain/ports/login-event.repository';

@Injectable()
export class PrismaLoginEventRepository extends LoginEventRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async record(e: LoginEventRecord): Promise<void> {
    await this.prisma.loginEvent.create({ data: { userId: e.userId, phone: e.phone, success: e.success, reason: e.reason ?? null, ip: e.ip, at: e.at } });
  }
}
