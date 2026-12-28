import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { TaskCategory, TaskPriority, TaskRecurrence, TaskStatus } from '@elevage/contracts';

const bool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

export class CreateTaskDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ example: 'Nourrir les poulets du lot 1' }) @IsString() @MinLength(2) @MaxLength(120) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiProperty({ enum: Object.values(TaskCategory) }) @IsEnum(TaskCategory) category!: TaskCategory;
  @ApiPropertyOptional({ enum: Object.values(TaskPriority), default: 'NORMAL' }) @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @ApiProperty({ format: 'date-time', example: '2026-12-26T06:00:00Z' }) @IsISO8601() dueAt!: string;
  @ApiPropertyOptional({ enum: Object.values(TaskRecurrence), default: 'NONE', description: 'À la fin de la tâche, la suivante est créée automatiquement' }) @IsOptional() @IsEnum(TaskRecurrence) recurrence?: TaskRecurrence;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Propriétaire ou membre actif de la ferme' }) @IsOptional() @IsUUID() assigneeId?: string;
  @ApiPropertyOptional({ default: false, description: 'Un agent doit joindre une preuve ; son envoi attend la validation du responsable' }) @IsOptional() @IsBoolean() proofRequired?: boolean;
}

export class UpdateTaskDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) title?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @ApiPropertyOptional({ enum: Object.values(TaskCategory) }) @IsOptional() @IsEnum(TaskCategory) category?: TaskCategory;
  @ApiPropertyOptional({ enum: Object.values(TaskPriority) }) @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsISO8601() dueAt?: string;
  @ApiPropertyOptional({ enum: Object.values(TaskRecurrence) }) @IsOptional() @IsEnum(TaskRecurrence) recurrence?: TaskRecurrence;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID() batchId?: string | null;
  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'null : retirer le responsable' }) @IsOptional() @IsUUID() assigneeId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() proofRequired?: boolean;
}

const num = () => (target: object, key: string) => { Min(0)(target, key); IsNumber()(target, key); IsOptional()(target, key); ApiPropertyOptional()(target, key); };
export class TaskProofDto {
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ description: 'Photo en data-URL (petite, compressée côté application)' }) @IsOptional() @IsString() @MaxLength(400_000) photo?: string;
  @num() count?: number; @num() kg?: number; @num() totalKg?: number; @num() temp?: number; @num() ph?: number; @num() o2?: number;
}
export class CompleteTaskDto {
  @ApiPropertyOptional({ example: 'Fait, 2 sacs utilisés', maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ type: TaskProofDto, description: 'Obligatoire pour un agent quand la tâche demande une preuve' }) @IsOptional() @ValidateNested() @Type(() => TaskProofDto) proof?: TaskProofDto;
}
export class PostponeTaskDto {
  @ApiProperty({ example: 'Pluie forte ce matin', minLength: 2, maxLength: 300 }) @IsString() @MinLength(2) @MaxLength(300) reason!: string;
  @ApiProperty({ format: 'date-time', description: 'Nouvelle échéance proposée' }) @IsISO8601() newDueAt!: string;
}
export class ReviewTaskDto {
  @ApiProperty({ enum: ['approve', 'reject'] }) @IsIn(['approve', 'reject']) decision!: 'approve' | 'reject';
  @ApiPropertyOptional({ maxLength: 500, description: 'Obligatoire pour refuser une tâche envoyée' }) @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class ListTasksQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(TaskStatus), description: 'TODO inclut les tâches refusées à refaire' }) @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @ApiPropertyOptional({ enum: Object.values(TaskCategory) }) @IsOptional() @IsEnum(TaskCategory) category?: TaskCategory;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Ignoré pour un agent : il ne voit que ses tâches' }) @IsOptional() @IsUUID() assigneeId?: string;
  @ApiPropertyOptional({ description: 'true : seulement les tâches à faire dont l\u2019échéance est passée' }) @IsOptional() @Transform(bool) @IsBoolean() overdue?: boolean;
  @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsISO8601() dueFrom?: string;
  @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsISO8601() dueTo?: string;
}
export class MyTasksQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: Object.values(TaskStatus), default: 'TODO' }) @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(bool) @IsBoolean() overdue?: boolean;
}
export class SummaryQueryDto { @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string }

export class AssigneeDto { @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ nullable: true }) name!: string | null }
export class TaskDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) farmId!: string;
  @ApiProperty({ format: 'uuid', nullable: true }) batchId!: string | null;
  @ApiProperty() title!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ enum: Object.values(TaskCategory) }) category!: string;
  @ApiProperty({ enum: Object.values(TaskPriority) }) priority!: string;
  @ApiProperty({ enum: Object.values(TaskStatus) }) status!: string;
  @ApiProperty({ type: AssigneeDto, nullable: true }) assignee!: AssigneeDto | null;
  @ApiProperty({ format: 'date-time' }) dueAt!: string;
  @ApiProperty({ description: 'À faire et échéance dépassée' }) overdue!: boolean;
  @ApiProperty({ enum: Object.values(TaskRecurrence) }) recurrence!: string;
  @ApiProperty({ format: 'uuid', nullable: true }) seriesId!: string | null;
  @ApiProperty({ format: 'uuid' }) createdBy!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ nullable: true }) completedAt!: string | null;
  @ApiProperty({ nullable: true }) completedBy!: string | null;
  @ApiProperty({ nullable: true }) completionNote!: string | null;
  @ApiProperty() proofRequired!: boolean;
  @ApiProperty({ type: TaskProofDto, nullable: true }) proof!: TaskProofDto | null;
  @ApiProperty({ nullable: true, description: 'Motif du dernier refus ou commentaire du responsable' }) reviewComment!: string | null;
  @ApiProperty({ nullable: true }) postponeReason!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true, description: 'Échéance proposée dans une demande de report' }) requestedDueAt!: string | null;
}
export class TaskPageDto {
  @ApiProperty({ type: [TaskDto] }) items!: TaskDto[];
  @ApiProperty() meta!: { page: number; pageSize: number; total: number; totalPages: number };
}
export class CompletedTaskDto {
  @ApiProperty({ type: TaskDto }) task!: TaskDto;
  @ApiProperty({ type: TaskDto, nullable: true, description: 'Prochaine occurrence si la tâche se répète' }) next!: TaskDto | null;
}
export class TaskSummaryDto {
  @ApiProperty() todo!: number; @ApiProperty() overdue!: number; @ApiProperty() dueToday!: number; @ApiProperty() doneLast7Days!: number;
}
