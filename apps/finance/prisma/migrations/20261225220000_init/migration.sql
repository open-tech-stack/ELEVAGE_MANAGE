-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "finance";

-- CreateTable
CREATE TABLE "finance"."expenses" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "spentOn" DATE NOT NULL,
    "note" TEXT,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance"."sales" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "buyerName" TEXT,
    "soldOn" DATE NOT NULL,
    "note" TEXT,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance"."payroll" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "memberUserId" UUID NOT NULL,
    "memberName" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paidOn" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance"."outbox_events" (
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
CREATE INDEX "expenses_farmId_spentOn_idx" ON "finance"."expenses"("farmId", "spentOn");
CREATE INDEX "expenses_batchId_idx" ON "finance"."expenses"("batchId");
CREATE INDEX "sales_farmId_soldOn_idx" ON "finance"."sales"("farmId", "soldOn");
CREATE INDEX "sales_batchId_idx" ON "finance"."sales"("batchId");
CREATE UNIQUE INDEX "payroll_farmId_memberUserId_month_key" ON "finance"."payroll"("farmId", "memberUserId", "month");
CREATE INDEX "payroll_farmId_month_idx" ON "finance"."payroll"("farmId", "month");
CREATE INDEX "payroll_farmId_status_paidOn_idx" ON "finance"."payroll"("farmId", "status", "paidOn");
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "finance"."outbox_events"("publishedAt", "createdAt");
