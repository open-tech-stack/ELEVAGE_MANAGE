import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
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
}

export class CompleteTaskDto {
  @ApiPropertyOptional({ example: 'Fait, 2 sacs utilisés', maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ListTasksQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(TaskStatus) }) @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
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
