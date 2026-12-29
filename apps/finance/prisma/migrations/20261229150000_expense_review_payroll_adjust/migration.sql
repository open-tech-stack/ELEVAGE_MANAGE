-- Dépenses : validation par le propriétaire et part payée
ALTER TABLE "finance"."expenses" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'VALIDATED';
ALTER TABLE "finance"."expenses" ADD COLUMN "paid" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "finance"."expenses" ADD COLUMN "validatedBy" UUID;
UPDATE "finance"."expenses" SET "paid" = "amount";
CREATE INDEX "expenses_farmId_status_idx" ON "finance"."expenses"("farmId", "status");

-- Paie : salaire, avance et prime (amount reste le net à payer)
ALTER TABLE "finance"."payroll" ADD COLUMN "salary" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "finance"."payroll" ADD COLUMN "advance" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "finance"."payroll" ADD COLUMN "bonus" INTEGER NOT NULL DEFAULT 0;
UPDATE "finance"."payroll" SET "salary" = "amount";
