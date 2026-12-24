import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { GetMySubscriptionUseCase, GetSubscriptionUseCase, ListSubscriptionsUseCase, ManageSubscriptionUseCase } from '../../application/use-cases/subscription.use-cases';
import { ChangePlanDto, ExtendDto, ListSubscriptionsQueryDto, MySubscriptionDto, ReasonDto, SubscriptionDto, SubscriptionPageDto } from '../dto/billing.dto';
import { ApiErrorDto } from '../dto/error.dto';

const VIEW = [PlatformRole.Finance, PlatformRole.Support, PlatformRole.Content];

@ApiTags('Abonnements')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly mine: GetMySubscriptionUseCase, private readonly list: ListSubscriptionsUseCase, private readonly get: GetSubscriptionUseCase, private readonly manage: ManageSubscriptionUseCase) {}

  @Get('me')
  @ApiOperation({ summary: 'Mon abonnement et la prochaine étape', description: 'Le champ « next » dit où diriger le propriétaire : choisir une formule, attendre la vérification, créer sa ferme, renouveler ou contacter Open Numeric.' })
  @ApiOkResponse({ type: MySubscriptionDto })
  me(@CurrentPrincipal() p: Principal): Promise<MySubscriptionDto> { return this.mine.execute(p.userId); }

  @Get() @PlatformRoles(...VIEW)
  @ApiOperation({ summary: 'Abonnements des propriétaires (console)' })
  @ApiOkResponse({ type: SubscriptionPageDto })
  search(@Query() q: ListSubscriptionsQueryDto): Promise<SubscriptionPageDto> { return this.list.execute({ status: q.status, planId: q.planId }, { page: q.page, pageSize: q.pageSize }); }

  @Get('owners/:ownerId') @PlatformRoles(...VIEW)
  @ApiOperation({ summary: 'Abonnement d\u2019un propriétaire avec son historique' })
  @ApiOkResponse({ type: SubscriptionDto })
  one(@Param('ownerId', ParseUUIDPipe) ownerId: string): Promise<SubscriptionDto> { return this.get.execute(ownerId); }

  @Post('owners/:ownerId/extend') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Prolonger (geste commercial, correction)' }) @ApiOkResponse({ type: SubscriptionDto })
  extend(@Param('ownerId', ParseUUIDPipe) o: string, @Body() dto: ExtendDto, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.manage.execute({ ownerId: o, actorId: p.userId, action: { type: 'extend', days: dto.days, note: dto.note } }); }

  @Post('owners/:ownerId/change-plan') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Changer la formule sans paiement' }) @ApiOkResponse({ type: SubscriptionDto })
  change(@Param('ownerId', ParseUUIDPipe) o: string, @Body() dto: ChangePlanDto, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.manage.execute({ ownerId: o, actorId: p.userId, action: { type: 'change-plan', planId: dto.planId, note: dto.note } }); }

  @Post('owners/:ownerId/suspend') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Suspendre (motif obligatoire) : les fermes passent en lecture seule' }) @ApiOkResponse({ type: SubscriptionDto })
  suspend(@Param('ownerId', ParseUUIDPipe) o: string, @Body() dto: ReasonDto, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.manage.execute({ ownerId: o, actorId: p.userId, action: { type: 'suspend', reason: dto.reason } }); }

  @Post('owners/:ownerId/resume') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Reprendre un abonnement suspendu' }) @ApiOkResponse({ type: SubscriptionDto })
  resume(@Param('ownerId', ParseUUIDPipe) o: string, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.manage.execute({ ownerId: o, actorId: p.userId, action: { type: 'resume' } }); }

  @Post('owners/:ownerId/terminate') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Résilier (motif obligatoire)' }) @ApiOkResponse({ type: SubscriptionDto })
  terminate(@Param('ownerId', ParseUUIDPipe) o: string, @Body() dto: ReasonDto, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.manage.execute({ ownerId: o, actorId: p.userId, action: { type: 'terminate', reason: dto.reason } }); }
}
