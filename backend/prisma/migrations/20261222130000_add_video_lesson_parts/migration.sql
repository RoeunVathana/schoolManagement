CREATE TABLE "video_lesson_parts" (
    "id" TEXT NOT NULL,
    "videoLessonId" TEXT NOT NULL,
    "partNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_lesson_parts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "video_lesson_parts_videoLessonId_partNumber_key"
    ON "video_lesson_parts"("videoLessonId", "partNumber");

CREATE INDEX "video_lesson_parts_videoLessonId_createdAt_idx"
    ON "video_lesson_parts"("videoLessonId", "createdAt");

ALTER TABLE "video_lesson_parts"
    ADD CONSTRAINT "video_lesson_parts_videoLessonId_fkey"
    FOREIGN KEY ("videoLessonId") REFERENCES "video_lessons"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
