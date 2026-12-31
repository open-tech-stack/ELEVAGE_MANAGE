-- AlterTable
ALTER TABLE "notifications"."announcements" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'INFO',
ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'ALL';
