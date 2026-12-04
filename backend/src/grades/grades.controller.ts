import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, UseGuards } from '@nestjs/common'; import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'; import { Role } from '@prisma/client'; import { PrismaService } from '../prisma/prisma.service'; import { JwtAuthGuard } from '../common/guards/jwt-auth.guard'; import { RolesGuard } from '../common/guards/roles.guard'; import { Roles } from '../common/decorators/roles.decorator'; import { Permissions } from '../common/decorators/permissions.decorator'; import { CurrentUser } from '../common/decorators/current-user.decorator'; import { isLearnerRole } from '../common/learner-roles';
@ApiTags('grades') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT)
@Controller('grades') export class GradesController { constructor(private readonly prisma: PrismaService) {}
  private async teacherId(user: any) { return (await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id } })).id; }
  private async assertCourseReadAccess(courseId: string, user: any) {
    const course = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { teacherId: true } });
    if (user.role === Role.ADMIN) return;
    if (user.role === Role.TEACHER) {
      if (course.teacherId !== await this.teacherId(user)) throw new ForbiddenException('You can only access grades for your assigned courses');
      return;
    }
    if (isLearnerRole(user.role)) {
      const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      const enrollment = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } }, select: { status: true } });
      if (!enrollment || enrollment.status !== 'ACTIVE') throw new ForbiddenException('Purchase this course before viewing grades');
      return student.id;
    }
    throw new ForbiddenException('You do not have access to these grades');
  }
  @Post() @Roles(Role.ADMIN, Role.TEACHER) @Permissions('create') async create(@Body() b: any, @CurrentUser() user: any) { const s = await this.prisma.submission.findUniqueOrThrow({ where: { id: b.submissionId }, include: { assignment: true } }); const score = Number(b.score); if (!Number.isFinite(score) || score < 0 || score > s.assignment.maxScore) throw new Error(`Score must be between 0 and ${s.assignment.maxScore}`); const teacherId = user.role === Role.ADMIN ? s.assignment.teacherId : await this.teacherId(user); if (user.role !== Role.ADMIN) { const course = await this.prisma.course.findUniqueOrThrow({ where: { id: s.assignment.courseId } }); if (course.teacherId !== teacherId) throw new Error('You can only grade submissions from your courses'); } return this.prisma.$transaction([this.prisma.grade.upsert({ where: { submissionId: s.id }, update: { score, feedback: b.feedback, teacherId }, create: { submissionId: s.id, score, feedback: b.feedback, teacherId } }), this.prisma.submission.update({ where: { id: s.id }, data: { status: 'GRADED' } })]); }
  @Patch(':id') @Roles(Role.ADMIN, Role.TEACHER) @Permissions('edit') async update(@Param('id') id: string, @Body() b: any, @CurrentUser() user: any) { const grade = await this.prisma.grade.findUniqueOrThrow({ where: { id }, include: { submission: { include: { assignment: true } } } }); if (user.role !== Role.ADMIN && grade.teacherId !== await this.teacherId(user)) throw new Error('You can only edit your own grades'); const score = Number(b.score); if (!Number.isFinite(score) || score < 0 || score > grade.submission.assignment.maxScore) throw new Error(`Score must be between 0 and ${grade.submission.assignment.maxScore}`); return this.prisma.grade.update({ where: { id }, data: { score, feedback: b.feedback } }); }
  @Delete(':id') @Roles(Role.ADMIN, Role.TEACHER) @Permissions('delete') async remove(@Param('id') id: string, @CurrentUser() user: any) { const existing = await this.prisma.grade.findUniqueOrThrow({ where: { id } }); if (user.role !== Role.ADMIN && existing.teacherId !== await this.teacherId(user)) throw new Error('You can only delete your own grades'); const grade = await this.prisma.grade.delete({ where: { id }, select: { submissionId: true } }); await this.prisma.submission.update({ where: { id: grade.submissionId }, data: { status: 'RETURNED' } }); return grade; }
  @Get('student/:studentId') async byStudent(@Param('studentId') studentId: string, @CurrentUser() user: any) {
    if (isLearnerRole(user.role)) {
      const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      if (student.id !== studentId) throw new ForbiddenException('You can only access your own grades');
    }
    const where: any = { submission: { studentId } };
    if (user.role === Role.TEACHER) where.submission.assignment = { course: { teacherId: await this.teacherId(user) } };
    return this.prisma.grade.findMany({ where, include: { submission: { include: { assignment: { include: { course: true } } } } }, orderBy: { gradedAt: 'desc' } });
  }
  @Get('me') @Roles(Role.STUDENT) async me(@CurrentUser() user: any) { const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id } }); return this.byStudent(student.id, user); }
  @Get('course/:courseId') async byCourse(@Param('courseId') courseId: string, @CurrentUser() user: any) { const studentId = await this.assertCourseReadAccess(courseId, user); const where: any = { submission: { assignment: { courseId } } }; if (studentId) where.submission.studentId = studentId; return this.prisma.grade.findMany({ where, include: { submission: { include: { assignment: true, student: { include: { user: { select: { fullName: true } } } } } } } }); }
}
