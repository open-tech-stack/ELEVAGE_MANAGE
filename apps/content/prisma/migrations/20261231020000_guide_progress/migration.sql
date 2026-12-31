-- CreateTable
CREATE TABLE "content"."guide_progress" (
    "userId" UUID NOT NULL,
    "guideId" UUID NOT NULL,
    "score" INTEGER,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guide_progress_pkey" PRIMARY KEY ("userId","guideId")
);
