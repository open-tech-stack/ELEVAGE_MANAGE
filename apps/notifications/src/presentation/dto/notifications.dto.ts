import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { AnnouncementAudience, AnnouncementKind, AnnouncementLevel, NotificationKind, SmsStatus } from '@elevage/contracts';

const bool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);
const meta = { type: 'object', properties: { page: { type: 'number' }, pageSize: { type: 'number' }, total: { type: 'number' }, totalPages: { type: 'number' } } } as const;

export class ListNotificationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'true : seulement les non lues' }) @IsOptional() @Transform(bool) @IsBoolean() unread?: boolean;
}
export class SetPreferencesDto { @ApiProperty({ description: 'Recevoir les SMS importants (paiement, abonnement)' }) @IsBoolean() sms!: boolean }
export class CreateAnnouncementDto {
  @ApiProperty({ example: 'Maintenance dimanche' }) @IsString() @MinLength(3) @MaxLength(120) title!: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(2000) body!: string;
  @ApiProperty({ enum: Object.values(AnnouncementLevel) }) @IsEnum(AnnouncementLevel) level!: AnnouncementLevel;
  @ApiPropertyOptional({ enum: Object.values(AnnouncementKind), description: 'Information par défaut' }) @IsOptional() @IsEnum(AnnouncementKind) kind?: AnnouncementKind;
  @ApiPropertyOptional({ enum: Object.values(AnnouncementAudience), description: 'Tout le monde par défaut' }) @IsOptional() @IsEnum(AnnouncementAudience) audience?: AnnouncementAudience;
  @ApiPropertyOptional({ format: 'date-time', description: 'Maintenant par défaut' }) @IsOptional() @IsISO8601() startsAt?: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, description: 'Sans fin par défaut' }) @IsOptional() @IsISO8601() endsAt?: string;
}
export class UpdateAnnouncementDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(120) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(2000) body?: string;
  @ApiPropertyOptional({ enum: Object.values(AnnouncementLevel) }) @IsOptional() @IsEnum(AnnouncementLevel) level?: AnnouncementLevel;
  @ApiPropertyOptional({ enum: Object.values(AnnouncementKind) }) @IsOptional() @IsEnum(AnnouncementKind) kind?: AnnouncementKind;
  @ApiPropertyOptional({ enum: Object.values(AnnouncementAudience) }) @IsOptional() @IsEnum(AnnouncementAudience) audience?: AnnouncementAudience;
  @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsISO8601() startsAt?: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, description: 'null : sans fin' }) @IsOptional() @IsISO8601() endsAt?: string | null;
}
export class ListSmsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: Object.values(SmsStatus) }) @IsOptional() @IsEnum(SmsStatus) status?: SmsStatus;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() userId?: string;
}

export class NotificationDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ enum: Object.values(NotificationKind) }) kind!: string; @ApiProperty() title!: string; @ApiProperty() body!: string;
  @ApiProperty({ description: 'Identifiants utiles pour ouvrir l\u2019écran concerné (ferme, tâche, incident…)', type: 'object', additionalProperties: true }) data!: Record<string, unknown>;
  @ApiProperty() read!: boolean; @ApiProperty({ nullable: true }) readAt!: string | null; @ApiProperty() createdAt!: string;
}
export class NotificationPageDto { @ApiProperty({ type: [NotificationDto] }) items!: NotificationDto[]; @ApiProperty(meta) meta!: unknown }
export class UnreadCountDto { @ApiProperty() notifications!: number; @ApiProperty() announcements!: number; @ApiProperty() total!: number }
export class UpdatedDto { @ApiProperty() updated!: number }
export class PreferencesDto { @ApiProperty() sms!: boolean }
export class AnnouncementDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty() title!: string; @ApiProperty() body!: string; @ApiProperty({ enum: Object.values(AnnouncementLevel) }) level!: string;
  @ApiProperty({ enum: Object.values(AnnouncementKind) }) kind!: string; @ApiProperty({ enum: Object.values(AnnouncementAudience) }) audience!: string;
  @ApiProperty() startsAt!: string; @ApiProperty({ nullable: true }) endsAt!: string | null; @ApiProperty({ description: 'Visible en ce moment' }) active!: boolean; @ApiProperty() createdAt!: string;
}
export class UserAnnouncementDto extends AnnouncementDto { @ApiProperty() read!: boolean }
export class AnnouncementPageDto { @ApiProperty({ type: [AnnouncementDto] }) items!: AnnouncementDto[]; @ApiProperty(meta) meta!: unknown }
export class SmsDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) userId!: string; @ApiProperty({ nullable: true }) phone!: string | null; @ApiProperty() text!: string;
  @ApiProperty({ enum: Object.values(NotificationKind) }) kind!: string; @ApiProperty({ enum: Object.values(SmsStatus) }) status!: string; @ApiProperty({ example: 'simulated' }) provider!: string;
  @ApiProperty({ nullable: true }) error!: string | null; @ApiProperty() createdAt!: string; @ApiProperty({ nullable: true }) sentAt!: string | null;
}
export class SmsPageDto { @ApiProperty({ type: [SmsDto] }) items!: SmsDto[]; @ApiProperty(meta) meta!: unknown }
