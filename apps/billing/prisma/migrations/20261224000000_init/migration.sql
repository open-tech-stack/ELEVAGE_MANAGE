-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "billing";

-- CreateEnum
CREATE TYPE "billing"."SubscriptionStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'TERMINATED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "billing"."PaymentStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "billing"."PaymentIntent" AS ENUM ('NEW', 'RENEW', 'CHANGE');

-- CreateTable
CREATE TABLE "billing"."plans" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "priceMonthly" INTEGER NOT NULL,
    "limits" JSONB NOT NULL,
    "features" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing"."payment_methods" (
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "selfService" BOOLEAN NOT NULL DEFAULT true,
    "merchantNumber" TEXT,
    "ussdTemplate" TEXT,
    "instructions" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "billing"."subscriptions" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "planId" TEXT NOT NULL,
    "status" "billing"."SubscriptionStatus" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "suspendedReason" TEXT,
    "terminatedReason" TEXT,
    "expiringNotifiedAt" TIMESTAMP(3),
    "expiredNotifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing"."subscription_events" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "planId" TEXT,
    "note" TEXT,
    "actorId" UUID,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing"."payments" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "planId" TEXT NOT NULL,
    "months" INTEGER NOT NULL,
    "intent" "billing"."PaymentIntent" NOT NULL,
    "method" TEXT NOT NULL,
    "status" "billing"."PaymentStatus" NOT NULL,
    "expectedAmount" INTEGER NOT NULL,
    "declaredAmount" INTEGER,
    "payerNumber" TEXT,
    "declaredReference" TEXT,
    "declaredPaidAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAmount" INTEGER,
    "receivedReference" TEXT,
    "receivedAt" TIMESTAMP(3),
    "receivedFrom" TEXT,
    "verifiedBy" UUID,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing"."outbox_events" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_ownerId_key" ON "billing"."subscriptions"("ownerId");

-- CreateIndex
CREATE INDEX "subscriptions_status_endsAt_idx" ON "billing"."subscriptions"("status", "endsAt");

-- CreateIndex
CREATE INDEX "subscription_events_subscriptionId_at_idx" ON "billing"."subscription_events"("subscriptionId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receivedReference_key" ON "billing"."payments"("receivedReference");

-- CreateIndex
CREATE INDEX "payments_ownerId_submittedAt_idx" ON "billing"."payments"("ownerId", "submittedAt");

-- CreateIndex
CREATE INDEX "payments_status_submittedAt_idx" ON "billing"."payments"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "billing"."outbox_events"("publishedAt", "createdAt");

-- AddForeignKey
ALTER TABLE "billing"."subscription_events" ADD CONSTRAINT "subscription_events_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "billing"."subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
