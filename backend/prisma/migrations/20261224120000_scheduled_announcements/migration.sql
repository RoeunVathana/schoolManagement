ALTER TABLE "announcements" ADD COLUMN "publishAt" TIMESTAMP(3);
CREATE INDEX "announcements_publishAt_idx" ON "announcements"("publishAt");
