ALTER TABLE "ui_templates" ADD COLUMN "createdById" TEXT;
CREATE INDEX "ui_templates_createdById_idx" ON "ui_templates"("createdById");
ALTER TABLE "ui_templates" ADD CONSTRAINT "ui_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
