import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class HistoryMessageDto {
  @ApiProperty({ enum: ['user', 'assistant'] }) @IsEnum(['user', 'assistant']) role!: 'user' | 'assistant';
  @ApiProperty() @IsString() @MaxLength(4000) content!: string;
}

export class ChatDto {
  @ApiProperty({ example: 'Mes poussins de 10 jours se serrent les uns contre les autres, que faire ?', maxLength: 1000 })
  @IsString() @MinLength(2) @MaxLength(1000) message!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Ferme concernée : l\u2019assistant adapte ses conseils à ce qu\u2019elle contient, et c\u2019est le quota de son propriétaire qui est utilisé' })
  @IsOptional() @IsUUID() farmId?: string;
  @ApiPropertyOptional({ type: [HistoryMessageDto], description: 'Échanges précédents (les 10 derniers sont pris en compte). Le serveur garde de son côté l\u2019historique personnel de l\u2019auteur.' })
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
  @ApiProperty({ format: 'uuid', description: 'Identifiant de l\u2019échange (pour le noter)' }) id!: string;
  @ApiProperty() answer!: string;
  @ApiProperty({ description: 'true : la réponse du modèle mentionnait un médicament ou une dose et a été remplacée' }) filtered!: boolean;
  @ApiProperty({ example: 'z-ai/glm-5.3:free' }) model!: string;
  @ApiProperty({ type: UsageDto }) usage!: UsageDto;
}

export class UsageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() farmId?: string;
}

export class ExchangeDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid', nullable: true }) farmId!: string | null;
  @ApiProperty() question!: string;
  @ApiProperty() answer!: string;
  @ApiProperty() filtered!: boolean;
  @ApiProperty() model!: string;
  @ApiProperty({ nullable: true, description: '1 utile, -1 pas utile, null non noté' }) rating!: number | null;
  @ApiProperty() createdAt!: Date;
}

export class RateDto {
  @ApiProperty({ enum: [1, -1, 0], description: '0 retire la note' }) @IsInt() @IsIn([1, -1, 0]) rating!: number;
}
