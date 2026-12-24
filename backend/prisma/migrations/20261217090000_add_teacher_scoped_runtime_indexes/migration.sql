CREATE INDEX "courses_teacherId_createdAt_idx" ON "courses"("teacherId", "createdAt");

CREATE INDEX "assignments_teacherId_dueDate_idx" ON "assignments"("teacherId", "dueDate");

CREATE INDEX "exam_results_studentId_createdAt_idx" ON "exam_results"("studentId", "createdAt");

CREATE INDEX "notifications_userId_title_idx" ON "notifications"("userId", "title");
