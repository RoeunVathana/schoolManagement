import { Controller, ForbiddenException, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

const scorePoints = (score: number, maximum: number) => maximum > 0
  ? Math.round(Math.min(100, Math.max(0, score / maximum * 100))) : 0;

@ApiTags('gamification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.STUDENT, Role.CUSTOMER)
@Controller('gamification')
export class GamificationController {
  constructor(private readonly prisma: PrismaService) {}

  private async studentFor(userId: string) {
    const student = await this.prisma.student.findUnique({ where: { userId }, select: { id: true } });
    if (!student) throw new NotFoundException('Student profile was not found.');
    return student;
  }

  @Get('me')
  async me(@CurrentUser() user: any) {
    const student = await this.studentFor(user.id);
    const [enrollments, grades, certificates] = await Promise.all([
      this.prisma.enrollment.findMany({ where: { studentId: student.id }, select: {
        courseId: true, status: true, course: { select: { courseName: true } },
      }, orderBy: { enrollmentDate: 'desc' } }),
      this.prisma.grade.findMany({ where: { submission: { studentId: student.id } }, select: {
        score: true, submission: { select: { assignment: { select: { maxScore: true } } } },
      } }),
      this.prisma.courseCertificate.findMany({ where: { studentId: student.id }, select: { id: true } }),
    ]);
    const completedCourses = enrollments.filter((entry) => entry.status === 'COMPLETED').length;
    const gradePoints = grades.reduce((total, grade) => total + scorePoints(grade.score, grade.submission.assignment.maxScore), 0);
    const points = gradePoints + completedCourses * 100 + certificates.length * 50;
    const badges = [
      { id: 'first-assignment', earned: grades.length >= 1 },
      { id: 'five-assignments', earned: grades.length >= 5 },
      { id: 'course-finisher', earned: completedCourses >= 1 },
      { id: 'certified', earned: certificates.length >= 1 },
    ];
    return { points, gradedAssignments: grades.length, completedCourses, certificates: certificates.length, badges,
      courses: enrollments.filter((entry) => entry.status === 'ACTIVE' || entry.status === 'COMPLETED')
        .map((entry) => ({ id: entry.courseId, name: entry.course.courseName })) };
  }

  @Get('leaderboard')
  async leaderboard(@CurrentUser() user: any, @Query('courseId') courseId: string) {
    if (!courseId || typeof courseId !== 'string' || courseId.length > 100) throw new NotFoundException('Course was not found.');
    const student = await this.studentFor(user.id);
    const enrollment = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } }, select: { status: true } });
    if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
      throw new ForbiddenException('Enroll in this course to view its leaderboard.');
    }
    // DEV NOTE: Rankings use only course activity. Names are deliberately omitted to
    // avoid publishing classmates' grades or identities through a leaderboard.
    const rows = await this.prisma.$queryRaw<Array<{ studentId: string; points: number; position: number }>>`
      WITH scores AS (
        SELECT e."studentId",
          (COALESCE(SUM(CASE WHEN a."maxScore" > 0 AND g.id IS NOT NULL
            THEN LEAST(100, GREATEST(0, ROUND(g.score / a."maxScore" * 100))) ELSE 0 END), 0)
            + CASE WHEN e.status = 'COMPLETED' THEN 100 ELSE 0 END
            + CASE WHEN cc.id IS NOT NULL THEN 50 ELSE 0 END)::int AS points
        FROM enrollments e
        LEFT JOIN submissions s ON s."studentId" = e."studentId"
        LEFT JOIN assignments a ON a.id = s."assignmentId" AND a."courseId" = e."courseId"
        LEFT JOIN grades g ON g."submissionId" = s.id AND a.id IS NOT NULL
        LEFT JOIN course_certificates cc ON cc."studentId" = e."studentId" AND cc."courseId" = e."courseId"
        WHERE e."courseId" = ${courseId} AND e.status IN ('ACTIVE', 'COMPLETED')
        GROUP BY e."studentId", e.status, cc.id
      ), ranked AS (
        SELECT "studentId", points, ROW_NUMBER() OVER (ORDER BY points DESC, "studentId")::int AS position FROM scores
      )
      SELECT "studentId", points, position FROM ranked
      WHERE position <= 20 OR "studentId" = ${student.id}
      ORDER BY position ASC
    `;
    return rows.map(({ studentId, points, position }) => ({ position, points, self: studentId === student.id }));
  }
}
