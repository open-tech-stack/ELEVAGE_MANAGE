import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Forme de toutes les erreurs de l'API. */
export class ApiErrorDto {
  @ApiProperty({ example: 401 }) statusCode!: number;
  @ApiProperty({ example: 'INVALID_CREDENTIALS', description: 'Code stable, à utiliser côté client' }) code!: string;
  @ApiProperty({ example: 'Numéro ou code incorrect' }) message!: string;
  @ApiPropertyOptional({ example: { attemptsLeft: 3 } }) details?: unknown;
  @ApiPropertyOptional() correlationId?: string;
  @ApiProperty() path!: string;
  @ApiProperty({ format: 'date-time' }) timestamp!: string;
}
