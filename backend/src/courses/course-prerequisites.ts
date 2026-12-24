import { ConflictException } from '@nestjs/common';

/** Shared enrollment rule used by every course purchase and assignment flow. */
export async function assertCoursePrerequisitesCompleted(db: any, courseId: string, studentId?: string) {
  const prerequisites = await db.coursePrerequisite.findMany({
    where: { courseId },
    include: { prerequisiteCourse: { select: { id: true, courseName: true } } },
  });
  if (!prerequisites.length) return;

  const completed = studentId ? await db.enrollment.findMany({
    where: { studentId, status: 'COMPLETED', courseId: { in: prerequisites.map((item: any) => item.prerequisiteCourseId) } },
    select: { courseId: true },
  }) : [];
  const completedIds = new Set(completed.map((item: any) => item.courseId));
  const missing = prerequisites
    .filter((item: any) => !completedIds.has(item.prerequisiteCourseId))
    .map((item: any) => item.prerequisiteCourse.courseName);

  if (missing.length) {
    throw new ConflictException(`Complete these prerequisite courses first: ${missing.join(', ')}.`);
  }
}
