import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { NotFoundError } from '@elevage/common';
import { InternalOnly } from '@elevage/security';
import { FarmRepository, MemberRepository } from '../../domain/ports/repositories';

class FarmManagersDto {
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty({ type: [String], description: 'Propriétaire et superviseurs actifs : ceux qui valident le travail des agents' }) managerIds!: string[];
}

/** Réservé aux autres services (clé x-internal-key). Jamais exposé par la passerelle. */
@ApiTags('Interne (service à service)')
@ApiHeader({ name: 'x-internal-key', required: true })
@Controller('internal/farms')
export class InternalFarmsController {
  constructor(private readonly farms: FarmRepository, private readonly members: MemberRepository) {}

  @Get(':farmId/managers') @InternalOnly()
  @ApiOperation({ summary: 'Responsables d\u2019une ferme', description: 'Utilisé par tasks pour désigner qui doit valider une tâche.' })
  @ApiOkResponse({ type: FarmManagersDto })
  async managers(@Param('farmId', ParseUUIDPipe) farmId: string): Promise<FarmManagersDto> {
    const farm = await this.farms.find(farmId);
    if (!farm) throw new NotFoundError('Ferme introuvable');
    const ownerId = farm.snapshot.ownerId;
    const supervisors = (await this.members.listByFarm(farmId)).filter((m) => m.role === 'SUPERVISOR' && m.snapshot.active).map((m) => m.snapshot.userId);
    return { ownerId, managerIds: [ownerId, ...supervisors] };
  }
}
