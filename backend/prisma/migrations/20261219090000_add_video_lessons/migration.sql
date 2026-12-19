-- Paid language video lessons are kept separate from course materials so an
-- admin can sell one short lesson without creating a full course enrollment.
CREATE TYPE "VideoLessonStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "video_lessons" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "category" TEXT DEFAULT 'language',
    "fileUrl" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "VideoLessonStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_lessons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "video_lesson_purchases" (
    "id" TEXT NOT NULL,
    "videoLessonId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "publicToken" TEXT NOT NULL,
    "qrString" TEXT NOT NULL,
    "md5Hash" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "transactionHash" TEXT,
    "fromAccountId" TEXT,
    "toAccountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_lesson_purchases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "video_lesson_purchases_invoiceNumber_key" ON "video_lesson_purchases"("invoiceNumber");
CREATE UNIQUE INDEX "video_lesson_purchases_publicToken_key" ON "video_lesson_purchases"("publicToken");
CREATE UNIQUE INDEX "video_lesson_purchases_md5Hash_key" ON "video_lesson_purchases"("md5Hash");
CREATE UNIQUE INDEX "video_lesson_purchases_videoLessonId_studentId_key" ON "video_lesson_purchases"("videoLessonId", "studentId");
CREATE INDEX "video_lessons_status_createdAt_idx" ON "video_lessons"("status", "createdAt");
CREATE INDEX "video_lessons_language_status_idx" ON "video_lessons"("language", "status");
CREATE INDEX "video_lesson_purchases_studentId_status_idx" ON "video_lesson_purchases"("studentId", "status");
CREATE INDEX "video_lesson_purchases_videoLessonId_status_idx" ON "video_lesson_purchases"("videoLessonId", "status");
CREATE INDEX "video_lesson_purchases_status_expiresAt_idx" ON "video_lesson_purchases"("status", "expiresAt");
CREATE INDEX "video_lesson_purchases_transactionHash_idx" ON "video_lesson_purchases"("transactionHash");

ALTER TABLE "video_lesson_purchases" ADD CONSTRAINT "video_lesson_purchases_videoLessonId_fkey" FOREIGN KEY ("videoLessonId") REFERENCES "video_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "video_lesson_purchases" ADD CONSTRAINT "video_lesson_purchases_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
