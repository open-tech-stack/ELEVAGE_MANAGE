-- Validation par le responsable : preuves, refus, demandes de report.
ALTER TABLE "tasks"."tasks"
  ADD COLUMN "proofRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "proof" JSONB,
  ADD COLUMN "reviewComment" TEXT,
  ADD COLUMN "reviewedBy" UUID,
  ADD COLUMN "requestedDueAt" TIMESTAMP(3),
  ADD COLUMN "postponeReason" TEXT;
