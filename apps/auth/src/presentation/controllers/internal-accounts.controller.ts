import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { NotFoundError } from '@elevage/common';
import { IsNotEmpty, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { InternalOnly } from '@elevage/security';
import { GetAccountContactUseCase, ProvisionAccountUseCase } from '../../application/use-cases/provision-account.use-case';

class ProvisionAccountDto {
  @ApiProperty({ example: 'Issa Ouedraogo' }) @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty({ example: '70123456' }) @IsString() @IsNotEmpty() @MaxLength(20) phone!: string;
  @ApiProperty({ format: 'uuid', description: 'Propriétaire qui ajoute le membre' }) @IsUUID() createdBy!: string;
}
class ProvisionedAccountDto {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ description: 'false : le numéro avait déjà un compte, réutilisé' }) created!: boolean;
  @ApiProperty({ nullable: true, description: 'Code d\u2019accès, renvoyé une seule fois, uniquement à la création' }) code!: string | null;
}

class AccountContactDto {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ description: 'false : compte bloqué' }) active!: boolean;
}

/** Réservé aux autres services (clé x-internal-key). Jamais exposé par la passerelle. */
@ApiTags('Interne (service à service)')
@ApiHeader({ name: 'x-internal-key', required: true })
@Controller('internal/accounts')
export class InternalAccountsController {
  constructor(private readonly provision: ProvisionAccountUseCase, private readonly contact: GetAccountContactUseCase) {}

  @Post() @HttpCode(200) @InternalOnly()
  @ApiOperation({ summary: 'Créer (ou retrouver) le compte d\u2019un membre d\u2019équipe', description: 'Utilisé par farms quand un propriétaire ajoute un superviseur ou un agent.' })
  @ApiOkResponse({ type: ProvisionedAccountDto })
  create(@Body() dto: ProvisionAccountDto): Promise<ProvisionedAccountDto> { return this.provision.execute(dto); }

  @Get(':userId') @InternalOnly()
  @ApiOperation({ summary: 'Coordonnées d\u2019un compte', description: 'Utilisé par notifications pour envoyer un SMS. Ne renvoie ni code ni secret.' })
  @ApiOkResponse({ type: AccountContactDto })
  async get(@Param('userId', ParseUUIDPipe) userId: string): Promise<AccountContactDto> {
    const c = await this.contact.execute(userId);
    if (!c) throw new NotFoundError('Compte introuvable');
    return c;
  }
}
