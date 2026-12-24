-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "farms";

-- CreateEnum
CREATE TYPE "farms"."MemberRole" AS ENUM ('SUPERVISOR', 'AGENT');

-- CreateEnum
CREATE TYPE "farms"."SalaryPeriod" AS ENUM ('MONTHLY', 'WEEKLY', 'DAILY', 'PER_BATCH');

-- CreateEnum
CREATE TYPE "farms"."BatchStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateTable
CREATE TABLE "farms"."farms" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms"."members" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "role" "farms"."MemberRole" NOT NULL,
    "scopeSpecies" JSONB NOT NULL DEFAULT '[]',
    "scopeBatchIds" JSONB NOT NULL DEFAULT '[]',
    "salaryAmount" INTEGER NOT NULL,
    "salaryPeriod" "farms"."SalaryPeriod" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms"."batches" (
    "id" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "species" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "initialCount" INTEGER NOT NULL,
    "startedOn" DATE NOT NULL,
    "status" "farms"."BatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "closedOn" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms"."outbox_events" (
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
CREATE INDEX "farms_ownerId_idx" ON "farms"."farms"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "members_farmId_userId_key" ON "farms"."members"("farmId", "userId");

-- CreateIndex
CREATE INDEX "members_ownerId_role_idx" ON "farms"."members"("ownerId", "role");

-- CreateIndex
CREATE INDEX "members_userId_idx" ON "farms"."members"("userId");

-- CreateIndex
CREATE INDEX "batches_farmId_status_idx" ON "farms"."batches"("farmId", "status");

-- CreateIndex
CREATE INDEX "batches_ownerId_status_idx" ON "farms"."batches"("ownerId", "status");

-- CreateIndex
CREATE INDEX "outbox_events_publishedAt_createdAt_idx" ON "farms"."outbox_events"("publishedAt", "createdAt");

-- AddForeignKey
ALTER TABLE "farms"."members" ADD CONSTRAINT "members_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"."farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms"."batches" ADD CONSTRAINT "batches_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"."farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
