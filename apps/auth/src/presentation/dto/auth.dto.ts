import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PlatformRole, UserStatus } from '@elevage/contracts';

const CODE = /^\d{4,8}$/;
const CODE_MSG = 'Le code est composé de chiffres uniquement';

export class RegisterDto {
  @ApiProperty({ example: 'Adama Sawadogo' }) @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty({ example: '70000001', description: 'Numéro local (8 chiffres) ou international (+226…)' }) @IsString() @IsNotEmpty() @MaxLength(20) phone!: string;
  @ApiProperty({ example: '111111', description: 'Code à 6 chiffres' }) @Matches(CODE, { message: CODE_MSG }) code!: string;
}

export class LoginDto {
  @ApiProperty({ example: '70000001' }) @IsString() @IsNotEmpty() @MaxLength(20) phone!: string;
  @ApiProperty({ example: '111111' }) @Matches(CODE, { message: CODE_MSG }) code!: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @MinLength(20) @MaxLength(200) refreshToken!: string;
}

export class LogoutDto {
  @ApiPropertyOptional({ description: 'Déconnecter tous les appareils' }) @IsOptional() @IsBoolean() everywhere?: boolean;
}

export class ChangeCodeDto {
  @ApiProperty() @Matches(CODE, { message: CODE_MSG }) currentCode!: string;
  @ApiProperty() @Matches(CODE, { message: CODE_MSG }) newCode!: string;
}

export class UserResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ example: '+22670000001' }) phone!: string;
  @ApiProperty({ enum: Object.values(PlatformRole) }) platformRole!: PlatformRole;
  @ApiProperty({ enum: Object.values(UserStatus) }) status!: UserStatus;
  @ApiProperty({ nullable: true, type: String }) blockedReason!: string | null;
  @ApiProperty({ nullable: true, type: String, format: 'date-time' }) blockedAt!: string | null;
  @ApiProperty() suspicious!: boolean;
  @ApiProperty({ description: 'Verrouillé temporairement après trop d\u2019essais' }) locked!: boolean;
  @ApiProperty() mustChangeCode!: boolean;
  @ApiProperty({ nullable: true, type: String, format: 'date-time' }) lastLoginAt!: string | null;
  @ApiProperty({ nullable: true, type: String }) createdBy!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class AuthResponseDto {
  @ApiProperty({ example: 'Bearer' }) tokenType!: 'Bearer';
  @ApiProperty() accessToken!: string;
  @ApiProperty({ description: 'Durée de validité en secondes' }) expiresIn!: number;
  @ApiProperty() refreshToken!: string;
  @ApiProperty({ type: UserResponseDto }) user!: UserResponseDto;
}
