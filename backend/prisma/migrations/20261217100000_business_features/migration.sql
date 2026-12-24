CREATE TYPE "SubscriptionInterval" AS ENUM ('MONTHLY', 'YEARLY');
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FIXED');
CREATE TYPE "BusinessOrderItemType" AS ENUM ('COURSE', 'SUBSCRIPTION');
CREATE TYPE "BusinessRecordStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'REJECTED', 'COMPLETED');
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'NOTIFIED', 'ENROLLED', 'CANCELLED');

ALTER TABLE "courses" ADD COLUMN "maxStudents" INTEGER;

CREATE TABLE "subscription_plans" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "tier" TEXT NOT NULL DEFAULT 'STUDENT',
  "interval" "SubscriptionInterval" NOT NULL,
  "durationDays" INTEGER NOT NULL,
  "price" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "courseDiscount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "subscription_plans_slug_key" ON "subscription_plans"("slug");
CREATE INDEX "subscription_plans_active_interval_idx" ON "subscription_plans"("active", "interval");

CREATE TABLE "user_subscriptions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "status" "BusinessRecordStatus" NOT NULL DEFAULT 'PAID',
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_subscriptions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "user_subscriptions_userId_status_endsAt_idx" ON "user_subscriptions"("userId", "status", "endsAt");

CREATE TABLE "business_coupons" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "description" TEXT,
  "discountType" "DiscountType" NOT NULL,
  "discountValue" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "maxRedemptions" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "courseId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "business_coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "business_coupons_code_key" ON "business_coupons"("code");
CREATE INDEX "business_coupons_active_startsAt_endsAt_idx" ON "business_coupons"("active", "startsAt", "endsAt");

CREATE TABLE "business_orders" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "publicToken" TEXT NOT NULL,
  "qrString" TEXT NOT NULL,
  "md5Hash" TEXT NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "couponCode" TEXT,
  "referralCode" TEXT,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "transactionHash" TEXT,
  "fromAccountId" TEXT,
  "toAccountId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "business_orders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "business_orders_invoiceNumber_key" ON "business_orders"("invoiceNumber");
CREATE UNIQUE INDEX "business_orders_publicToken_key" ON "business_orders"("publicToken");
CREATE UNIQUE INDEX "business_orders_md5Hash_key" ON "business_orders"("md5Hash");
CREATE UNIQUE INDEX "business_orders_transactionHash_key" ON "business_orders"("transactionHash");
CREATE INDEX "business_orders_userId_createdAt_idx" ON "business_orders"("userId", "createdAt");
CREATE INDEX "business_orders_status_expiresAt_idx" ON "business_orders"("status", "expiresAt");

CREATE TABLE "business_order_items" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "type" "BusinessOrderItemType" NOT NULL,
  "courseId" TEXT,
  "planId" TEXT,
  "title" TEXT NOT NULL,
  "unitAmount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "teacherId" TEXT,
  "commissionRate" DECIMAL(5,2) NOT NULL DEFAULT 10,
  "commissionAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT "business_order_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "business_order_items_orderId_idx" ON "business_order_items"("orderId");
CREATE INDEX "business_order_items_teacherId_idx" ON "business_order_items"("teacherId");

CREATE TABLE "business_cart_items" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "courseId" TEXT,
  "planId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_cart_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "business_cart_items_userId_createdAt_idx" ON "business_cart_items"("userId", "createdAt");
CREATE INDEX "business_cart_items_courseId_idx" ON "business_cart_items"("courseId");
CREATE INDEX "business_cart_items_planId_idx" ON "business_cart_items"("planId");

CREATE TABLE "course_waitlist" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "course_waitlist_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "course_waitlist_courseId_userId_key" ON "course_waitlist"("courseId", "userId");
CREATE INDEX "course_waitlist_courseId_status_createdAt_idx" ON "course_waitlist"("courseId", "status", "createdAt");

CREATE TABLE "business_expenses" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "vendor" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "incurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "business_expenses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "business_expenses_incurredAt_category_idx" ON "business_expenses"("incurredAt", "category");

CREATE TABLE "teacher_commissions" (
  "id" TEXT NOT NULL,
  "teacherId" TEXT NOT NULL,
  "orderItemId" TEXT,
  "coursePaymentId" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "rate" DECIMAL(5,2) NOT NULL DEFAULT 10,
  "status" "BusinessRecordStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "teacher_commissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "teacher_commissions_orderItemId_key" ON "teacher_commissions"("orderItemId");
CREATE UNIQUE INDEX "teacher_commissions_coursePaymentId_key" ON "teacher_commissions"("coursePaymentId");
CREATE INDEX "teacher_commissions_teacherId_status_createdAt_idx" ON "teacher_commissions"("teacherId", "status", "createdAt");

CREATE TABLE "referral_codes" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "referral_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "referral_codes_userId_key" ON "referral_codes"("userId");
CREATE UNIQUE INDEX "referral_codes_code_key" ON "referral_codes"("code");

CREATE TABLE "referral_rewards" (
  "id" TEXT NOT NULL,
  "referrerId" TEXT NOT NULL,
  "referredUserId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" "BusinessRecordStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "referral_rewards_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "referral_rewards_orderId_key" ON "referral_rewards"("orderId");
CREATE INDEX "referral_rewards_referrerId_status_createdAt_idx" ON "referral_rewards"("referrerId", "status", "createdAt");

CREATE TABLE "coupon_redemptions" (
  "id" TEXT NOT NULL,
  "couponId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "coupon_redemptions_orderId_key" ON "coupon_redemptions"("orderId");
CREATE UNIQUE INDEX "coupon_redemptions_couponId_userId_key" ON "coupon_redemptions"("couponId", "userId");
CREATE INDEX "coupon_redemptions_couponId_createdAt_idx" ON "coupon_redemptions"("couponId", "createdAt");

CREATE TABLE "business_refund_requests" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" "BusinessRecordStatus" NOT NULL DEFAULT 'PENDING',
  "adminNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "business_refund_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "business_refund_requests_status_createdAt_idx" ON "business_refund_requests"("status", "createdAt");
CREATE INDEX "business_refund_requests_userId_createdAt_idx" ON "business_refund_requests"("userId", "createdAt");

ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "business_orders" ADD CONSTRAINT "business_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "business_order_items" ADD CONSTRAINT "business_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "business_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_order_items" ADD CONSTRAINT "business_order_items_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "business_order_items" ADD CONSTRAINT "business_order_items_planId_fkey" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "business_order_items" ADD CONSTRAINT "business_order_items_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "business_cart_items" ADD CONSTRAINT "business_cart_items_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_cart_items" ADD CONSTRAINT "business_cart_items_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_cart_items" ADD CONSTRAINT "business_cart_items_planId_fkey" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_waitlist" ADD CONSTRAINT "course_waitlist_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_waitlist" ADD CONSTRAINT "course_waitlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teacher_commissions" ADD CONSTRAINT "teacher_commissions_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "teacher_commissions" ADD CONSTRAINT "teacher_commissions_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "business_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "teacher_commissions" ADD CONSTRAINT "teacher_commissions_coursePaymentId_fkey" FOREIGN KEY ("coursePaymentId") REFERENCES "course_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_referredUserId_fkey" FOREIGN KEY ("referredUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "referral_rewards" ADD CONSTRAINT "referral_rewards_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "business_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "business_coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "business_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_refund_requests" ADD CONSTRAINT "business_refund_requests_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "business_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "business_refund_requests" ADD CONSTRAINT "business_refund_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
