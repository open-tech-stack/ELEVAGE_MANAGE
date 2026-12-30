import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { IncidentCategory, IncidentSeverity, IncidentStatus, Page } from '@elevage/contracts';
import { ChecklistItem, Incident } from '../../domain/incident.entity';
import { IncidentFilter, IncidentRepository, PageRequest } from '../../domain/ports/ports';
import type { Incident as Row } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: Row): Incident => Incident.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, category: r.category as IncidentCategory, severity: r.severity as IncidentSeverity, status: r.status as IncidentStatus,
  title: r.title, description: r.description, affectedCount: r.affectedCount, observedOn: r.observedOn, reportedBy: r.reportedBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
  resolvedOn: r.resolvedOn, resolvedBy: r.resolvedBy, resolutionNote: r.resolutionNote, checklist: Array.isArray(r.checklist) ? (r.checklist as unknown as ChecklistItem[]) : [],
});

@Injectable()
export class PrismaIncidentRepository extends IncidentRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Incident | null> { const r = await this.prisma.incident.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  async search(f: IncidentFilter, page: PageRequest): Promise<Page<Incident>> {
    const where = { farmId: f.farmId, ...(f.status && { status: f.status }), ...(f.batchId && { batchId: f.batchId }), ...(f.severity && { severity: f.severity }), ...(f.category && { category: f.category }) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.incident.count({ where }),
      this.prisma.incident.findMany({ where, orderBy: [{ observedOn: 'desc' }, { createdAt: 'desc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  async countOpen(farmId: string): Promise<{ open: number; openHigh: number }> {
    const [open, openHigh] = await Promise.all([this.prisma.incident.count({ where: { farmId, status: { not: 'RESOLVED' } } }), this.prisma.incident.count({ where: { farmId, status: { not: 'RESOLVED' }, severity: 'HIGH' } })]);
    return { open, openHigh };
  }
  async save(incident: Incident): Promise<void> {
    const { id, ...snap } = { ...incident.snapshot }; const rest = { ...snap, checklist: snap.checklist as unknown as object };
    const events = this.outbox.rows(incident.pullFacts());
    await this.prisma.$transaction([this.prisma.incident.upsert({ where: { id }, create: { id, ...rest }, update: rest }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async delete(incident: Incident): Promise<void> {
    const events = this.outbox.rows(incident.pullFacts());
    await this.prisma.$transaction([this.prisma.incident.delete({ where: { id: incident.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.incident.deleteMany({ where: { farmId } })).count; }
  async detachBatch(batchId: string): Promise<number> { return (await this.prisma.incident.updateMany({ where: { batchId }, data: { batchId: null } })).count; }
}
