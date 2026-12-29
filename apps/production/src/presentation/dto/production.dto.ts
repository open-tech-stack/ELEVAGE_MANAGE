import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { BatchEventType, Species, StockMoveKind } from '@elevage/contracts';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MSG = 'date attendue au format AAAA-MM-JJ';
const dayDoc = { format: 'date', example: '2026-12-29' };

export class FarmQueryDto { @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string }

// --- Journal du lot ---
export class RecordBatchEventDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() batchId!: string;
  @ApiProperty({ enum: Object.values(BatchEventType), description: 'FEEDING : kg · WEIGHING : avgWeightG · WATER : temp/ph/o2 · NOTE : note · ADD/LOSS : count (propriétaire et superviseurs)' }) @IsEnum(BatchEventType) type!: BatchEventType;
  @ApiPropertyOptional({ description: 'Animaux ajoutés ou perdus (ADD, LOSS). Les morts se déclarent dans le service health.' }) @IsOptional() @IsInt() @Min(1) @Max(1_000_000) @Type(() => Number) count?: number;
  @ApiPropertyOptional({ description: 'Aliment distribué, en kg (FEEDING)' }) @IsOptional() @IsNumber() @Min(0.001) @Max(10_000) @Type(() => Number) kg?: number;
  @ApiPropertyOptional({ description: 'Poids moyen mesuré, en grammes (WEIGHING)' }) @IsOptional() @IsNumber() @Min(0.1) @Max(50_000) @Type(() => Number) avgWeightG?: number;
  @ApiPropertyOptional({ description: 'Nombre d\u2019animaux pesés' }) @IsOptional() @IsInt() @Min(1) @Type(() => Number) sampleSize?: number;
  @ApiPropertyOptional({ description: 'Température de l\u2019eau en °C (WATER)' }) @IsOptional() @IsNumber() @Min(0) @Max(50) @Type(() => Number) temp?: number;
  @ApiPropertyOptional({ description: 'pH (WATER)' }) @IsOptional() @IsNumber() @Min(0) @Max(14) @Type(() => Number) ph?: number;
  @ApiPropertyOptional({ description: 'Oxygène dissous en mg/L (WATER)' }) @IsOptional() @IsNumber() @Min(0) @Max(30) @Type(() => Number) o2?: number;
  @ApiPropertyOptional({ format: 'uuid', description: 'FEEDING : article de stock (en kg) à débiter de la quantité distribuée' }) @IsOptional() @IsUUID() stockItemId?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) occurredOn?: string;
  @ApiPropertyOptional({ example: '07:30', description: 'Heure locale ; maintenant par défaut' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'heure attendue au format HH:MM' }) occurredAt?: string;
}
export class ListBatchEventsQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ enum: Object.values(BatchEventType) }) @IsOptional() @IsEnum(BatchEventType) type?: BatchEventType;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}
export class BatchEventDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ format: 'uuid' }) batchId!: string;
  @ApiProperty({ enum: Object.values(BatchEventType) }) type!: BatchEventType;
  @ApiProperty({ nullable: true }) count!: number | null; @ApiProperty({ nullable: true }) kg!: number | null; @ApiProperty({ nullable: true }) avgWeightG!: number | null; @ApiProperty({ nullable: true }) sampleSize!: number | null;
  @ApiProperty({ nullable: true }) temp!: number | null; @ApiProperty({ nullable: true }) ph!: number | null; @ApiProperty({ nullable: true }) o2!: number | null;
  @ApiProperty({ format: 'uuid', nullable: true }) stockItemId!: string | null; @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty(dayDoc) occurredOn!: string; @ApiProperty({ example: '07:30' }) occurredAt!: string; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class PageMetaDto { @ApiProperty() page!: number; @ApiProperty() pageSize!: number; @ApiProperty() total!: number; @ApiProperty() totalPages!: number }
export class BatchEventPageDto { @ApiProperty({ type: [BatchEventDto] }) items!: BatchEventDto[]; @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto }

// --- Stock ---
export class CreateStockItemDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ enum: Object.values(Species) }) @IsEnum(Species) species!: Species;
  @ApiProperty({ example: 'Aliment chair' }) @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @ApiProperty({ example: 'kg' }) @IsString() @MinLength(1) @MaxLength(12) unit!: string;
  @ApiPropertyOptional({ description: 'Quantité de départ (crée une entrée « Stock initial »)' }) @IsOptional() @IsNumber() @Min(0) @Type(() => Number) qty?: number;
  @ApiPropertyOptional({ description: 'Consommation journalière estimée : prévoit la rupture' }) @IsOptional() @IsNumber() @Min(0) @Type(() => Number) dailyUse?: number;
  @ApiPropertyOptional({ description: 'Coût unitaire en F CFA (information, pas de paiement)' }) @IsOptional() @IsInt() @Min(0) @Type(() => Number) unitCost?: number;
}
export class UpdateStockItemDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(12) unit?: string;
  @ApiPropertyOptional({ enum: Object.values(Species) }) @IsOptional() @IsEnum(Species) species?: Species;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Type(() => Number) dailyUse?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Type(() => Number) unitCost?: number;
}
export class MoveStockDto {
  @ApiProperty({ enum: [StockMoveKind.Receipt, StockMoveKind.Adjust], description: 'RECEIPT : entrée notée (positive). ADJUST : correction d\u2019inventaire (positive ou négative).' }) @IsEnum({ RECEIPT: 'RECEIPT', ADJUST: 'ADJUST' }) kind!: 'RECEIPT' | 'ADJUST';
  @ApiProperty({ example: 200 }) @IsNumber() @Type(() => Number) qty!: number;
  @ApiPropertyOptional({ example: 'Achat noté' }) @IsOptional() @IsString() @MaxLength(120) label?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) occurredOn?: string;
}
export class ListMovesQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() itemId?: string;
}
export class StockItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ enum: Object.values(Species) }) species!: string;
  @ApiProperty() name!: string; @ApiProperty() unit!: string; @ApiProperty() qty!: number; @ApiProperty() dailyUse!: number; @ApiProperty() unitCost!: number;
  @ApiProperty({ nullable: true, description: 'Jours restants au rythme estimé' }) daysLeft!: number | null; @ApiProperty({ description: 'Moins de 7 jours de réserve' }) low!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string; @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class StockMoveDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) itemId!: string; @ApiProperty({ format: 'uuid' }) farmId!: string;
  @ApiProperty({ enum: Object.values(StockMoveKind) }) kind!: string; @ApiProperty({ description: 'Positif = entrée, négatif = sortie' }) delta!: number; @ApiProperty() label!: string;
  @ApiProperty(dayDoc) occurredOn!: string; @ApiProperty({ format: 'uuid', nullable: true }) batchEventId!: string | null; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class StockMovePageDto { @ApiProperty({ type: [StockMoveDto] }) items!: StockMoveDto[]; @ApiProperty({ type: PageMetaDto }) meta!: PageMetaDto }

// --- Statistiques et protocoles ---
export class BatchStatsQueryDto { @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string }
export class ApplyProtocolDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Responsable des tâches créées (membre actif de la ferme)' }) @IsOptional() @IsUUID() assigneeId?: string;
  @ApiPropertyOptional({ default: false, description: 'Créer aussi les tâches déjà échues (lot déclaré en retard)' }) @IsOptional() @IsBoolean() includePast?: boolean;
}
export class ProtocolApplyResultDto { @ApiProperty({ format: 'uuid' }) batchId!: string; @ApiProperty() templateCode!: string; @ApiProperty() templateVersion!: number; @ApiProperty() tasksCreated!: number }
