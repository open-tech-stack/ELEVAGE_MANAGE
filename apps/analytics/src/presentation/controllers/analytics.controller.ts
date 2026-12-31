import { Controller, Get, Param, ParseUUIDPipe, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PlatformRole } from '@elevage/contracts';
import { PlatformRoles } from '@elevage/security';
import { AuditUseCase, FarmActivityUseCase, FarmAuditUseCase, PlatformDailyUseCase, PlatformOverviewUseCase } from '../../application/use-cases/analytics.use-cases';
import { AuditPageDto, AuditQueryDto, DailyDto, DailyQueryDto, FarmActivityDto, OverviewDto, PeriodQueryDto } from '../dto/analytics.dto';
import { ApiErrorDto } from '../dto/error.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');

@ApiTags('Statistiques')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly overview: PlatformOverviewUseCase, private readonly daily: PlatformDailyUseCase, private readonly audit: AuditUseCase, private readonly farm: FarmActivityUseCase, private readonly farmAudit: FarmAuditUseCase) {}

  @Get('overview') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Indicateurs de la plateforme (Open Numeric)', description: 'Inscriptions, fermes, bandes, tâches, incidents, paiements, guides, personnes actives. Les opérations financières des fermes ne sont jamais comptées ici.' })
  @ApiOkResponse({ type: OverviewDto })
  doOverview(@Query() q: PeriodQueryDto): Promise<OverviewDto> { return this.overview.execute(q); }

  @Get('usage/daily') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Usage jour par jour (Open Numeric)', description: 'Nombre d\u2019événements par jour et par type ; `type` pour suivre un seul type.' })
  @ApiOkResponse({ type: DailyDto })
  doDaily(@Query() q: DailyQueryDto): Promise<DailyDto> { return this.daily.execute(q); }

  @Get('audit') @PlatformRoles(PlatformRole.Support)
  @ApiOperation({ summary: 'Journal d\u2019audit (Open Numeric)', description: 'Qui a fait quoi, où et quand. Seulement des identifiants : ni montant, ni salaire, ni texte saisi.' })
  @ApiOkResponse({ type: AuditPageDto })
  doAudit(@Query() q: AuditQueryDto): Promise<AuditPageDto> {
    return this.audit.execute({ type: q.type, actorId: q.actorId, farmId: q.farmId, from: q.from, to: q.to, page: { page: q.page, pageSize: q.pageSize } }) as unknown as Promise<AuditPageDto>;
  }

  @Get('farms/:farmId/activity')
  @ApiOperation({ summary: 'Activité et progression d\u2019une ferme', description: 'Propriétaire et superviseurs. Les opérations financières ne sont comptées que pour le propriétaire.' })
  @ApiOkResponse({ type: FarmActivityDto })
  doFarm(@Param('farmId', ParseUUIDPipe) farmId: string, @Query() q: PeriodQueryDto, @Req() req: Request): Promise<FarmActivityDto> { return this.farm.execute({ farmId, bearer: bearerOf(req), from: q.from, to: q.to }); }

  @Get('farms/:farmId/audit')
  @ApiOperation({ summary: 'Journal d\u2019audit de ma ferme', description: 'Propriétaire seulement : qui a fait quoi et quand. Seulement des identifiants : ni montant, ni salaire, ni texte saisi.' })
  @ApiOkResponse({ type: AuditPageDto })
  doFarmAudit(@Param('farmId', ParseUUIDPipe) farmId: string, @Query() q: AuditQueryDto, @Req() req: Request): Promise<AuditPageDto> {
    return this.farmAudit.execute({ farmId, bearer: bearerOf(req), type: q.type, actorId: q.actorId, from: q.from, to: q.to, page: { page: q.page, pageSize: q.pageSize } }) as unknown as Promise<AuditPageDto>;
  }
}
