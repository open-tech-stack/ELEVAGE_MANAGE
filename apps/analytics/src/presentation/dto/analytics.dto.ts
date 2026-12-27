import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { PageQueryDto } from '@elevage/common';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const meta = { type: 'object', properties: { page: { type: 'number' }, pageSize: { type: 'number' }, total: { type: 'number' }, totalPages: { type: 'number' } } } as const;

export class PeriodQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'Premier jour inclus (AAAA-MM-JJ). 30 derniers jours par défaut.' }) @IsOptional() @Matches(DAY, { message: 'from doit être au format AAAA-MM-JJ' }) from?: string;
  @ApiPropertyOptional({ example: '2026-12-31', description: 'Dernier jour inclus (AAAA-MM-JJ). Aujourd\u2019hui par défaut. Période de 366 jours au plus.' }) @IsOptional() @Matches(DAY, { message: 'to doit être au format AAAA-MM-JJ' }) to?: string;
}
export class DailyQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ example: 'tasks.task.completed', description: 'Un seul type d\u2019événement' }) @IsOptional() @IsString() @MaxLength(80) type?: string;
}
export class AuditQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'farms.farm.created' }) @IsOptional() @IsString() @MaxLength(80) type?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() actorId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() farmId?: string;
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @Matches(DAY, { message: 'from doit être au format AAAA-MM-JJ' }) from?: string;
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @Matches(DAY, { message: 'to doit être au format AAAA-MM-JJ' }) to?: string;
}

class PeriodDto { @ApiProperty({ example: '2026-12-01' }) from!: string; @ApiProperty({ example: '2026-12-31' }) to!: string }
class TypeCountDto { @ApiProperty({ example: 'tasks.task.completed' }) type!: string; @ApiProperty() count!: number }
export class OverviewDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ description: 'Personnes distinctes ayant agi sur la période' }) activeUsers!: number;
  @ApiProperty({ description: 'registrations, farmsCreated, batchesStarted, tasksCreated, tasksCompleted, incidentsReported, paymentsSubmitted, paymentsVerified, guidesPublished', type: 'object', additionalProperties: { type: 'number' } }) kpis!: Record<string, number>;
  @ApiProperty({ type: [TypeCountDto] }) totals!: TypeCountDto[];
}
class DayDto { @ApiProperty({ example: '2026-12-26' }) day!: string; @ApiProperty() total!: number; @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } }) counts!: Record<string, number> }
export class DailyDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ nullable: true }) type!: string | null;
  @ApiProperty({ type: [DayDto], description: 'Un élément par jour, y compris les jours sans activité' }) days!: DayDto[];
}
export class AuditEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty() eventId!: string; @ApiProperty({ example: 'farms.farm.created' }) type!: string;
  @ApiProperty({ nullable: true, format: 'uuid' }) actorId!: string | null; @ApiProperty({ nullable: true, format: 'uuid' }) farmId!: string | null;
  @ApiProperty({ description: 'Identifiants des objets concernés', type: 'object', additionalProperties: { type: 'string' } }) refs!: Record<string, string>;
  @ApiProperty() occurredAt!: string; @ApiProperty() recordedAt!: string;
}
export class AuditPageDto { @ApiProperty({ type: [AuditEntryDto] }) items!: AuditEntryDto[]; @ApiProperty(meta) meta!: unknown }
class ProgressDto {
  @ApiProperty() tasksCreated!: number; @ApiProperty() tasksCompleted!: number; @ApiProperty({ nullable: true, description: 'Pourcentage de tâches créées qui ont été terminées sur la période ; null s\u2019il n\u2019y en a pas' }) completionRate!: number | null;
  @ApiProperty() incidentsReported!: number; @ApiProperty() incidentsResolved!: number; @ApiProperty() mortalityEntries!: number; @ApiProperty() careRecorded!: number; @ApiProperty() batchesStarted!: number; @ApiProperty() batchesClosed!: number;
}
export class FarmActivityDto {
  @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ type: PeriodDto }) period!: PeriodDto; @ApiProperty({ type: ProgressDto }) progress!: ProgressDto;
  @ApiProperty({ type: [TypeCountDto] }) totals!: TypeCountDto[]; @ApiProperty({ type: [DayDto] }) daily!: DayDto[];
}
