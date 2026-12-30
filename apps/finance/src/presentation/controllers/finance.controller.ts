import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { parseDay } from '../../domain/day';
import { DeleteExpenseUseCase, ListExpensesUseCase, RecordExpenseUseCase, ReviewExpenseUseCase, UpdateExpenseUseCase } from '../../application/use-cases/expense.use-cases';
import { AdjustPayrollUseCase, CreatePayrollUseCase, DeletePayrollUseCase, ListPayrollUseCase, PayPayrollUseCase, ProposePayrollUseCase } from '../../application/use-cases/payroll.use-cases';
import { DeleteSaleUseCase, ListSalesUseCase, RecordSaleUseCase, UpdateSaleUseCase } from '../../application/use-cases/sale.use-cases';
import { GetFinanceSummaryUseCase, GetSoldAnimalsUseCase } from '../../application/use-cases/summary.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import {
  FarmQueryDto, AdjustPayrollDto, ReviewExpenseDto, CreatePayrollDto, ExpenseDto, ExpensePageDto, FinanceSummaryDto, ListExpensesQueryDto, ListPayrollQueryDto, ListSalesQueryDto, PayPayrollDto, PayrollDto, PayrollPageDto, PayrollProposalDto,
  PayrollProposalQueryDto, RecordExpenseDto, RecordSaleDto, SaleDto, SalePageDto, SaleResultDto, SummaryQueryDto, UpdateExpenseDto, UpdateSaleDto,
} from '../dto/finance.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
const day = (v: string | undefined, label: string): Date | undefined => (v ? parseDay(v, label) : undefined);

@ApiTags('Finances (propriétaire)')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly recordExpense: RecordExpenseUseCase, private readonly updateExpense: UpdateExpenseUseCase, private readonly deleteExpense: DeleteExpenseUseCase, private readonly listExpenses: ListExpensesUseCase,
    private readonly recordSale: RecordSaleUseCase, private readonly updateSale: UpdateSaleUseCase, private readonly deleteSale: DeleteSaleUseCase, private readonly listSales: ListSalesUseCase,
    private readonly propose: ProposePayrollUseCase, private readonly createPayroll: CreatePayrollUseCase, private readonly pay: PayPayrollUseCase, private readonly deletePayroll: DeletePayrollUseCase,
    private readonly listPayroll: ListPayrollUseCase, private readonly summary: GetFinanceSummaryUseCase, private readonly soldAnimals: GetSoldAnimalsUseCase, private readonly review: ReviewExpenseUseCase, private readonly adjust: AdjustPayrollUseCase,
  ) {}

  private c(p: Principal, req: Request) { return { userId: p.userId, bearer: bearerOf(req) }; }

  @Get('sold-animals')
  @ApiOperation({ summary: 'Animaux vendus par lot', description: 'Quantités seulement, sans montant ; lisible par tout membre de la ferme. Sert à calculer l\u2019effectif vivant.' })
  doSoldAnimals(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<{ batches: Array<{ batchId: string; sold: number }> }> {
    return this.soldAnimals.execute({ ...this.c(p, req), farmId: q.farmId });
  }

  @Get('summary')
  @ApiOperation({ summary: 'Bilan de la ferme sur une période', description: 'Ventes, dépenses, paie payée, résultat et marge par lot. Mois en cours par défaut. Réservé au propriétaire.' })
  @ApiOkResponse({ type: FinanceSummaryDto })
  doSummary(@Query() q: SummaryQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<FinanceSummaryDto> {
    return this.summary.execute({ ...this.c(p, req), farmId: q.farmId, from: day(q.from, 'from'), to: day(q.to, 'to') });
  }

  // --- Dépenses ---
  @Post('expenses')
  @ApiOperation({ summary: 'Enregistrer une dépense', description: 'Le propriétaire l\u2019enregistre (validée). Un superviseur la propose : elle reste en attente (`PENDING`) jusqu\u2019à validation du propriétaire. Fonction `finance` de la formule requise. Écriture refusée si l\u2019abonnement n\u2019est pas actif.' })
  @ApiCreatedResponse({ type: ExpenseDto })
  doRecordExpense(@Body() dto: RecordExpenseDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ExpenseDto> { return this.recordExpense.execute({ ...this.c(p, req), ...dto, spentOn: day(dto.spentOn, 'spentOn') }); }

  @Get('expenses')
  @ApiOperation({ summary: 'Dépenses de la ferme', description: 'Un superviseur ne voit que ses propres propositions. Filtre `status` possible. Du plus récent au plus ancien ; filtres catégorie, lot et période.' })
  @ApiOkResponse({ type: ExpensePageDto })
  doListExpenses(@Query() q: ListExpensesQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ExpensePageDto> {
    return this.listExpenses.execute({ ...this.c(p, req), farmId: q.farmId, category: q.category, status: q.status, batchId: q.batchId, from: day(q.from, 'from'), to: day(q.to, 'to'), page: { page: q.page, pageSize: q.pageSize } });
  }

  @Post('expenses/:expenseId/review') @HttpCode(200)
  @ApiOperation({ summary: 'Valider ou rejeter une dépense proposée', description: 'Propriétaire seulement. Seules les dépenses validées comptent dans le bilan.' })
  @ApiOkResponse({ type: ExpenseDto })
  doReview(@Param('expenseId', ParseUUIDPipe) expenseId: string, @Body() dto: ReviewExpenseDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ExpenseDto> { return this.review.execute({ ...this.c(p, req), expenseId, decision: dto.decision }); }

  @Patch('expenses/:expenseId')
  @ApiOperation({ summary: 'Corriger une dépense' })
  @ApiOkResponse({ type: ExpenseDto })
  doUpdateExpense(@Param('expenseId', ParseUUIDPipe) expenseId: string, @Body() dto: UpdateExpenseDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ExpenseDto> {
    return this.updateExpense.execute({ ...this.c(p, req), expenseId, ...dto, spentOn: day(dto.spentOn, 'spentOn') });
  }

  @Delete('expenses/:expenseId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une dépense' })
  async doDeleteExpense(@Param('expenseId', ParseUUIDPipe) expenseId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteExpense.execute({ ...this.c(p, req), expenseId }); }

  // --- Ventes ---
  @Post('sales')
  @ApiOperation({ summary: 'Enregistrer une vente', description: 'Le total est calculé. Pour des animaux, si un délai d\u2019attente du carnet de santé court encore, la vente est enregistrée et `warnings` l\u2019indique : la décision reste au propriétaire.' })
  @ApiCreatedResponse({ type: SaleResultDto })
  doRecordSale(@Body() dto: RecordSaleDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<SaleResultDto> { return this.recordSale.execute({ ...this.c(p, req), ...dto, soldOn: day(dto.soldOn, 'soldOn') }); }

  @Get('sales')
  @ApiOperation({ summary: 'Ventes de la ferme', description: 'De la plus récente à la plus ancienne ; filtres type, lot et période.' })
  @ApiOkResponse({ type: SalePageDto })
  doListSales(@Query() q: ListSalesQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<SalePageDto> {
    return this.listSales.execute({ ...this.c(p, req), farmId: q.farmId, kind: q.kind, batchId: q.batchId, from: day(q.from, 'from'), to: day(q.to, 'to'), page: { page: q.page, pageSize: q.pageSize } });
  }

  @Patch('sales/:saleId')
  @ApiOperation({ summary: 'Corriger une vente', description: 'Le total est recalculé.' })
  @ApiOkResponse({ type: SaleDto })
  doUpdateSale(@Param('saleId', ParseUUIDPipe) saleId: string, @Body() dto: UpdateSaleDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<SaleDto> {
    return this.updateSale.execute({ ...this.c(p, req), saleId, ...dto, soldOn: day(dto.soldOn, 'soldOn') });
  }

  @Delete('sales/:saleId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une vente' })
  async doDeleteSale(@Param('saleId', ParseUUIDPipe) saleId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteSale.execute({ ...this.c(p, req), saleId }); }

  // --- Paie ---
  @Get('payroll/proposal')
  @ApiOperation({ summary: 'Proposition de paie du mois', description: 'Calculée depuis les rémunérations de l\u2019équipe. Hors paie mensuelle, elle suppose 4 semaines ou 26 jours : le propriétaire corrige le montant réel. Fonction `payroll` requise.' })
  @ApiOkResponse({ type: PayrollProposalDto })
  doProposal(@Query() q: PayrollProposalQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<PayrollProposalDto> { return this.propose.execute({ ...this.c(p, req), farmId: q.farmId, month: q.month }); }

  @Post('payroll')
  @ApiOperation({ summary: 'Créer les lignes de paie d\u2019un mois', description: 'Une ligne par membre actif, montant réel fixé par le propriétaire. Toutes créées ou aucune ; une seule ligne par membre et par mois.' })
  @ApiCreatedResponse({ type: [PayrollDto] })
  doCreatePayroll(@Body() dto: CreatePayrollDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<PayrollDto[]> { return this.createPayroll.execute({ ...this.c(p, req), ...dto }); }

  @Get('payroll')
  @ApiOperation({ summary: 'Lignes de paie', description: 'Filtres mois, statut et membre.' })
  @ApiOkResponse({ type: PayrollPageDto })
  doListPayroll(@Query() q: ListPayrollQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<PayrollPageDto> {
    return this.listPayroll.execute({ ...this.c(p, req), farmId: q.farmId, month: q.month, status: q.status, memberUserId: q.memberUserId, page: { page: q.page, pageSize: q.pageSize } });
  }

  @Patch('payroll/:payrollId')
  @ApiOperation({ summary: 'Saisir l\u2019avance et la prime', description: 'Le net à payer est recalculé (salaire + prime − avance). Seulement tant que la paie n\u2019est pas payée.' })
  @ApiOkResponse({ type: PayrollDto })
  doAdjust(@Param('payrollId', ParseUUIDPipe) payrollId: string, @Body() dto: AdjustPayrollDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<PayrollDto> { return this.adjust.execute({ ...this.c(p, req), payrollId, ...dto }); }

  @Post('payroll/:payrollId/pay') @HttpCode(200)
  @ApiOperation({ summary: 'Marquer une paie comme payée', description: 'La plateforme ne verse rien : le propriétaire confirme qu\u2019il a payé. Seule la paie payée entre dans le bilan.' })
  @ApiOkResponse({ type: PayrollDto })
  doPay(@Param('payrollId', ParseUUIDPipe) payrollId: string, @Body() dto: PayPayrollDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<PayrollDto> {
    return this.pay.execute({ ...this.c(p, req), payrollId, paidOn: day(dto.paidOn, 'paidOn') });
  }

  @Delete('payroll/:payrollId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une ligne de paie à payer', description: 'Une paie déjà payée ne se supprime pas.' })
  async doDeletePayroll(@Param('payrollId', ParseUUIDPipe) payrollId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deletePayroll.execute({ ...this.c(p, req), payrollId }); }
}
