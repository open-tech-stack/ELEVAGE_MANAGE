import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsISO8601, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { BatchStatus, MemberRole, SalaryPeriod, Species } from '@elevage/contracts';

const speciesValues = Object.values(Species);

export class CreateFarmDto {
  @ApiProperty({ example: 'Ferme Sawadogo' }) @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @ApiPropertyOptional({ example: 'Koudougou' }) @IsOptional() @IsString() @MaxLength(120) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class UpdateFarmDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) location?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) notes?: string | null;
  @ApiPropertyOptional({ description: 'Une tâche est en retard après ce nombre d\u2019heures' }) @IsOptional() @IsInt() @Min(0) @Max(72) lateAfterHours?: number;
  @ApiPropertyOptional({ description: 'Alerte de stock sous ce nombre de jours' }) @IsOptional() @IsInt() @Min(1) @Max(60) lowStockDays?: number;
  @ApiPropertyOptional({ description: 'Alerte de mortalité (% par saisie)' }) @IsOptional() @IsNumber() @Min(0.1) @Max(100) mortalityAlertPct?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() supervisorSeesMargin?: boolean;
}

export class FarmSettingsDto {
  @ApiProperty() lateAfterHours!: number; @ApiProperty() lowStockDays!: number; @ApiProperty() mortalityAlertPct!: number; @ApiProperty() supervisorSeesMargin!: boolean;
}

export class FarmDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) location!: string | null;
  @ApiProperty({ nullable: true }) notes!: string | null;
  @ApiProperty({ enum: ['OWNER', ...Object.values(MemberRole)], description: 'Mon rôle dans cette ferme' }) myRole!: string;
  @ApiProperty({ description: 'true : suspendue par Open Numeric, plus aucune action possible' }) suspended!: boolean;
  @ApiProperty({ nullable: true, description: 'Motif de la suspension' }) suspendedReason!: string | null;
  @ApiProperty({ type: FarmSettingsDto }) settings!: FarmSettingsDto;
  @ApiProperty() createdAt!: string;
}

export class SuspendFarmDto { @ApiProperty({ example: 'Paiement contesté, vérification en cours' }) @IsString() @MinLength(3) @MaxLength(300) reason!: string }
export class FarmCountsDto { @ApiProperty() members!: number; @ApiProperty() activeBatches!: number; @ApiProperty() closedBatches!: number }
export class FarmDetailDto extends FarmDto { @ApiProperty({ type: FarmCountsDto }) counts!: FarmCountsDto }

export class RemunerationDto {
  @ApiProperty({ example: 30000, description: 'Montant en F CFA' }) @IsInt() @Min(0) @Max(100_000_000) amount!: number;
  @ApiProperty({ enum: Object.values(SalaryPeriod), example: 'MONTHLY' }) @IsEnum(SalaryPeriod) period!: SalaryPeriod;
}

export class AddMemberDto {
  @ApiProperty({ example: 'Issa Ouedraogo' }) @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty({ example: '70123456', description: 'Son numéro sert à la connexion ; un compte est créé s\u2019il n\u2019en a pas' }) @IsString() @MaxLength(20) phone!: string;
  @ApiProperty({ enum: Object.values(MemberRole) }) @IsEnum(MemberRole) role!: MemberRole;
  @ApiProperty({ type: RemunerationDto, description: 'Rémunération obligatoire (peut être 0). Visible du propriétaire seulement.' }) @IsObject() @ValidateNested() @Type(() => RemunerationDto) remuneration!: RemunerationDto;
  @ApiPropertyOptional({ enum: speciesValues, isArray: true, description: 'Périmètre : vide = toute la ferme' }) @IsOptional() @IsArray() @IsEnum(Species, { each: true }) scopeSpecies?: Species[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) scopeBatchIds?: string[];
}
export class UpdateMemberDto {
  @ApiPropertyOptional({ enum: Object.values(MemberRole) }) @IsOptional() @IsEnum(MemberRole) role?: MemberRole;
  @ApiPropertyOptional({ type: RemunerationDto }) @IsOptional() @ValidateNested() @Type(() => RemunerationDto) remuneration?: RemunerationDto;
  @ApiPropertyOptional({ enum: speciesValues, isArray: true }) @IsOptional() @IsArray() @IsEnum(Species, { each: true }) scopeSpecies?: Species[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) scopeBatchIds?: string[];
  @ApiPropertyOptional({ description: 'false : accès suspendu sans supprimer le membre' }) @IsOptional() @IsBoolean() active?: boolean;
}

export class MemberDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) farmId!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ enum: Object.values(MemberRole) }) role!: string;
  @ApiProperty({ enum: speciesValues, isArray: true }) scopeSpecies!: string[];
  @ApiProperty({ type: [String] }) scopeBatchIds!: string[];
  @ApiProperty() active!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiPropertyOptional({ type: RemunerationDto, description: 'Seulement pour le propriétaire' }) remuneration?: RemunerationDto;
}
export class AddedMemberDto {
  @ApiProperty({ type: MemberDto }) member!: MemberDto;
  @ApiProperty({ description: 'true : un nouveau compte a été créé pour ce numéro' }) accountCreated!: boolean;
  @ApiProperty({ nullable: true, description: 'Code d\u2019accès du nouveau compte : affiché une seule fois' }) accessCode!: string | null;
}

export class ResetMemberCodeResultDto { @ApiProperty({ description: 'Nouveau code d\u2019accès : affiché une seule fois' }) accessCode!: string }

export class StartBatchDto {
  @ApiProperty({ enum: speciesValues }) @IsEnum(Species) species!: Species;
  @ApiProperty({ example: 'Bande de mars' }) @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @ApiProperty({ example: 500, minimum: 1 }) @IsInt() @Min(1) @Max(1_000_000) initialCount!: number;
  @ApiProperty({ example: '2026-12-01', description: 'Date de mise en place' }) @IsISO8601({ strict: true }) startedOn!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class UpdateBatchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(1_000_000) initialCount?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) notes?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'Bâtiment ou bassin' }) @IsOptional() @IsString() @MaxLength(80) building?: string | null;
  @ApiPropertyOptional({ description: 'Jour de vente prévu' }) @IsOptional() @IsInt() @Min(1) @Max(730) saleDay?: number;
  @ApiPropertyOptional({ description: 'Prix de vente prévu (F)' }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000) salePrice?: number;
  @ApiPropertyOptional({ description: 'Prix de l\u2019aliment (F/kg)' }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000) priceFeed?: number;
  @ApiPropertyOptional({ description: 'Prix d\u2019un jeune (F)' }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000) priceYoung?: number;
}
export class CloseBatchDto {
  @ApiPropertyOptional({ example: '2026-12-24', description: 'Par défaut : aujourd\u2019hui' }) @IsOptional() @IsISO8601({ strict: true }) closedOn?: string;
}
export class ListBatchesQueryDto {
  @ApiPropertyOptional({ enum: Object.values(BatchStatus) }) @IsOptional() @IsEnum(BatchStatus) status?: 'ACTIVE' | 'CLOSED';
}
export class BatchDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) farmId!: string;
  @ApiProperty({ enum: speciesValues }) species!: string;
  @ApiProperty() name!: string;
  @ApiProperty() initialCount!: number;
  @ApiProperty({ example: '2026-12-01' }) startedOn!: string;
  @ApiProperty({ enum: Object.values(BatchStatus) }) status!: string;
  @ApiProperty({ nullable: true }) closedOn!: string | null;
  @ApiProperty({ description: 'Âge du lot en jours (figé à la clôture)' }) ageDays!: number;
  @ApiProperty({ nullable: true }) notes!: string | null;
  @ApiProperty({ nullable: true }) building!: string | null;
  @ApiProperty({ nullable: true }) saleDay!: number | null;
  @ApiProperty({ nullable: true }) salePrice!: number | null;
  @ApiProperty({ nullable: true }) priceFeed!: number | null;
  @ApiProperty({ nullable: true }) priceYoung!: number | null;
}

export class ContentBatchDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: speciesValues }) species!: string;
  @ApiProperty({ enum: Object.values(BatchStatus) }) status!: string;
  @ApiProperty() ageDays!: number;
}
export class FarmContentProfileDto {
  @ApiProperty({ format: 'uuid' }) farmId!: string;
  @ApiProperty({ enum: speciesValues, isArray: true, description: 'Espèces présentes (lots en cours) : les guides proposés en dépendent' }) species!: string[];
  @ApiProperty() hasActiveBatches!: boolean;
  @ApiProperty({ type: [ContentBatchDto] }) batches!: ContentBatchDto[];
}
