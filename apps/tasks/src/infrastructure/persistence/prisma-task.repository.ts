import { Injectable } from '@nestjs/common';
import { toPage } from '@elevage/common';
import type { Page, TaskProof, TaskCategory, TaskPriority, TaskRecurrence, TaskStatus } from '@elevage/contracts';
import { PageRequest, TaskFilter, TaskRepository } from '../../domain/ports/ports';
import { Task } from '../../domain/task.entity';
import { Prisma, type Task as TaskRow } from '../prisma/generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxWriter } from './outbox-writer';

const toDomain = (r: TaskRow): Task => Task.restore({
  id: r.id, farmId: r.farmId, ownerId: r.ownerId, batchId: r.batchId, title: r.title, description: r.description, category: r.category as TaskCategory, priority: r.priority as TaskPriority,
  status: r.status as TaskStatus, assigneeId: r.assigneeId, assigneeName: r.assigneeName, dueAt: r.dueAt, recurrence: r.recurrence as TaskRecurrence, seriesId: r.seriesId, createdBy: r.createdBy,
  createdAt: r.createdAt, updatedAt: r.updatedAt, completedAt: r.completedAt, completedBy: r.completedBy, completionNote: r.completionNote,
  proofRequired: r.proofRequired, proof: (r.proof as TaskProof | null) ?? null, reviewComment: r.reviewComment, reviewedBy: r.reviewedBy, requestedDueAt: r.requestedDueAt, postponeReason: r.postponeReason,
});

@Injectable()
export class PrismaTaskRepository extends TaskRepository {
  constructor(private readonly prisma: PrismaService, private readonly outbox: OutboxWriter) { super(); }

  async find(id: string): Promise<Task | null> { const r = await this.prisma.task.findUnique({ where: { id } }); return r ? toDomain(r) : null; }

  private where(f: TaskFilter): Prisma.TaskWhereInput {
    const due: Prisma.DateTimeFilter = { ...(f.dueFrom && { gte: f.dueFrom }), ...(f.dueTo && { lte: f.dueTo }), ...(f.overdueBefore && { lt: f.overdueBefore }) };
    return {
      ...(f.farmId && { farmId: f.farmId }), ...(f.assigneeId && { assigneeId: f.assigneeId }), ...(f.status && { status: f.status === 'TODO' ? { in: ['TODO', 'REJECTED'] } : f.status }), ...(f.batchId && { batchId: f.batchId }), ...(f.category && { category: f.category }),
      ...(Object.keys(due).length && { dueAt: due }), ...(f.completedFrom && { completedAt: { gte: f.completedFrom } }),
    };
  }
  async search(filter: TaskFilter, page: PageRequest): Promise<Page<Task>> {
    const where = this.where(filter);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({ where, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }], skip: (page.page - 1) * page.pageSize, take: page.pageSize }),
    ]);
    return toPage(rows.map(toDomain), total, page);
  }
  count(filter: TaskFilter): Promise<number> { return this.prisma.task.count({ where: this.where(filter) }); }

  async save(...tasks: Task[]): Promise<void> {
    const ops = tasks.flatMap((t) => {
      const { proof, ...plain } = t.snapshot; const s = { ...plain, proof: (proof ?? Prisma.DbNull) as Prisma.InputJsonValue }; const { id, ...rest } = s; void id;
      const events = this.outbox.rows(t.pullFacts());
      return [this.prisma.task.upsert({ where: { id: s.id }, create: s, update: rest }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])];
    });
    await this.prisma.$transaction(ops);
  }
  async delete(task: Task): Promise<void> {
    const events = this.outbox.rows(task.pullFacts());
    await this.prisma.$transaction([this.prisma.task.delete({ where: { id: task.id } }), ...(events.length ? [this.prisma.outboxEvent.createMany({ data: events })] : [])]);
  }
  async unassignMember(farmId: string, userId: string): Promise<number> {
    return (await this.prisma.task.updateMany({ where: { farmId, assigneeId: userId, status: { in: ['TODO', 'REJECTED'] } }, data: { assigneeId: null, assigneeName: null } })).count;
  }
  async deleteByFarm(farmId: string): Promise<number> { return (await this.prisma.task.deleteMany({ where: { farmId } })).count; }
}
