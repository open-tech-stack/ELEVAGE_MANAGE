-- Incidents : liste de contrôle, discussion (texte et photo) et état « en traitement » (IN_PROGRESS, valeur de texte)
ALTER TABLE "health"."incidents" ADD COLUMN "checklist" JSONB NOT NULL DEFAULT '[]';

CREATE TABLE "health"."incident_comments" (
    "id" UUID NOT NULL,
    "incidentId" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "text" TEXT,
    "photo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "incident_comments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "incident_comments_incidentId_createdAt_idx" ON "health"."incident_comments"("incidentId", "createdAt");
CREATE INDEX "incident_comments_farmId_createdAt_idx" ON "health"."incident_comments"("farmId", "createdAt");
ALTER TABLE "health"."incident_comments" ADD CONSTRAINT "incident_comments_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "health"."incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
