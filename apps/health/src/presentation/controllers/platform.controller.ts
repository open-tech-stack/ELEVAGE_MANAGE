import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Clock } from '@elevage/common';
import { PlatformRole } from '@elevage/contracts';
import { PlatformRoles } from '@elevage/security';
import { FarmHealthStats, PlatformStatsReader } from '../../domain/ports/platform-stats';

@ApiTags('Console Open Numeric')
@ApiBearerAuth()
@Controller('health/platform')
export class HealthPlatformController {
  constructor(private readonly stats: PlatformStatsReader, private readonly clock: Clock) {}

  @Get('farm-stats') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Compteurs par ferme', description: 'Nombres seulement, pour la console Open Numeric.' })
  @ApiOkResponse({ description: 'Un compteur par ferme concernée' })
  farmStats(): Promise<FarmHealthStats[]> { return this.stats.perFarm(this.clock.now()); }
}
