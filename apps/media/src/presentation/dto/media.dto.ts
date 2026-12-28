import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { MediaKind, MediaPurpose } from '@elevage/contracts';

export class UploadMediaDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Ferme concernée. Absent pour un fichier de la plateforme (GUIDE, PARTNER, ANNOUNCEMENT).' }) @IsOptional() @IsUUID() farmId?: string;
  @ApiPropertyOptional({ enum: Object.values(MediaPurpose), default: 'OTHER' }) @IsOptional() @IsEnum(MediaPurpose) purpose?: MediaPurpose;
  @ApiPropertyOptional({ example: 'TASK', description: 'Type de l\u2019élément auquel le fichier est joint' }) @IsOptional() @IsString() @MaxLength(30) refType?: string;
  @ApiPropertyOptional({ description: 'Identifiant de cet élément' }) @IsOptional() @IsString() @MaxLength(60) refId?: string;
}
export class ListMediaQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() farmId?: string;
  @ApiPropertyOptional({ example: 'INCIDENT' }) @IsOptional() @IsString() @MaxLength(30) refType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) refId?: string;
  @ApiPropertyOptional({ enum: Object.values(MediaPurpose) }) @IsOptional() @IsEnum(MediaPurpose) purpose?: MediaPurpose;
  @ApiPropertyOptional({ enum: Object.values(MediaKind) }) @IsOptional() @IsEnum(MediaKind) kind?: MediaKind;
}
export class MediaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid', nullable: true }) farmId!: string | null;
  @ApiProperty({ enum: Object.values(MediaKind) }) kind!: string;
  @ApiProperty({ enum: Object.values(MediaPurpose) }) purpose!: string;
  @ApiProperty({ example: 'image/jpeg' }) contentType!: string;
  @ApiProperty({ description: 'Octets' }) size!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) refType!: string | null;
  @ApiProperty({ nullable: true }) refId!: string | null;
  @ApiProperty({ format: 'uuid' }) uploadedBy!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ description: 'Adresse du contenu (jeton requis)' }) contentUrl!: string;
}
export class MediaPageDto {
  @ApiProperty({ type: [MediaDto] }) items!: MediaDto[];
  @ApiProperty() meta!: { page: number; pageSize: number; total: number; totalPages: number };
}
export class UploadBodyDto { @ApiProperty({ type: 'string', format: 'binary' }) file!: unknown; }
