import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class HistoryMessageDto {
  @ApiProperty({ enum: ['user', 'assistant'] }) @IsEnum(['user', 'assistant']) role!: 'user' | 'assistant';
  @ApiProperty() @IsString() @MaxLength(4000) content!: string;
}

export class ChatDto {
  @ApiProperty({ example: 'Mes poussins de 10 jours se serrent les uns contre les autres, que faire ?', maxLength: 1000 })
  @IsString() @MinLength(2) @MaxLength(1000) message!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Ferme concernée : l\u2019assistant adapte ses conseils à ce qu\u2019elle contient, et c\u2019est le quota de son propriétaire qui est utilisé' })
  @IsOptional() @IsUUID() farmId?: string;
  @ApiPropertyOptional({ type: [HistoryMessageDto], description: 'Échanges précédents (les 10 derniers sont pris en compte). Rien n\u2019est conservé côté serveur.' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => HistoryMessageDto) history?: HistoryMessageDto[];
}

export class UsageDto {
  @ApiProperty({ example: '2026-12' }) period!: string;
  @ApiProperty() used!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() remaining!: number;
  @ApiProperty({ example: '2027-01-01', description: 'Date de remise à zéro du compteur' }) resetsOn!: string;
}

export class ChatResponseDto {
  @ApiProperty() answer!: string;
  @ApiProperty({ description: 'true : la réponse du modèle mentionnait un médicament ou une dose et a été remplacée' }) filtered!: boolean;
  @ApiProperty({ example: 'z-ai/glm-5.3:free' }) model!: string;
  @ApiProperty({ type: UsageDto }) usage!: UsageDto;
}

export class UsageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() farmId?: string;
}
