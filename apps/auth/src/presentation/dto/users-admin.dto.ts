import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { PlatformRole, UserStatus } from '@elevage/contracts';
import { UserResponseDto } from './auth.dto';

export class CreateOwnerDto {
  @ApiProperty({ example: 'Moussa Kaboré' }) @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty({ example: '70123456' }) @IsString() @IsNotEmpty() @MaxLength(20) phone!: string;
}

export class BlockUserDto {
  @ApiProperty({ example: 'Compte piraté', description: 'Motif obligatoire, conservé dans le journal' }) @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}

export class FlagUserDto {
  @ApiProperty() @IsBoolean() suspicious!: boolean;
}

const toBool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : undefined);

export class ListUsersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Recherche par nom ou numéro' }) @IsOptional() @IsString() @MaxLength(50) q?: string;
  @ApiPropertyOptional({ enum: Object.values(UserStatus) }) @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() suspicious?: boolean;
  @ApiPropertyOptional({ enum: Object.values(PlatformRole) }) @IsOptional() @IsEnum(PlatformRole) platformRole?: PlatformRole;
}

export class IssuedCodeResponseDto {
  @ApiProperty({ type: UserResponseDto }) user!: UserResponseDto;
  @ApiProperty({ description: 'Code d\u2019accès : affiché une seule fois, non récupérable ensuite', example: '482913' }) code!: string;
}

export class UserPageMetaDto {
  @ApiProperty() page!: number; @ApiProperty() pageSize!: number; @ApiProperty() total!: number; @ApiProperty() totalPages!: number;
}
export class UserPageResponseDto {
  @ApiProperty({ type: [UserResponseDto] }) items!: UserResponseDto[];
  @ApiProperty({ type: UserPageMetaDto }) meta!: UserPageMetaDto;
}
