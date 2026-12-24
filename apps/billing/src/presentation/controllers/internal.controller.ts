import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InternalOnly } from '@elevage/security';
import { GetEntitlementsUseCase } from '../../application/use-cases/subscription.use-cases';
import { EntitlementsDto } from '../dto/billing.dto';

/** Réservé aux autres services (clé x-internal-key). Jamais exposé par la passerelle. */
@ApiTags('Interne (service à service)')
@ApiHeader({ name: 'x-internal-key', required: true })
@Controller('internal')
export class InternalController {
  constructor(private readonly entitlements: GetEntitlementsUseCase) {}

  @Get('entitlements/:ownerId') @InternalOnly()
  @ApiOperation({ summary: 'Droits d\u2019un propriétaire : état, verrou, limites et fonctions de sa formule', description: 'Utilisé par farms, tasks, ai-gateway… pour appliquer les limites et verrouiller en lecture seule.' })
  @ApiOkResponse({ type: EntitlementsDto })
  get(@Param('ownerId', ParseUUIDPipe) ownerId: string): Promise<EntitlementsDto> { return this.entitlements.execute(ownerId); }
}
