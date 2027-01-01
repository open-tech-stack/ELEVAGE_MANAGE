-- CreateTable
CREATE TABLE "ai"."ai_exchanges" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "farmId" UUID,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "filtered" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT NOT NULL,
    "rating" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_exchanges_userId_farmId_createdAt_idx" ON "ai"."ai_exchanges"("userId", "farmId", "createdAt");
