import { Injectable } from '@nestjs/common';
import { ProtocolApplicationRecord, ProtocolApplicationRepository } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaProtocolRepository extends ProtocolApplicationRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async find(batchId: string): Promise<ProtocolApplicationRecord | null> { return this.prisma.protocolApplication.findUnique({ where: { batchId } }); }
  /** La clé primaire (lot) fait office de verrou : le deuxième appel simultané échoue. */
  async claim(r: ProtocolApplicationRecord): Promise<boolean> { return (await this.prisma.protocolApplication.createMany({ data: r, skipDuplicates: true })).count === 1; }
  async update(batchId: string, tasksCreated: number): Promise<void> { await this.prisma.protocolApplication.update({ where: { batchId }, data: { tasksCreated } }); }
  async release(batchId: string): Promise<void> { await this.prisma.protocolApplication.deleteMany({ where: { batchId } }); }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.protocolApplication.deleteMany({ where: { farmId } })).count; }
  async deleteByBatch(batchId: string): Promise<number> { return (await this.prisma.protocolApplication.deleteMany({ where: { batchId } })).count; }
}
