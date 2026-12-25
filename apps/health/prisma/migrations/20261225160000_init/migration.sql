-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "health";

-- CreateTable
CREATE TABLE "health"."incidents" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "affectedCount" INTEGER,
    "observedOn" DATE NOT NULL,
    "reportedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedOn" DATE,
    "resolvedBy" UUID,
    "resolutionNote" TEXT,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health"."mortalities" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "count" INTEGER NOT NULL,
    "cause" TEXT NOT NULL,
    "occurredOn" DATE NOT NULL,
    "note" TEXT,
    "incidentId" UUID,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mortalities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health"."care" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID,
    "incidentId" UUID,
    "kind" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "administeredOn" DATE NOT NULL,
    "withdrawalDays" INTEGER,
    "withdrawalEndsOn" DATE,
    "nextDueOn" DATE,
    "followUpOpen" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "care_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health"."outbox_events" (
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
CREATE INDEX "incidents_farmId_status_observedOn_idx" ON "health"."incidents"("farmId", "status", "observedOn");
CREATE INDEX "incidents_batchId_idx" ON "health"."incidents"("batchId");
CREATE INDEX "mortalities_farmId_occurredOn_idx" ON "health"."mortalities"("farmId", "occurredOn");
CREATE INDEX "mortalities_batchId_idx" ON "health"."mortalities"("batchId");
CREATE INDEX "care_farmId_administeredOn_idx" ON "health"."care"("farmId", "administeredOn");
CREATE INDEX "care_farmId_withdrawalEndsOn_idx" ON "health"."care"("farmId", "withdrawalEndsOn");
CREATE INDEX "care_farmId_followUpOpen_nextDueOn_idx" ON "health"."care"("farmId", "followUpOpen", "nextDueOn");
CREATE INDEX "care_batchId_idx" ON "health"."care"("batchId");
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "health"."outbox_events"("publishedAt", "createdAt");
