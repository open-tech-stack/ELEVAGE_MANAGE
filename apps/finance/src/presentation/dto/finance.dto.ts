import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { ExpenseCategory, PayrollStatus, SaleKind } from '@elevage/contracts';

const DAY = /^\d{4}-\d{2}-\d{2}$/; const DAY_MSG = 'date attendue au format AAAA-MM-JJ';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/; const MONTH_MSG = 'mois attendu au format AAAA-MM';
const MAX = 2_000_000_000;
const dayDoc = { format: 'date', example: '2026-12-25' };
const xof = { description: 'Francs CFA (XOF), entier', example: 25000 };

export class FarmQueryDto { @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string }

// --- Dépenses ---
export class RecordExpenseDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ enum: Object.values(ExpenseCategory) }) @IsEnum(ExpenseCategory) category!: ExpenseCategory;
  @ApiProperty({ example: 'Sacs d\u2019aliment démarrage' }) @IsString() @MinLength(2) @MaxLength(120) label!: string;
  @ApiProperty(xof) @IsInt() @Min(1) @Max(MAX) amount!: number;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) spentOn?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Rattacher la dépense à un lot' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional({ ...xof, description: 'Part déjà payée (0 à amount). Tout le montant par défaut.' }) @IsOptional() @IsInt() @Min(0) @Max(MAX) paid?: number;
}
export class UpdateExpenseDto {
  @ApiPropertyOptional({ ...xof, description: 'Part déjà payée' }) @IsOptional() @IsInt() @Min(0) @Max(MAX) paid?: number;
  @ApiPropertyOptional({ enum: Object.values(ExpenseCategory) }) @IsOptional() @IsEnum(ExpenseCategory) category?: ExpenseCategory;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) label?: string;
  @ApiPropertyOptional(xof) @IsOptional() @IsInt() @Min(1) @Max(MAX) amount?: number;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) spentOn?: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID() batchId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) note?: string | null;
}
export class ListExpensesQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(ExpenseCategory) }) @IsOptional() @IsEnum(ExpenseCategory) category?: ExpenseCategory;
  @ApiPropertyOptional({ enum: ['VALIDATED', 'PENDING', 'REJECTED'] }) @IsOptional() @IsIn(['VALIDATED', 'PENDING', 'REJECTED']) status?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}

// --- Ventes ---
export class RecordSaleDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ enum: Object.values(SaleKind) }) @IsEnum(SaleKind) kind!: SaleKind;
  @ApiProperty({ example: 'Poulets de chair' }) @IsString() @MinLength(2) @MaxLength(120) label!: string;
  @ApiProperty({ example: 40, minimum: 1 }) @IsInt() @Min(1) @Max(1_000_000) quantity!: number;
  @ApiProperty({ ...xof, example: 3500, description: 'Prix d\u2019une unité en francs CFA ; le total est calculé' }) @IsInt() @Min(0) @Max(MAX) unitPrice!: number;
  @ApiPropertyOptional({ example: 'Restaurant Le Verger' }) @IsOptional() @IsString() @MaxLength(100) buyerName?: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) soldOn?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class UpdateSaleDto {
  @ApiPropertyOptional({ enum: Object.values(SaleKind) }) @IsOptional() @IsEnum(SaleKind) kind?: SaleKind;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(1_000_000) quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(MAX) unitPrice?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(100) buyerName?: string | null;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) soldOn?: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true }) @IsOptional() @IsUUID() batchId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) note?: string | null;
}
export class ListSalesQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ enum: Object.values(SaleKind) }) @IsOptional() @IsEnum(SaleKind) kind?: SaleKind;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() batchId?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional(dayDoc) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}

// --- Paie ---
export class PayrollProposalQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ example: '2026-12' }) @Matches(MONTH, { message: MONTH_MSG }) month!: string;
}
export class PayrollEntryDto {
  @ApiProperty({ format: 'uuid', description: 'Membre actif de la ferme' }) @IsUUID() userId!: string;
  @ApiProperty(xof) @IsInt() @Min(1) @Max(MAX) amount!: number;
  @ApiPropertyOptional({ maxLength: 300 }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class CreatePayrollDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiProperty({ example: '2026-12' }) @Matches(MONTH, { message: MONTH_MSG }) month!: string;
  @ApiProperty({ type: [PayrollEntryDto], description: 'Une ligne par membre ; toutes sont créées ou aucune' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => PayrollEntryDto) entries!: PayrollEntryDto[];
}
export class PayPayrollDto { @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) paidOn?: string }
export class ListPayrollQueryDto extends PageQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ example: '2026-12' }) @IsOptional() @Matches(MONTH, { message: MONTH_MSG }) month?: string;
  @ApiPropertyOptional({ enum: Object.values(PayrollStatus) }) @IsOptional() @IsEnum(PayrollStatus) status?: PayrollStatus;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() memberUserId?: string;
}

// --- Bilan ---
export class SummaryQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() farmId!: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Début du mois en cours par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) from?: string;
  @ApiPropertyOptional({ ...dayDoc, description: 'Aujourd\u2019hui par défaut' }) @IsOptional() @Matches(DAY, { message: DAY_MSG }) to?: string;
}

// --- Réponses ---
const meta = { type: 'object', properties: { page: { type: 'number' }, pageSize: { type: 'number' }, total: { type: 'number' }, totalPages: { type: 'number' } } } as const;
export class ExpenseDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ nullable: true }) batchId!: string | null;
  @ApiProperty({ enum: Object.values(ExpenseCategory) }) category!: string; @ApiProperty() label!: string; @ApiProperty() amount!: number; @ApiProperty(dayDoc) spentOn!: string;
  @ApiProperty({ nullable: true }) note!: string | null; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty() createdAt!: string;
  @ApiProperty({ enum: ['VALIDATED', 'PENDING', 'REJECTED'] }) status!: string; @ApiProperty({ description: 'Part déjà payée' }) paid!: number; @ApiProperty({ format: 'uuid', nullable: true }) validatedBy!: string | null;
}
export class ReviewExpenseDto { @ApiProperty({ enum: ['approve', 'reject'] }) @IsIn(['approve', 'reject']) decision!: 'approve' | 'reject' }
export class AdjustPayrollDto {
  @ApiPropertyOptional({ ...xof, description: 'Avance déjà versée, déduite du net' }) @IsOptional() @IsInt() @Min(0) @Max(MAX) advance?: number;
  @ApiPropertyOptional({ ...xof, description: 'Prime ajoutée au net' }) @IsOptional() @IsInt() @Min(0) @Max(MAX) bonus?: number;
}
export class ExpensePageDto { @ApiProperty({ type: [ExpenseDto] }) items!: ExpenseDto[]; @ApiProperty(meta) meta!: unknown }
export class SaleDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ nullable: true }) batchId!: string | null;
  @ApiProperty({ enum: Object.values(SaleKind) }) kind!: string; @ApiProperty() label!: string; @ApiProperty() quantity!: number; @ApiProperty() unitPrice!: number;
  @ApiProperty({ description: 'quantité × prix unitaire' }) total!: number; @ApiProperty({ nullable: true }) buyerName!: string | null; @ApiProperty(dayDoc) soldOn!: string;
  @ApiProperty({ nullable: true }) note!: string | null; @ApiProperty({ format: 'uuid' }) recordedBy!: string; @ApiProperty() createdAt!: string;
}
export class SalePageDto { @ApiProperty({ type: [SaleDto] }) items!: SaleDto[]; @ApiProperty(meta) meta!: unknown }
export class WithdrawalWarningDto {
  @ApiProperty({ example: 'WITHDRAWAL_ACTIVE' }) code!: string; @ApiProperty({ nullable: true }) batchId!: string | null; @ApiProperty() productName!: string;
  @ApiProperty(dayDoc) withdrawalEndsOn!: string; @ApiProperty() daysLeft!: number;
}
export class SaleResultDto {
  @ApiProperty({ type: SaleDto }) sale!: SaleDto;
  @ApiProperty({ type: [WithdrawalWarningDto], description: 'Délais d\u2019attente en cours (carnet de santé) : la vente est enregistrée, la décision reste au propriétaire' }) warnings!: WithdrawalWarningDto[];
  @ApiProperty({ description: 'false : le carnet de santé n\u2019a pas répondu, rien n\u2019a pu être vérifié' }) warningsChecked!: boolean;
}
export class PayrollDto {
  @ApiProperty({ format: 'uuid' }) id!: string; @ApiProperty({ format: 'uuid' }) farmId!: string; @ApiProperty({ format: 'uuid' }) memberUserId!: string; @ApiProperty() memberName!: string;
  @ApiProperty({ example: '2026-12' }) month!: string; @ApiProperty({ description: 'Net à payer = salary + bonus − advance' }) amount!: number; @ApiProperty() salary!: number; @ApiProperty() advance!: number; @ApiProperty() bonus!: number; @ApiProperty({ enum: Object.values(PayrollStatus) }) status!: string;
  @ApiProperty({ nullable: true }) paidOn!: string | null; @ApiProperty({ nullable: true }) note!: string | null; @ApiProperty() createdAt!: string;
}
export class PayrollPageDto { @ApiProperty({ type: [PayrollDto] }) items!: PayrollDto[]; @ApiProperty(meta) meta!: unknown }
export class PayrollProposalLineDto {
  @ApiProperty({ format: 'uuid' }) userId!: string; @ApiProperty() name!: string; @ApiProperty({ enum: ['SUPERVISOR', 'AGENT'] }) role!: string;
  @ApiProperty({ enum: ['MONTHLY', 'WEEKLY', 'DAILY', 'PER_BATCH'] }) period!: string; @ApiProperty() rate!: number; @ApiProperty() units!: number;
  @ApiProperty() suggestedAmount!: number; @ApiProperty({ description: 'Une ligne existe déjà pour ce mois' }) alreadyCreated!: boolean;
}
export class PayrollAssumptionsDto { @ApiProperty() weeklyUnits!: number; @ApiProperty() dailyUnits!: number }
export class PayrollProposalDto {
  @ApiProperty() month!: string; @ApiProperty({ type: [PayrollProposalLineDto] }) lines!: PayrollProposalLineDto[]; @ApiProperty({ type: PayrollAssumptionsDto }) assumptions!: PayrollAssumptionsDto;
}
export class CategoryTotalDto { @ApiProperty() category!: string; @ApiProperty() total!: number }
export class BatchFinanceDto { @ApiProperty({ nullable: true }) batchId!: string | null; @ApiProperty() name!: string; @ApiProperty() revenue!: number; @ApiProperty() expenses!: number; @ApiProperty() margin!: number }
export class PeriodDto { @ApiProperty(dayDoc) from!: string; @ApiProperty(dayDoc) to!: string }
export class FinanceSummaryDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto; @ApiProperty() revenue!: number; @ApiProperty() salesCount!: number; @ApiProperty() expenses!: number;
  @ApiProperty({ description: 'Paie payée sur la période (par date de paiement)' }) payrollPaid!: number; @ApiProperty() totalCosts!: number; @ApiProperty({ description: 'Ventes − dépenses − paie payée' }) profit!: number;
  @ApiProperty({ type: [CategoryTotalDto] }) expensesByCategory!: CategoryTotalDto[]; @ApiProperty({ type: [BatchFinanceDto] }) byBatch!: BatchFinanceDto[];
}
