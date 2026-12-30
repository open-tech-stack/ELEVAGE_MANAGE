import { Injectable } from '@nestjs/common';
import { Partner, PartnerKind, PartnerModel } from '../../domain/partner.entity';
import { PartnerFilter, PartnerRepository } from '../../domain/ports/ports';
import type { Partner as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';

const toDomain = (r: Row): Partner => Partner.restore({
  id: r.id, kind: r.kind as PartnerKind, name: r.name, phone: r.phone, region: r.region, species: r.species, description: r.description, model: r.model as PartnerModel, fee: r.fee,
  visible: r.visible, contacts: r.contacts, paid: r.paid, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

@Injectable()
export class PrismaPartnerRepository extends PartnerRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async find(id: string): Promise<Partner | null> { const r = await this.prisma.partner.findUnique({ where: { id } }); return r ? toDomain(r) : null; }
  async list(f: PartnerFilter): Promise<Partner[]> {
    const rows = await this.prisma.partner.findMany({
      where: { ...(f.visible !== undefined && { visible: f.visible }), ...(f.kind && { kind: f.kind }), ...(f.species && { OR: [{ species: { has: f.species } }, { species: { isEmpty: true } }] }) },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDomain);
  }
  async save(p: Partner): Promise<void> { const { id, ...rest } = { ...p.snapshot }; await this.prisma.partner.upsert({ where: { id }, create: { id, ...rest }, update: rest }); }
  async delete(id: string): Promise<void> { await this.prisma.partner.delete({ where: { id } }); }
}
