-- CreateTable
CREATE TABLE "production"."template_validations" (
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "validatedBy" TEXT NOT NULL,
    "validatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" UUID NOT NULL,

    CONSTRAINT "template_validations_pkey" PRIMARY KEY ("code")
);
