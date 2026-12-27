-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "analytics";

-- CreateTable
CREATE TABLE "analytics"."audit_entries" (
    "id" UUID NOT NULL,
    "eventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actorId" UUID,
    "farmId" UUID,
    "refs" JSONB NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."daily_counts" (
    "day" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "daily_counts_pkey" PRIMARY KEY ("day","type")
);

-- CreateTable
CREATE TABLE "analytics"."farm_daily_counts" (
    "farmId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "farm_daily_counts_pkey" PRIMARY KEY ("farmId","day","type")
);

-- CreateIndex
CREATE UNIQUE INDEX "audit_entries_eventId_key" ON "analytics"."audit_entries"("eventId");
CREATE INDEX "audit_entries_occurredAt_idx" ON "analytics"."audit_entries"("occurredAt");
CREATE INDEX "audit_entries_type_occurredAt_idx" ON "analytics"."audit_entries"("type", "occurredAt");
CREATE INDEX "audit_entries_actorId_occurredAt_idx" ON "analytics"."audit_entries"("actorId", "occurredAt");
CREATE INDEX "audit_entries_farmId_occurredAt_idx" ON "analytics"."audit_entries"("farmId", "occurredAt");
