-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "production";

-- CreateTable
CREATE TABLE "production"."batch_events" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "count" INTEGER,
    "kg" DOUBLE PRECISION,
    "avgWeightG" DOUBLE PRECISION,
    "sampleSize" INTEGER,
    "temp" DOUBLE PRECISION,
    "ph" DOUBLE PRECISION,
    "o2" DOUBLE PRECISION,
    "stockItemId" UUID,
    "note" TEXT,
    "occurredOn" DATE NOT NULL,
    "occurredAt" TEXT NOT NULL,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production"."stock_items" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "species" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dailyUse" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitCost" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production"."stock_moves" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "delta" DOUBLE PRECISION NOT NULL,
    "label" TEXT NOT NULL,
    "occurredOn" DATE NOT NULL,
    "batchEventId" UUID,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_moves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production"."protocol_applications" (
    "batchId" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "templateCode" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "tasksCreated" INTEGER NOT NULL,
    "appliedBy" UUID NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "protocol_applications_pkey" PRIMARY KEY ("batchId")
);

-- CreateTable
CREATE TABLE "production"."outbox_events" (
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
CREATE INDEX "batch_events_farmId_occurredOn_idx" ON "production"."batch_events"("farmId", "occurredOn");
CREATE INDEX "batch_events_batchId_type_occurredOn_idx" ON "production"."batch_events"("batchId", "type", "occurredOn");
CREATE UNIQUE INDEX "stock_items_farmId_name_key" ON "production"."stock_items"("farmId", "name");
CREATE INDEX "stock_items_farmId_idx" ON "production"."stock_items"("farmId");
CREATE INDEX "stock_moves_itemId_occurredOn_idx" ON "production"."stock_moves"("itemId", "occurredOn");
CREATE INDEX "stock_moves_farmId_occurredOn_idx" ON "production"."stock_moves"("farmId", "occurredOn");
CREATE INDEX "stock_moves_batchEventId_idx" ON "production"."stock_moves"("batchEventId");
CREATE INDEX "protocol_applications_farmId_idx" ON "production"."protocol_applications"("farmId");
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "production"."outbox_events"("publishedAt", "createdAt");
