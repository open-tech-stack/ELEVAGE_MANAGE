import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole } from '@elevage/contracts';
import { PlatformRoles, Public } from '@elevage/security';
import { GetQuoteUseCase, ListPaymentMethodsUseCase, ListPlansUseCase, UpdatePaymentMethodUseCase, UpsertPlanUseCase } from '../../application/use-cases/catalog.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { PaymentMethodDto, PlanDto, QuoteDto, QuoteQueryDto, UpdatePaymentMethodDto, UpsertPlanDto } from '../dto/billing.dto';

@ApiTags('Formules')
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller()
export class PlansController {
  constructor(
    private readonly listPlans: ListPlansUseCase, private readonly upsert: UpsertPlanUseCase, private readonly quote: GetQuoteUseCase,
    private readonly methods: ListPaymentMethodsUseCase, private readonly updateMethod: UpdatePaymentMethodUseCase,
  ) {}

  @Get('plans') @Public()
  @ApiOperation({ summary: 'Formules proposées', description: 'Public : affichées avant même la création du compte.' })
  @ApiOkResponse({ type: [PlanDto] })
  plans(): Promise<PlanDto[]> { return this.listPlans.execute({ onlyActive: true }); }

  @Get('plans/all') @ApiBearerAuth() @PlatformRoles(PlatformRole.Finance, PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Toutes les formules, y compris désactivées (console)' })
  @ApiOkResponse({ type: [PlanDto] })
  allPlans(): Promise<PlanDto[]> { return this.listPlans.execute({ onlyActive: false }); }

  @Put('plans/:id') @ApiBearerAuth() @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Créer ou modifier une formule', description: 'Le nouveau prix s\u2019applique aux prochaines demandes ; les demandes déjà déclarées gardent leur montant.' })
  @ApiOkResponse({ type: PlanDto })
  save(@Param('id') id: string, @Body() dto: UpsertPlanDto): Promise<PlanDto> { return this.upsert.execute({ id, ...dto }); }

  @Get('payments/methods') @ApiBearerAuth()
  @ApiOperation({ summary: 'Moyens de paiement', description: 'Le propriétaire voit ceux qu\u2019il peut utiliser seul (Orange Money).' })
  @ApiOkResponse({ type: [PaymentMethodDto] })
  paymentMethods(): Promise<PaymentMethodDto[]> { return this.methods.execute({ selfServiceOnly: true }); }

  @Get('payments/methods/all') @ApiBearerAuth() @PlatformRoles(PlatformRole.Finance, PlatformRole.Support)
  @ApiOperation({ summary: 'Tous les moyens de paiement (console)' })
  @ApiOkResponse({ type: [PaymentMethodDto] })
  allMethods(): Promise<PaymentMethodDto[]> { return this.methods.execute({ selfServiceOnly: false }); }

  @Put('payments/methods/:code') @ApiBearerAuth() @PlatformRoles(PlatformRole.Finance)
  @ApiOperation({ summary: 'Modifier un moyen de paiement (numéro marchand, code USSD, consignes, activation)' })
  @ApiOkResponse({ type: PaymentMethodDto })
  updatePaymentMethod(@Param('code') code: string, @Body() dto: UpdatePaymentMethodDto): Promise<PaymentMethodDto> { return this.updateMethod.execute({ code, ...dto }); }

  @Get('payments/quote') @ApiBearerAuth()
  @ApiOperation({ summary: 'Devis : montant exact et code USSD à composer', description: 'Exemple : *144*10*65033742*5000#. Le propriétaire paie, puis déclare le même montant.' })
  @ApiOkResponse({ type: QuoteDto })
  quoteFor(@Query() q: QuoteQueryDto): Promise<QuoteDto> { return this.quote.execute({ planId: q.planId, months: q.months, method: q.method }); }
}
