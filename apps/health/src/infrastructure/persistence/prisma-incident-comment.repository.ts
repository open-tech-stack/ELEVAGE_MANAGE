import { Injectable } from '@nestjs/common';
import { IncidentCommentRecord, IncidentCommentRepository } from '../../domain/ports/ports';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PrismaIncidentCommentRepository extends IncidentCommentRepository {
  constructor(private readonly prisma: PrismaService) { super(); }
  async add(c: IncidentCommentRecord): Promise<void> { await this.prisma.incidentComment.create({ data: c }); }
  listByIncident(incidentId: string): Promise<IncidentCommentRecord[]> { return this.prisma.incidentComment.findMany({ where: { incidentId }, orderBy: { createdAt: 'asc' } }); }
  async listByFarm(farmId: string, limit: number): Promise<IncidentCommentRecord[]> {
    return (await this.prisma.incidentComment.findMany({ where: { farmId }, orderBy: { createdAt: 'desc' }, take: limit })).reverse();
  }
}
