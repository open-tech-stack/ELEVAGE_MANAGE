import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformRole } from '@elevage/contracts';
import { ServiceResolver } from '@elevage/discovery';
import { PlatformRoles } from '@elevage/security';
import { RouteTable } from '../routing/route-table';

/** Écran « Système » de la console Open Numeric : quels services sont en ligne, avec combien d'instances. */
@ApiTags('Passerelle')
@ApiBearerAuth()
@Controller('gateway')
export class ServicesStatusController {
  constructor(private readonly routes: RouteTable, private readonly resolver: ServiceResolver) {}

  @Get('services') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'État des services' })
  async services() {
    const rows = await Promise.all(this.routes.services.map(async (name) => {
      const instances = await this.resolver.list(name).catch(() => []);
      return { name, status: instances.length ? 'up' : 'down', instances: instances.map((i) => ({ id: i.id, url: i.url })) };
    }));
    return { services: rows, checkedAt: new Date().toISOString() };
  }
}
