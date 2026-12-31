-- AlterTable
ALTER TABLE "farms"."farms" ADD COLUMN "suspendedAt" TIMESTAMP(3),
ADD COLUMN "suspendedReason" TEXT;
