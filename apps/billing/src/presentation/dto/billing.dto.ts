import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '@elevage/common';
import { FeatureKey } from '@elevage/contracts';

export class PlanLimitsDto {
  @ApiProperty({ example: 1 }) @IsInt() @Min(0) farms!: number;
  @ApiProperty({ example: 1 }) @IsInt() @Min(0) supervisors!: number;
  @ApiProperty({ example: 3 }) @IsInt() @Min(0) agents!: number;
  @ApiProperty({ example: 3 }) @IsInt() @Min(0) batches!: number;
  @ApiProperty({ example: 60, description: 'Questions à l\u2019assistant IA par mois' }) @IsInt() @Min(0) aiQuota!: number;
}

export class PlanDto {
  @ApiProperty({ example: 'standard' }) id!: string;
  @ApiProperty({ example: 'Standard' }) name!: string;
  @ApiProperty({ example: 5000, description: 'Prix d\u2019un mois, en F CFA' }) priceMonthly!: number;
  @ApiProperty({ type: PlanLimitsDto }) limits!: PlanLimitsDto;
  @ApiProperty({ enum: Object.values(FeatureKey), isArray: true }) features!: string[];
  @ApiProperty() active!: boolean;
  @ApiProperty() sortOrder!: number;
}

export class UpsertPlanDto {
  @ApiProperty({ example: 'Standard' }) @IsString() @MinLength(2) @MaxLength(60) name!: string;
  @ApiProperty({ example: 5000 }) @IsInt() @Min(0) priceMonthly!: number;
  @ApiProperty({ type: PlanLimitsDto }) @ValidateNested() @Type(() => PlanLimitsDto) limits!: PlanLimitsDto;
  @ApiProperty({ enum: Object.values(FeatureKey), isArray: true }) @IsArray() @IsEnum(FeatureKey, { each: true }) features!: FeatureKey[];
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() active: boolean = true;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() sortOrder: number = 0;
}

export class PaymentMethodDto {
  @ApiProperty({ example: 'ORANGE_MONEY' }) code!: string;
  @ApiProperty({ example: 'Orange Money' }) label!: string;
  @ApiProperty({ description: 'true : le propriétaire paie seul puis déclare ; false : saisi par Open Numeric' }) selfService!: boolean;
  @ApiProperty({ nullable: true, example: '65033742' }) merchantNumber!: string | null;
  @ApiProperty({ nullable: true }) instructions!: string | null;
  @ApiPropertyOptional() enabled?: boolean;
}

export class UpdatePaymentMethodDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiPropertyOptional({ example: '65033742' }) @IsOptional() @IsString() @MaxLength(30) merchantNumber?: string | null;
  @ApiPropertyOptional({ example: '*144*10*{merchant}*{amount}#' }) @IsOptional() @IsString() @MaxLength(100) ussdTemplate?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) instructions?: string | null;
}

export class QuoteQueryDto {
  @ApiProperty({ example: 'standard' }) @IsString() @IsNotEmpty() planId!: string;
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 12 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) months: number = 1;
  @ApiPropertyOptional({ default: 'ORANGE_MONEY' }) @IsOptional() @IsString() method: string = 'ORANGE_MONEY';
}

export class QuoteDto {
  @ApiProperty({ type: PlanDto }) plan!: PlanDto;
  @ApiProperty() months!: number;
  @ApiProperty({ example: 5000, description: 'Montant exact à payer et à saisir dans la déclaration' }) amount!: number;
  @ApiProperty({ example: 'XOF' }) currency!: string;
  @ApiProperty({ description: 'Moyen de paiement ; « ussd » contient le code prêt à composer, ex. *144*10*65033742*5000#' }) method!: PaymentMethodDto & { ussd: string | null };
}

export class DeclarePaymentDto {
  @ApiProperty({ example: 'standard' }) @IsString() @IsNotEmpty() planId!: string;
  @ApiProperty({ example: 1, minimum: 1, maximum: 12 }) @IsInt() @Min(1) @Max(12) months!: number;
  @ApiPropertyOptional({ default: 'ORANGE_MONEY' }) @IsOptional() @IsString() method: string = 'ORANGE_MONEY';
  @ApiProperty({ example: '70123456', description: 'Numéro utilisé pour le dépôt' }) @IsString() @IsNotEmpty() @MaxLength(20) payerNumber!: string;
  @ApiProperty({ example: 5000, description: 'Montant versé : doit être exactement celui du devis' }) @IsInt() @Min(1) amount!: number;
  @ApiPropertyOptional({ description: 'Référence de la transaction reçue par SMS, si disponible' }) @IsOptional() @IsString() @MaxLength(60) reference?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'Date et heure du dépôt, si connues' }) @IsOptional() @IsISO8601() paidAt?: string;
}

export class VerifyPaymentDto {
  @ApiProperty({ example: 5000, description: 'Montant constaté dans Orange Money' }) @IsInt() @Min(1) receivedAmount!: number;
  @ApiProperty({ example: 'MP261224.1203.A12345', description: 'Identifiant de la transaction relevé dans Orange Money : unique' }) @IsString() @MinLength(3) @MaxLength(60) @Matches(/^\S+$/, { message: 'Pas d\u2019espaces dans la référence' }) receivedReference!: string;
  @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsISO8601() receivedAt?: string;
  @ApiPropertyOptional({ description: 'Numéro de l\u2019expéditeur constaté' }) @IsOptional() @IsString() @MaxLength(20) receivedFrom?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class RejectPaymentDto {
  @ApiProperty({ example: 'Aucun dépôt de ce montant reçu' }) @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}

export class ManualPaymentDto {
  @ApiProperty({ format: 'uuid' }) @IsString() @Matches(/^[0-9a-f-]{36}$/i) ownerId!: string;
  @ApiProperty({ example: 'pro' }) @IsString() @IsNotEmpty() planId!: string;
  @ApiProperty({ example: 3 }) @IsInt() @Min(1) @Max(12) months!: number;
  @ApiPropertyOptional({ enum: ['CASH', 'OTHER'], default: 'CASH' }) @IsOptional() @IsString() method: string = 'CASH';
  @ApiPropertyOptional({ description: 'Montant encaissé ; doit égaler le prix' }) @IsOptional() @IsInt() @Min(1) amount?: number;
  @ApiPropertyOptional({ description: 'Numéro de reçu' }) @IsOptional() @IsString() @MaxLength(60) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class ActivateFreeDto {
  @ApiProperty({ example: 'discovery' }) @IsString() @IsNotEmpty() planId!: string;
}

export class PaymentDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty() planId!: string;
  @ApiProperty() months!: number;
  @ApiProperty({ enum: ['NEW', 'RENEW', 'CHANGE'] }) intent!: string;
  @ApiProperty() method!: string;
  @ApiProperty({ enum: ['SUBMITTED', 'VERIFIED', 'REJECTED', 'CANCELLED'] }) status!: string;
  @ApiProperty() expectedAmount!: number;
  @ApiProperty({ nullable: true }) declaredAmount!: number | null;
  @ApiProperty({ nullable: true }) payerNumber!: string | null;
  @ApiProperty({ nullable: true }) declaredReference!: string | null;
  @ApiProperty({ nullable: true }) declaredPaidAt!: string | null;
  @ApiProperty() submittedAt!: string;
  @ApiProperty({ nullable: true }) receivedAmount!: number | null;
  @ApiProperty({ nullable: true }) receivedReference!: string | null;
  @ApiProperty({ nullable: true }) receivedAt!: string | null;
  @ApiProperty({ nullable: true }) receivedFrom!: string | null;
  @ApiProperty({ nullable: true }) verifiedBy!: string | null;
  @ApiProperty({ nullable: true }) verifiedAt!: string | null;
  @ApiProperty({ nullable: true }) rejectionReason!: string | null;
  @ApiProperty({ nullable: true }) note!: string | null;
}

export class PaymentPageDto {
  @ApiProperty({ type: [PaymentDto] }) items!: PaymentDto[];
  @ApiProperty() meta!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class ListPaymentsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['SUBMITTED', 'VERIFIED', 'REJECTED', 'CANCELLED'] }) @IsOptional() @IsEnum(['SUBMITTED', 'VERIFIED', 'REJECTED', 'CANCELLED']) status?: 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'CANCELLED';
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsString() ownerId?: string;
}

export class HistoryDto {
  @ApiProperty() type!: string;
  @ApiProperty({ nullable: true }) planId!: string | null;
  @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty({ nullable: true }) actorId!: string | null;
  @ApiProperty() at!: string;
}

export class SubscriptionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty({ type: PlanDto, nullable: true }) plan!: PlanDto | null;
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED'] }) status!: string;
  @ApiProperty({ description: 'true : la ferme est en lecture seule (abonnement non actif)' }) locked!: boolean;
  @ApiProperty() startsAt!: string;
  @ApiProperty() endsAt!: string;
  @ApiProperty() daysLeft!: number;
  @ApiProperty({ nullable: true }) suspendedReason!: string | null;
  @ApiProperty({ nullable: true }) terminatedReason!: string | null;
  @ApiPropertyOptional({ type: [HistoryDto] }) history?: HistoryDto[];
}

export class SubscriptionPageDto {
  @ApiProperty({ type: [SubscriptionDto] }) items!: SubscriptionDto[];
  @ApiProperty() meta!: { page: number; pageSize: number; total: number; totalPages: number };
}

export class ListSubscriptionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED'] }) @IsOptional() @IsEnum(['ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() planId?: string;
}

export class MySubscriptionDto {
  @ApiProperty({ enum: ['NONE', 'PENDING', 'ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED'], description: 'NONE : pas encore de formule ; PENDING : paiement déclaré, en attente de vérification' }) state!: string;
  @ApiProperty() locked!: boolean;
  @ApiProperty({ type: SubscriptionDto, nullable: true }) subscription!: SubscriptionDto | null;
  @ApiProperty({ type: PaymentDto, nullable: true }) pendingPayment!: PaymentDto | null;
  @ApiProperty({ type: PaymentDto, nullable: true }) lastRejectedPayment!: PaymentDto | null;
  @ApiProperty({ enum: ['choose-plan', 'wait-verification', 'create-farm', 'renew', 'contact-support'], description: 'Écran vers lequel orienter le propriétaire' }) next!: string;
}

export class VerifyResultDto {
  @ApiProperty({ type: PaymentDto }) payment!: PaymentDto;
  @ApiProperty({ type: SubscriptionDto }) subscription!: SubscriptionDto;
}

export class ExtendDto {
  @ApiProperty({ example: 15, minimum: 1, maximum: 366 }) @IsInt() @Min(1) @Max(366) days!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class ChangePlanDto {
  @ApiProperty({ example: 'pro' }) @IsString() @IsNotEmpty() planId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class ReasonDto {
  @ApiProperty({ example: 'Paiement contesté' }) @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}

export class EntitlementsDto {
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty({ enum: ['NONE', 'PENDING', 'ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED'] }) state!: string;
  @ApiProperty() locked!: boolean;
  @ApiProperty({ nullable: true }) plan!: { id: string; name: string; limits: PlanLimitsDto; features: string[] } | null;
  @ApiProperty({ nullable: true }) endsAt!: string | null;
}
