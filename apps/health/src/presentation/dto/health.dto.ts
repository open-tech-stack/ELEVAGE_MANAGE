import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { CareKind, IncidentCategory, IncidentSeverity, IncidentStatus, MortalityCause } from '@elevage/contracts';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MSG = 'date attendue au format AAAA-MM-JJ';
const dayDoc = { format: 'date', example: '2026-12-25' };

export class FarmQueryDto { @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string }

// --- Incidents ---
export class ReportIncidentDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ enum: Object.values(IncidentCategory) }) @IsEnum(IncidentCategory) category!: IncidentCategory;
  @ApiProperty({ enum: Object.values(IncidentSeverity) }) @IsEnum(IncidentSeverity) severity!: IncidentSeverity;
  @ApiProperty({ example: 'Poulets qui toussent dans le poulailler 2' }) @IsString() @MinLength(2) @MaxLength(120) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiPropertyOptional({ description: 'Nombre d\u2019animaux touchés' }) @IsOptional() @IsInt() @Min(1) @Type(() => Number) affectedCount?: number;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) observedOn?: string;
}
export class UpdateIncidentDto {
  @ApiPropertyOptional({ enum: Object.values(IncidentCategory) }) @IsOptional() @IsEnum(IncidentCategory) category?: IncidentCategory;
  @ApiPropertyOptional({ enum: Object.values(IncidentSeverity) }) @IsOptional() @IsEnum(IncidentSeverity) severity?: IncidentSeverity;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) title?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsInt() @Min(1) affectedCount?: number | null;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID() batchId?: string | null;
}
export class ResolveIncidentDto {
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) resolvedOn?: string;
}
export class ListIncidentsQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(IncidentStatus) }) @IsOptional() @IsEnum(IncidentStatus) status?: IncidentStatus;
  @ApiPropertyOptional({ enum: Object.values(IncidentSeverity) }) @IsOptional() @IsEnum(IncidentSeverity) severity?: IncidentSeverity;
  @ApiPropertyOptional({ enum: Object.values(IncidentCategory) }) @IsOptional() @IsEnum(IncidentCategory) category?: IncidentCategory;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
}

// --- Mortalité ---
export class RecordMortalityDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ format: 'uuid', description: 'Lot actif' }) @IsUUID() batchId!: string;
  @ApiProperty({ example: 3, minimum: 1 }) @IsInt() @Min(1) @Max(1_000_000) count!: number;
  @ApiProperty({ enum: Object.values(MortalityCause) }) @IsEnum(MortalityCause) cause!: MortalityCause;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) occurredOn?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Incident lié' }) @IsOptional() @IsUUID() incidentId?: string;
}
export class ListMortalitiesQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ enum: Object.values(MortalityCause) }) @IsOptional() @IsEnum(MortalityCause) cause?: MortalityCause;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}

// --- Soins ---
export class RecordCareDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ enum: Object.values(CareKind) }) @IsEnum(CareKind) kind!: CareKind;
  @ApiProperty({ example: 'Vaccin Newcastle', description: 'Nom du produit tel qu\u2019écrit sur l\u2019étiquette ou l\u2019ordonnance' }) @IsString() @MinLength(2) @MaxLength(120) productName!: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) administeredOn?: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 365, description: 'Délai d\u2019attente indiqué par l\u2019étiquette ou le vétérinaire : pas de vente ni d\u2019abattage avant la fin' }) @IsOptional() @IsInt() @Min(0) @Max(365) withdrawalDays?: number;
  @ApiPropertyOptional({ ...dayDoc, description: 'Prochain rappel (vaccin)' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) nextDueOn?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() incidentId?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class ListCareQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ enum: Object.values(CareKind) }) @IsOptional() @IsEnum(CareKind) kind?: CareKind;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}
export class FollowUpsQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ default: 14, minimum: 1, maximum: 90 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(90) withinDays?: number;
}

// --- Réponses ---
const meta = { type: 'object', properties: { page: { type: 'number' }, pageSize: { type: 'number' }, total: { type: 'number' }, totalPages: { type: 'number' } } } as const;
export class IncidentDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ format: 'uuid', nullable: true }) batchId!: string | null;
  @ApiProperty({ enum: Object.values(IncidentCategory) }) category!: string; @ApiProperty({ enum: Object.values(IncidentSeverity) }) severity!: string; @ApiProperty({ enum: Object.values(IncidentStatus) }) status!: string;
  @ApiProperty() title!: string; @ApiProperty({ nullable: true }) description!: string | null; @ApiProperty({ nullable: true }) affectedCount!: number | null;
  @ApiProperty(dayDoc) observedOn!: string; @ApiProperty({ format: 'uuid' }) reportedBy!: string; @ApiProperty() createdAt!: string;
  @ApiProperty({ nullable: true }) resolvedOn!: string | null; @ApiProperty({ nullable: true }) resolvedBy!: string | null; @ApiProperty({ nullable: true }) resolutionNote!: string | null;
  @ApiProperty({ description: 'Liste de contrôle : étapes à faire', example: [{ label: 'Isoler les sujets', done: true }] }) checklist!: Array<{ label: string; done: boolean }>;
}
export class IncidentCommentDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) incidentId!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ format: 'uuid' }) authorId!: string;
  @ApiProperty({ nullable: true }) text!: string | null; @ApiProperty({ nullable: true, description: 'Référence d\u2019un fichier du service media' }) photo!: string | null; @ApiProperty() createdAt!: string;
}
export class AddCommentDto {
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) text?: string;
  @ApiPropertyOptional({ description: 'Référence de la photo envoyée au service media', maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) photo?: string;
}
export class ChecklistItemDto { @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) label!: string; @ApiProperty() @IsBoolean() done!: boolean }
export class SetChecklistDto { @ApiProperty({ type: [ChecklistItemDto] }) @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ChecklistItemDto) items!: ChecklistItemDto[] }
export class IncidentPageDto { @ApiProperty({ type: [IncidentDto] }) items!: IncidentDto[]; @ApiProperty(meta) meta!: unknown }
export class MortalityDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ format: 'uuid' }) batchId!: string; @ApiProperty() count!: number;
  @ApiProperty({ enum: Object.values(MortalityCause) }) cause!: string; @ApiProperty(dayDoc) occurredOn!: string; @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty({ nullable: true }) incidentId!: string | null; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty() createdAt!: string;
}
export class MortalityPageDto { @ApiProperty({ type: [MortalityDto] }) items!: MortalityDto[]; @ApiProperty(meta) meta!: unknown }
export class CareDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ nullable: true }) batchId!: string | null; @ApiProperty({ nullable: true }) incidentId!: string | null;
  @ApiProperty({ enum: Object.values(CareKind) }) kind!: string; @ApiProperty() productName!: string; @ApiProperty(dayDoc) administeredOn!: string;
  @ApiProperty({ nullable: true }) withdrawalDays!: number | null; @ApiProperty({ nullable: true }) withdrawalEndsOn!: string | null;
  @ApiProperty({ description: 'Délai d\u2019attente non écoulé' }) withdrawalActive!: boolean; @ApiProperty({ nullable: true }) nextDueOn!: string | null; @ApiProperty() followUpOpen!: boolean;
  @ApiProperty({ nullable: true }) note!: string | null; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty() createdAt!: string;
}
export class CarePageDto { @ApiProperty({ type: [CareDto] }) items!: CareDto[]; @ApiProperty(meta) meta!: unknown }
export class WithdrawalDto {
  @ApiProperty({ format: 'uuid' }) careId!: string; @ApiProperty({ nullable: true, description: 'null : toute la ferme' }) batchId!: string | null; @ApiProperty() productName!: string;
  @ApiProperty(dayDoc) administeredOn!: string; @ApiProperty(dayDoc) withdrawalEndsOn!: string; @ApiProperty() daysLeft!: number;
}
export class FollowUpDto {
  @ApiProperty({ format: 'uuid' }) careId!: string; @ApiProperty({ nullable: true }) batchId!: string | null; @ApiProperty({ enum: Object.values(CareKind) }) kind!: string; @ApiProperty() productName!: string;
  @ApiProperty(dayDoc) nextDueOn!: string; @ApiProperty() daysLeft!: number; @ApiProperty() overdue!: boolean;
}
export class BatchHealthDto {
  @ApiProperty({ format: 'uuid' }) batchId!: string; @ApiProperty() name!: string; @ApiProperty() initialCount!: number; @ApiProperty() totalLosses!: number;
  @ApiProperty({ description: 'Pertes cumulées / effectif de départ, en %' }) lossRatePercent!: number; @ApiProperty() lossesLast7Days!: number; @ApiProperty() remaining!: number;
}
export class FollowUpCountDto { @ApiProperty() overdue!: number; @ApiProperty() next14Days!: number }
export class HealthSummaryDto {
  @ApiProperty() openIncidents!: number; @ApiProperty() openHighSeverityIncidents!: number; @ApiProperty() lossesLast7Days!: number; @ApiProperty() activeWithdrawals!: number;
  @ApiProperty({ type: FollowUpCountDto }) followUps!: FollowUpCountDto; @ApiProperty({ type: [BatchHealthDto] }) batches!: BatchHealthDto[];
}
