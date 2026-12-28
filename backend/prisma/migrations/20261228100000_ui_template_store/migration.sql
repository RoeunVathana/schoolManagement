ALTER TYPE "BusinessOrderItemType" ADD VALUE 'TEMPLATE';

CREATE TABLE "ui_templates" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "framework" TEXT NOT NULL,
    "previewUrl" TEXT,
    "imageUrl" TEXT,
    "fileKey" TEXT,
    "fileName" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ui_templates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ui_templates_slug_key" ON "ui_templates"("slug");
CREATE INDEX "ui_templates_published_createdAt_idx" ON "ui_templates"("published", "createdAt");

ALTER TABLE "business_cart_items" ADD COLUMN "templateId" TEXT;
CREATE INDEX "business_cart_items_templateId_idx" ON "business_cart_items"("templateId");
ALTER TABLE "business_cart_items" ADD CONSTRAINT "business_cart_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ui_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "business_order_items" ADD COLUMN "templateId" TEXT;
CREATE INDEX "business_order_items_templateId_idx" ON "business_order_items"("templateId");
ALTER TABLE "business_order_items" ADD CONSTRAINT "business_order_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ui_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "template_purchases" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "template_purchases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "template_purchases_userId_templateId_key" ON "template_purchases"("userId", "templateId");
CREATE INDEX "template_purchases_orderId_idx" ON "template_purchases"("orderId");
ALTER TABLE "template_purchases" ADD CONSTRAINT "template_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "template_purchases" ADD CONSTRAINT "template_purchases_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ui_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "template_purchases" ADD CONSTRAINT "template_purchases_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "business_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
