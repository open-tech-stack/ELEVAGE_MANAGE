import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { GuideTopic, Species, VerificationMethod, VerificationStatus } from '@elevage/contracts';

const bool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

export class AttachmentDto {
  @ApiProperty({ example: 'Fiche de démarrage' }) @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @ApiProperty({ example: 'https://exemple.org/fiche.pdf', description: 'Adresse http(s)' }) @IsString() @MinLength(8) @MaxLength(500) url!: string;
}
export class CreateGuideDto {
  @ApiProperty({ example: 'Démarrage des poussins de chair' }) @IsString() @MinLength(3) @MaxLength(120) title!: string;
  @ApiProperty({ description: '10 à 300 caractères' }) @IsString() @MinLength(10) @MaxLength(300) summary!: string;
  @ApiProperty({ description: 'Texte du guide (Markdown), 20 à 20 000 caractères' }) @IsString() @MinLength(20) @MaxLength(20000) body!: string;
  @ApiProperty({ enum: Object.values(GuideTopic) }) @IsEnum(GuideTopic) topic!: GuideTopic;
  @ApiPropertyOptional({ enum: Object.values(Species), nullable: true, description: 'Absent : valable pour toutes les espèces' }) @IsOptional() @IsEnum(Species) species?: Species;
  @ApiPropertyOptional({ minimum: 0, maximum: 1500, description: 'Âge minimal du lot, en jours' }) @IsOptional() @IsInt() @Min(0) @Max(1500) ageFromDays?: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 1500, description: 'Âge maximal du lot, en jours' }) @IsOptional() @IsInt() @Min(0) @Max(1500) ageToDays?: number;
  @ApiPropertyOptional({ type: [AttachmentDto], description: 'Dix liens au plus' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => AttachmentDto) attachments?: AttachmentDto[];
}
export class UpdateGuideDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(120) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(10) @MaxLength(300) summary?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(20) @MaxLength(20000) body?: string;
  @ApiPropertyOptional({ enum: Object.values(GuideTopic) }) @IsOptional() @IsEnum(GuideTopic) topic?: GuideTopic;
  @ApiPropertyOptional({ enum: Object.values(Species), nullable: true, description: 'null : toutes les espèces' }) @IsOptional() @IsEnum(Species) species?: Species | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(1500) ageFromDays?: number | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(1500) ageToDays?: number | null;
  @ApiPropertyOptional({ type: [AttachmentDto] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => AttachmentDto) attachments?: AttachmentDto[];
}
export class VerifyGuideDto {
  @ApiProperty({ enum: Object.values(VerificationStatus) }) @IsEnum(VerificationStatus) status!: VerificationStatus;
  @ApiPropertyOptional({ enum: Object.values(VerificationMethod), description: 'Requis pour VERIFIED' }) @IsOptional() @IsEnum(VerificationMethod) method?: VerificationMethod;
  @ApiPropertyOptional({ description: 'Vétérinaire : nom' }) @IsOptional() @IsString() @MaxLength(100) name?: string;
  @ApiPropertyOptional({ description: 'Vétérinaire : téléphone ou e-mail' }) @IsOptional() @IsString() @MaxLength(100) contact?: string;
  @ApiPropertyOptional({ description: 'Norme : référence du justificatif' }) @IsOptional() @IsString() @MaxLength(200) reference?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class ListGuidesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: Object.values(Species), description: 'Inclut aussi les guides sans espèce' }) @IsOptional() @IsEnum(Species) species?: Species;
  @ApiPropertyOptional({ enum: Object.values(GuideTopic) }) @IsOptional() @IsEnum(GuideTopic) topic?: GuideTopic;
  @ApiPropertyOptional({ enum: Object.values(VerificationStatus) }) @IsOptional() @IsEnum(VerificationStatus) verification?: VerificationStatus;
  @ApiPropertyOptional({ description: 'Recherche dans le titre et le résumé' }) @IsOptional() @IsString() @MaxLength(80) q?: string;
  @ApiPropertyOptional({ description: 'Open Numeric seulement : false pour les brouillons' }) @IsOptional() @Transform(bool) @IsBoolean() published?: boolean;
}
export class RecommendedQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(GuideTopic) }) @IsOptional() @IsEnum(GuideTopic) topic?: GuideTopic;
}

const meta = { type: 'object', properties: { page: { type: 'number' }, pageSize: { type: 'number' }, total: { type: 'number' }, totalPages: { type: 'number' } } } as const;
export class VerificationDto {
  @ApiProperty({ enum: Object.values(VerificationStatus) }) status!: string;
  @ApiProperty({ enum: Object.values(VerificationMethod), nullable: true }) method!: string | null;
  @ApiProperty({ nullable: true }) verifierName!: string | null; @ApiProperty({ nullable: true }) verifierContact!: string | null;
  @ApiProperty({ nullable: true }) standardReference!: string | null; @ApiProperty({ nullable: true }) note!: string | null; @ApiProperty({ nullable: true }) verifiedAt!: string | null;
}
export class GuideSummaryDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty() title!: string; @ApiProperty() summary!: string; @ApiProperty({ enum: Object.values(GuideTopic) }) topic!: string;
  @ApiProperty({ enum: Object.values(Species), nullable: true }) species!: string | null; @ApiProperty({ nullable: true }) ageFromDays!: number | null; @ApiProperty({ nullable: true }) ageToDays!: number | null;
  @ApiProperty() published!: boolean; @ApiProperty({ type: VerificationDto }) verification!: VerificationDto; @ApiProperty() version!: number; @ApiProperty() updatedAt!: string;
}
export class GuideDto extends GuideSummaryDto {
  @ApiProperty() body!: string; @ApiProperty({ type: [AttachmentDto] }) attachments!: AttachmentDto[]; @ApiProperty({ nullable: true }) publishedAt!: string | null; @ApiProperty() createdAt!: string;
}
export class GuidePageDto { @ApiProperty({ type: [GuideSummaryDto] }) items!: GuideSummaryDto[]; @ApiProperty(meta) meta!: unknown }
export class RecommendedGuideDto extends GuideSummaryDto {
  @ApiProperty({ type: [String], description: 'Lots actifs de la ferme auxquels le guide s\u2019applique (vide pour un guide général)' }) matchedBatchIds!: string[];
}
export class RecommendationsDto {
  @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ enum: Object.values(Species), isArray: true }) species!: string[];
  @ApiProperty({ type: [RecommendedGuideDto], description: 'Vérifiés d\u2019abord, puis par titre' }) items!: RecommendedGuideDto[];
}

// --- Partenaires ---
const PARTNER_KINDS = ['VENDOR', 'BUYER'] as const; const PARTNER_MODELS = ['AD', 'COMMISSION'] as const;
export class ListPartnersQueryDto {
  @ApiPropertyOptional({ enum: PARTNER_KINDS }) @IsOptional() @IsEnum(PARTNER_KINDS) kind?: (typeof PARTNER_KINDS)[number];
  @ApiPropertyOptional({ enum: Object.values(Species) }) @IsOptional() @IsEnum(Species) species?: Species;
}
export class CreatePartnerDto {
  @ApiProperty({ enum: PARTNER_KINDS }) @IsEnum(PARTNER_KINDS) kind!: (typeof PARTNER_KINDS)[number];
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty() @IsString() @MinLength(6) @MaxLength(20) phone!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) region?: string;
  @ApiPropertyOptional({ enum: Object.values(Species), isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsEnum(Species, { each: true }) species?: Species[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600) description?: string;
  @ApiPropertyOptional({ enum: PARTNER_MODELS }) @IsOptional() @IsEnum(PARTNER_MODELS) model?: (typeof PARTNER_MODELS)[number];
  @ApiPropertyOptional({ description: 'Francs CFA' }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000) fee?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visible?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() paid?: boolean;
}
export class UpdatePartnerDto {
  @ApiPropertyOptional({ enum: PARTNER_KINDS }) @IsOptional() @IsEnum(PARTNER_KINDS) kind?: (typeof PARTNER_KINDS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(6) @MaxLength(20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) region?: string;
  @ApiPropertyOptional({ enum: Object.values(Species), isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsEnum(Species, { each: true }) species?: Species[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600) description?: string;
  @ApiPropertyOptional({ enum: PARTNER_MODELS }) @IsOptional() @IsEnum(PARTNER_MODELS) model?: (typeof PARTNER_MODELS)[number];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100_000_000) fee?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visible?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() paid?: boolean;
}

export class RecordProgressDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() guideId!: string;
  @ApiPropertyOptional({ description: 'Score du quiz, 0 à 100' }) @IsOptional() @IsInt() @Min(0) @Max(100) score?: number;
}
