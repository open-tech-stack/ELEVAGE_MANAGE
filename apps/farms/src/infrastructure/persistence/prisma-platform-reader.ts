import { Injectable } from '@nestjs/common';
import { PlatformFarmView, PlatformFarmsReader } from '../../domain/ports/platform-reader';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaPlatformFarmsReader extends PlatformFarmsReader {
  constructor(private readonly prisma: PrismaService) { super(); }
  async all(): Promise<PlatformFarmView[]> {
    const rows = await this.prisma.farm.findMany({
      orderBy: { createdAt: 'asc' },
      select: { id: true, ownerId: true, name: true, location: true, suspendedAt: true, suspendedReason: true, createdAt: true, members: { select: { name: true, role: true, active: true } }, batches: { select: { name: true, species: true, status: true }, orderBy: { startedOn: 'desc' } } },
    });
    return rows.map(({ suspendedAt, ...f }) => ({ ...f, suspended: suspendedAt !== null, createdAt: f.createdAt.toISOString(), members: f.members.map((m) => ({ name: m.name, role: String(m.role), active: m.active })), batches: f.batches.map((b) => ({ name: b.name, species: b.species, status: String(b.status) })) }));
  }
}
