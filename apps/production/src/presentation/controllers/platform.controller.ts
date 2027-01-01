import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Clock } from '@elevage/common';
import { PlatformRole } from '@elevage/contracts';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { Principal } from '@elevage/contracts';
import { ListTemplateStatusUseCase, ValidateTemplateUseCase } from '../../application/use-cases/protocol.use-cases';
import { FarmProductionStats, PlatformStatsReader } from '../../domain/ports/platform-stats';

export class ValidateTemplateDto { @IsString() @MinLength(2) @MaxLength(80) validatedBy!: string }

@ApiTags('Console Open Numeric')
@ApiBearerAuth()
@Controller('production/platform')
export class ProductionPlatformController {
  constructor(private readonly stats: PlatformStatsReader, private readonly clock: Clock, private readonly validate: ValidateTemplateUseCase) {}

  @Get('farm-stats') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Compteurs par ferme', description: 'Nombres seulement, pour la console Open Numeric.' })
  @ApiOkResponse({ description: 'Un compteur par ferme concernée' })
  farmStats(): Promise<FarmProductionStats[]> { return this.stats.perFarm(this.clock.now()); }

  @Post('templates/:code/validate') @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Valider le protocole de référence d\u2019une espèce', description: 'La validation porte sur la version actuelle du protocole ; elle tombe si le protocole change.' })
  validateTemplate(@Param('code') code: string, @Body() dto: ValidateTemplateDto, @CurrentPrincipal() p: Principal) {
    return this.validate.execute({ code, validatedBy: dto.validatedBy, userId: p.userId });
  }
}

@ApiTags('Protocoles')
@ApiBearerAuth()
@Controller('production/template-status')
export class TemplateStatusController {
  constructor(private readonly list: ListTemplateStatusUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Validation des protocoles de référence par Open Numeric', description: 'validatedBy est null tant que la version en vigueur n\u2019a pas été validée.' })
  @ApiOkResponse({ type: [Object] })
  status() { return this.list.execute(); }
}
