import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { ActivateFreePlanUseCase, CancelDeclarationUseCase, ListPaymentsUseCase, RecordManualPaymentUseCase, RejectPaymentUseCase, SubmitDeclarationUseCase, VerifyPaymentUseCase } from '../../application/use-cases/payment.use-cases';
import { ActivateFreeDto, DeclarePaymentDto, ListPaymentsQueryDto, ManualPaymentDto, PaymentDto, PaymentPageDto, RejectPaymentDto, SubscriptionDto, VerifyPaymentDto, VerifyResultDto } from '../dto/billing.dto';
import { ApiErrorDto } from '../dto/error.dto';

const VIEW = [PlatformRole.Finance, PlatformRole.Support];

@ApiTags('Paiements')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly declare_: SubmitDeclarationUseCase, private readonly cancel: CancelDeclarationUseCase, private readonly list: ListPaymentsUseCase,
    private readonly verify: VerifyPaymentUseCase, private readonly reject: RejectPaymentUseCase, private readonly manual: RecordManualPaymentUseCase, private readonly free: ActivateFreePlanUseCase,
  ) {}

  @Post('declarations')
  @ApiOperation({ summary: 'Déclarer un paiement (propriétaire)', description: 'Numéro utilisé pour le dépôt + montant exactement égal au devis. Le propriétaire reste « en attente » jusqu\u2019à la vérification par Open Numeric. Un seul paiement en attente à la fois.' })
  @ApiCreatedResponse({ type: PaymentDto })
  declare(@Body() dto: DeclarePaymentDto, @CurrentPrincipal() p: Principal): Promise<PaymentDto> {
    return this.declare_.execute({ ownerId: p.userId, planId: dto.planId, months: dto.months, method: dto.method, payerNumber: dto.payerNumber, amount: dto.amount, reference: dto.reference, paidAt: dto.paidAt ? new Date(dto.paidAt) : null });
  }

  @Delete('declarations/:id') @HttpCode(204)
  @ApiOperation({ summary: 'Retirer sa déclaration en attente (erreur de saisie)' })
  async cancelDeclaration(@Param('id', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.cancel.execute({ paymentId: id, ownerId: p.userId }); }

  @Post('free-plan')
  @ApiOperation({ summary: 'Activer la formule gratuite (propriétaire)', description: 'Sans paiement ; possible une seule fois, tant qu\u2019aucun abonnement n\u2019existe.' })
  @ApiCreatedResponse({ type: SubscriptionDto })
  activateFree(@Body() dto: ActivateFreeDto, @CurrentPrincipal() p: Principal): Promise<SubscriptionDto> { return this.free.execute({ ownerId: p.userId, planId: dto.planId }); }

  @Get('mine')
  @ApiOperation({ summary: 'Mes paiements' })
  @ApiOkResponse({ type: PaymentPageDto })
  mine(@Query() q: ListPaymentsQueryDto, @CurrentPrincipal() p: Principal): Promise<PaymentPageDto> { return this.list.execute({ ownerId: p.userId, status: q.status }, { page: q.page, pageSize: q.pageSize }); }

  @Get() @PlatformRoles(...VIEW)
  @ApiOperation({ summary: 'Demandes de paiement (console) : filtrer sur SUBMITTED pour celles à vérifier' })
  @ApiOkResponse({ type: PaymentPageDto })
  search(@Query() q: ListPaymentsQueryDto): Promise<PaymentPageDto> { return this.list.execute({ status: q.status, ownerId: q.ownerId }, { page: q.page, pageSize: q.pageSize }); }

  @Post(':id/verify') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Vérifier un paiement et activer l\u2019abonnement', description: 'Open Numeric saisit ce qu\u2019il voit dans Orange Money : montant (doit égaler le prix), identifiant de transaction (unique), date, expéditeur. L\u2019abonnement est activé ou prolongé et le propriétaire est dirigé vers la création de sa ferme.' })
  @ApiOkResponse({ type: VerifyResultDto })
  doVerify(@Param('id', ParseUUIDPipe) id: string, @Body() dto: VerifyPaymentDto, @CurrentPrincipal() p: Principal): Promise<VerifyResultDto> {
    return this.verify.execute({ paymentId: id, receivedAmount: dto.receivedAmount, receivedReference: dto.receivedReference, receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : null, receivedFrom: dto.receivedFrom, note: dto.note, actorId: p.userId });
  }

  @Post(':id/reject') @HttpCode(200) @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Rejeter une déclaration (argent non reçu, montant différent…)', description: 'Motif obligatoire, visible par le propriétaire qui peut redéclarer.' })
  @ApiOkResponse({ type: PaymentDto })
  doReject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectPaymentDto, @CurrentPrincipal() p: Principal): Promise<PaymentDto> { return this.reject.execute({ paymentId: id, reason: dto.reason, actorId: p.userId }); }

  @Post('manual') @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Enregistrer un paiement en espèces (ou autre) et activer', description: 'Pour un propriétaire qui paie à Open Numeric : l\u2019abonnement est activé immédiatement.' })
  @ApiCreatedResponse({ type: VerifyResultDto })
  doManual(@Body() dto: ManualPaymentDto, @CurrentPrincipal() p: Principal): Promise<VerifyResultDto> { return this.manual.execute({ ...dto, actorId: p.userId }); }
}
