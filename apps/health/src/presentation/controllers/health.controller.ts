import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { parseDay } from '../../domain/day';
import { RecordCareUseCase, ListCareUseCase, GetCareUseCase, DeleteCareUseCase } from '../../application/use-cases/care.use-cases';
import { AddIncidentCommentUseCase, ListIncidentCommentsUseCase, SetChecklistUseCase, StartIncidentUseCase, DeleteIncidentUseCase, GetIncidentUseCase, ListIncidentsUseCase, ReportIncidentUseCase, ResolveIncidentUseCase, UpdateIncidentUseCase } from '../../application/use-cases/incident.use-cases';
import { DeleteMortalityUseCase, ListMortalitiesUseCase, RecordMortalityUseCase } from '../../application/use-cases/mortality.use-cases';
import { GetHealthSummaryUseCase, ListFollowUpsUseCase, ListWithdrawalsUseCase } from '../../application/use-cases/summary.use-cases';
import {
  AddCommentDto, IncidentCommentDto, SetChecklistDto, CareDto, CarePageDto, FarmQueryDto, FollowUpDto, FollowUpsQueryDto, HealthSummaryDto, IncidentDto, IncidentPageDto, ListCareQueryDto, ListIncidentsQueryDto, ListMortalitiesQueryDto,
  MortalityDto, MortalityPageDto, RecordCareDto, RecordMortalityDto, ReportIncidentDto, ResolveIncidentDto, UpdateIncidentDto, WithdrawalDto,
} from '../dto/health.dto';
import { ApiErrorDto } from '../dto/error.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
const day = (v: string | undefined, label: string): Date | undefined => (v ? parseDay(v, label) : undefined);

@ApiTags('Santé : incidents, pertes et soins')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('health')
export class HealthController {
  constructor(
    private readonly report: ReportIncidentUseCase, private readonly getIncident: GetIncidentUseCase, private readonly listIncidents: ListIncidentsUseCase, private readonly updateIncident: UpdateIncidentUseCase,
    private readonly startIncident: StartIncidentUseCase, private readonly setChecklist: SetChecklistUseCase, private readonly addComment: AddIncidentCommentUseCase, private readonly listComments: ListIncidentCommentsUseCase, private readonly resolve: ResolveIncidentUseCase, private readonly deleteIncident: DeleteIncidentUseCase, private readonly recordMortality: RecordMortalityUseCase,
    private readonly listMortalities: ListMortalitiesUseCase, private readonly deleteMortality: DeleteMortalityUseCase, private readonly recordCare: RecordCareUseCase, private readonly listCare: ListCareUseCase,
    private readonly getCare: GetCareUseCase, private readonly deleteCare: DeleteCareUseCase, private readonly withdrawals: ListWithdrawalsUseCase, private readonly followUps: ListFollowUpsUseCase,
    private readonly summary: GetHealthSummaryUseCase,
  ) {}

  private c(p: Principal, req: Request) { return { userId: p.userId, bearer: bearerOf(req) }; }

  // --- Synthèse ---
  @Get('summary')
  @ApiOperation({ summary: 'Synthèse santé de la ferme', description: 'Incidents ouverts, pertes des 7 derniers jours, taux de perte par lot actif, délais d\u2019attente en cours, rappels.' })
  @ApiOkResponse({ type: HealthSummaryDto })
  doSummary(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<HealthSummaryDto> { return this.summary.execute({ ...this.c(p, req), farmId: q.farmId }); }

  @Get('withdrawals')
  @ApiOperation({ summary: 'Délais d\u2019attente en cours', description: 'Soins dont le délai d\u2019attente (saisi par l\u2019éleveur) n\u2019est pas écoulé : ne pas vendre ni abattre avant la date indiquée.' })
  @ApiOkResponse({ type: [WithdrawalDto] })
  doWithdrawals(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<WithdrawalDto[]> { return this.withdrawals.execute({ ...this.c(p, req), farmId: q.farmId }); }

  @Get('follow-ups')
  @ApiOperation({ summary: 'Rappels de soins (vaccins) en retard ou à venir' })
  @ApiOkResponse({ type: [FollowUpDto] })
  doFollowUps(@Query() q: FollowUpsQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<FollowUpDto[]> { return this.followUps.execute({ ...this.c(p, req), farmId: q.farmId, withinDays: q.withinDays }); }

  // --- Incidents ---
  @Post('incidents')
  @ApiOperation({ summary: 'Signaler un incident (tout membre de la ferme)', description: 'Observation d\u2019un problème : symptômes, blessure, prédateur, environnement. Écriture refusée si l\u2019abonnement n\u2019est pas actif.' })
  @ApiCreatedResponse({ type: IncidentDto })
  doReport(@Body() dto: ReportIncidentDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> {
    return this.report.execute({ ...this.c(p, req), ...dto, observedOn: day(dto.observedOn, 'observedOn') });
  }

  @Get('incidents')
  @ApiOperation({ summary: 'Incidents de la ferme', description: 'Du plus récent au plus ancien.' })
  @ApiOkResponse({ type: IncidentPageDto })
  doListIncidents(@Query() q: ListIncidentsQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentPageDto> {
    return this.listIncidents.execute({ ...this.c(p, req), farmId: q.farmId, status: q.status, severity: q.severity, category: q.category, batchId: q.batchId, page: { page: q.page, pageSize: q.pageSize } });
  }

  @Get('incident-comments')
  @ApiOperation({ summary: 'Discussions des incidents de la ferme', description: 'Les 500 derniers messages, du plus ancien au plus récent.' })
  @ApiOkResponse({ type: [IncidentCommentDto] })
  doListComments(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentCommentDto[]> { return this.listComments.execute({ ...this.c(p, req), farmId: q.farmId }); }

  @Post('incidents/:incidentId/comments')
  @ApiOperation({ summary: 'Écrire dans la discussion d\u2019un incident (tout membre)', description: 'Texte et/ou photo (référence d\u2019un fichier du service media). Impossible une fois l\u2019incident résolu.' })
  @ApiCreatedResponse({ type: IncidentCommentDto })
  doComment(@Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: AddCommentDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentCommentDto> { return this.addComment.execute({ ...this.c(p, req), incidentId, ...dto }); }

  @Post('incidents/:incidentId/start') @HttpCode(200)
  @ApiOperation({ summary: 'Prendre l\u2019incident en charge : « en traitement » (propriétaire ou superviseur)' })
  @ApiOkResponse({ type: IncidentDto })
  doStart(@Param('incidentId', ParseUUIDPipe) incidentId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> { return this.startIncident.execute({ ...this.c(p, req), incidentId }); }

  @Put('incidents/:incidentId/checklist')
  @ApiOperation({ summary: 'Remplacer la liste de contrôle (tout membre)', description: 'Vingt étapes au plus, chacune faite ou non.' })
  @ApiOkResponse({ type: IncidentDto })
  doChecklist(@Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: SetChecklistDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> { return this.setChecklist.execute({ ...this.c(p, req), incidentId, items: dto.items }); }

  @Get('incidents/:incidentId')
  @ApiOperation({ summary: 'Détail d\u2019un incident' })
  @ApiOkResponse({ type: IncidentDto })
  doGetIncident(@Param('incidentId', ParseUUIDPipe) incidentId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> { return this.getIncident.execute({ ...this.c(p, req), incidentId }); }

  @Patch('incidents/:incidentId')
  @ApiOperation({ summary: 'Modifier un incident ouvert (propriétaire ou superviseur)' })
  @ApiOkResponse({ type: IncidentDto })
  doUpdateIncident(@Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: UpdateIncidentDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> {
    return this.updateIncident.execute({ ...this.c(p, req), incidentId, ...dto });
  }

  @Post('incidents/:incidentId/resolve') @HttpCode(200)
  @ApiOperation({ summary: 'Marquer un incident comme résolu (propriétaire ou superviseur)' })
  @ApiOkResponse({ type: IncidentDto })
  doResolve(@Param('incidentId', ParseUUIDPipe) incidentId: string, @Body() dto: ResolveIncidentDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<IncidentDto> {
    return this.resolve.execute({ ...this.c(p, req), incidentId, note: dto.note, resolvedOn: day(dto.resolvedOn, 'resolvedOn') });
  }

  @Delete('incidents/:incidentId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un incident (propriétaire ou superviseur)' })
  async doDeleteIncident(@Param('incidentId', ParseUUIDPipe) incidentId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteIncident.execute({ ...this.c(p, req), incidentId }); }

  // --- Mortalité ---
  @Post('mortalities')
  @ApiOperation({ summary: 'Enregistrer des pertes dans un lot actif (tout membre de la ferme)', description: 'Le total des pertes ne peut pas dépasser l\u2019effectif de départ (`MORTALITY_EXCEEDS_BATCH`). Pas de modification : supprimer puis ressaisir.' })
  @ApiCreatedResponse({ type: MortalityDto })
  doRecordMortality(@Body() dto: RecordMortalityDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<MortalityDto> {
    return this.recordMortality.execute({ ...this.c(p, req), ...dto, occurredOn: day(dto.occurredOn, 'occurredOn') });
  }

  @Get('mortalities')
  @ApiOperation({ summary: 'Pertes enregistrées', description: 'Du plus récent au plus ancien ; filtres lot, cause et période.' })
  @ApiOkResponse({ type: MortalityPageDto })
  doListMortalities(@Query() q: ListMortalitiesQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<MortalityPageDto> {
    return this.listMortalities.execute({ ...this.c(p, req), farmId: q.farmId, batchId: q.batchId, cause: q.cause, from: day(q.from, 'from'), to: day(q.to, 'to'), page: { page: q.page, pageSize: q.pageSize } });
  }

  @Delete('mortalities/:mortalityId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un enregistrement de pertes (propriétaire ou superviseur)' })
  async doDeleteMortality(@Param('mortalityId', ParseUUIDPipe) mortalityId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteMortality.execute({ ...this.c(p, req), mortalityId }); }

  // --- Soins ---
  @Post('care')
  @ApiOperation({ summary: 'Enregistrer un soin (propriétaire ou superviseur)', description: 'Vaccin, traitement, visite du vétérinaire, tels que l\u2019éleveur les a faits. Aucun produit ni dose n\u2019est proposé par la plateforme. Un nouveau soin du même produit pour le même lot clôt le rappel précédent.' })
  @ApiCreatedResponse({ type: CareDto })
  doRecordCare(@Body() dto: RecordCareDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<CareDto> {
    return this.recordCare.execute({ ...this.c(p, req), ...dto, administeredOn: day(dto.administeredOn, 'administeredOn'), nextDueOn: day(dto.nextDueOn, 'nextDueOn') });
  }

  @Get('care')
  @ApiOperation({ summary: 'Soins enregistrés', description: 'Du plus récent au plus ancien ; filtres lot, type et période.' })
  @ApiOkResponse({ type: CarePageDto })
  doListCare(@Query() q: ListCareQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<CarePageDto> {
    return this.listCare.execute({ ...this.c(p, req), farmId: q.farmId, batchId: q.batchId, kind: q.kind, from: day(q.from, 'from'), to: day(q.to, 'to'), page: { page: q.page, pageSize: q.pageSize } });
  }

  @Get('care/:careId')
  @ApiOperation({ summary: 'Détail d\u2019un soin' })
  @ApiOkResponse({ type: CareDto })
  doGetCare(@Param('careId', ParseUUIDPipe) careId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<CareDto> { return this.getCare.execute({ ...this.c(p, req), careId }); }

  @Delete('care/:careId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un soin (propriétaire ou superviseur)' })
  async doDeleteCare(@Param('careId', ParseUUIDPipe) careId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteCare.execute({ ...this.c(p, req), careId }); }
}
