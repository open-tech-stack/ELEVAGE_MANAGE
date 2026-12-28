-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "media";

-- CreateTable
CREATE TABLE "media"."media_files" (
    "id" UUID NOT NULL,
    "ownerId" UUID,
    "farmId" UUID,
    "uploadedBy" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media"."outbox_events" (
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
CREATE UNIQUE INDEX "media_files_storageKey_key" ON "media"."media_files"("storageKey");

-- CreateIndex
CREATE INDEX "media_files_farmId_createdAt_idx" ON "media"."media_files"("farmId", "createdAt");

-- CreateIndex
CREATE INDEX "media_files_refType_refId_idx" ON "media"."media_files"("refType", "refId");

-- CreateIndex
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "media"."outbox_events"("publishedAt", "createdAt");
