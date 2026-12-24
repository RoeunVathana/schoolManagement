import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { pagination, paginationResult } from '../common/pagination';
import { isLearnerRole } from '../common/learner-roles';

@ApiTags('announcements') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.CUSTOMER)
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  private publishAt(value: unknown): Date | null {
    if (value === undefined || value === null || value === '') return null;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) throw new BadRequestException('Publish time must be in the future.');
    return date;
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  @Permissions('create')
  async create(@Body() b: any, @CurrentUser() user: any) {
    if (user.role === Role.TEACHER && !b.courseId) throw new ForbiddenException('Teachers must select one of their assigned courses');
    if (user.role === Role.TEACHER && b.courseId) {
      const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id } });
      const course = await this.prisma.course.findUniqueOrThrow({ where: { id: b.courseId } });
      if (course.teacherId !== teacher.id) throw new ForbiddenException('You can only announce to your own courses');
    }
    const publishAt = this.publishAt(b.publishAt);
    const title = String(b.title || '').trim();
    const content = String(b.content || '').trim();
    if (!title || title.length > 160 || !content || content.length > 8000) throw new BadRequestException('Enter a title and announcement message.');
    const announcement = await this.prisma.announcement.create({ data: { courseId: b.courseId || null, createdBy: user.id, title, content, publishAt }, include: { course: true, author: { select: { fullName: true, role: true } } } });
    if (!publishAt) await this.notifications.notifyAnnouncement(announcement, user).catch(() => undefined);
    return announcement;
  }

  @Get()
  async list(@CurrentUser() user: any, @Query() q: any) {
    let where: any = {};
    const published = { OR: [{ publishAt: null }, { publishAt: { lte: new Date() } }] };
    if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id } }); where = { OR: [{ createdBy: user.id, course: { teacherId: teacher.id } }, { author: { role: Role.ADMIN }, ...published }] }; }
    if (isLearnerRole(user.role)) {
      const student = await this.prisma.student.findUnique({ where: { userId: user.id }, select: { id: true } });
      const enrollments = student ? await this.prisma.enrollment.findMany({ where: { studentId: student.id, status: 'ACTIVE' }, select: { courseId: true } }) : [];
      const courseIds = enrollments.map((enrollment) => enrollment.courseId);
      where = { AND: [{ OR: [{ courseId: null }, ...(courseIds.length ? [{ courseId: { in: courseIds } }] : [])] }, published] };
    }
    const paged = q.page !== undefined || q.limit !== undefined;
    const { page, limit, skip } = pagination(q.page, q.limit);
    const [data, total] = await Promise.all([this.prisma.announcement.findMany({ where, skip: paged ? skip : undefined, take: paged ? limit : undefined, include: { course: true, author: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'desc' } }), paged ? this.prisma.announcement.count({ where }) : Promise.resolve(0)]);
    return paged ? paginationResult(data, total, page, limit) : data;
  }

  @Get('course/:courseId')
  async byCourse(@Param('courseId') courseId: string, @CurrentUser() user: any) {
    if (user.role === Role.TEACHER) {
      const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      const course = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { teacherId: true } });
      if (course.teacherId !== teacher.id) throw new ForbiddenException('You can only access announcements for your assigned courses');
    }
    if (isLearnerRole(user.role)) {
      const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      const enrollment = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } }, select: { status: true } });
      if (!enrollment || enrollment.status !== 'ACTIVE') throw new ForbiddenException('Purchase this course before viewing its announcements');
    }
    const published = [{ publishAt: null }, { publishAt: { lte: new Date() } }];
    const where = user.role === Role.ADMIN ? { courseId } : user.role === Role.TEACHER
      ? { courseId, OR: [{ createdBy: user.id }, ...published] } : { courseId, OR: published };
    return this.prisma.announcement.findMany({ where, include: { course: true, author: { select: { fullName: true, role: true } } }, orderBy: { createdAt: 'desc' } });
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  @Permissions('edit')
  async update(@Param('id') id: string, @Body() b: any, @CurrentUser() user: any) {
    const announcement = await this.prisma.announcement.findUniqueOrThrow({ where: { id } });
    if (user.role !== Role.ADMIN && announcement.createdBy !== user.id) throw new ForbiddenException('You can only edit your own announcements');
    if (user.role === Role.TEACHER && b.courseId !== undefined) {
      if (!b.courseId) throw new ForbiddenException('Teachers must select one of their assigned courses');
      const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      const course = await this.prisma.course.findUniqueOrThrow({ where: { id: b.courseId }, select: { teacherId: true } });
      if (course.teacherId !== teacher.id) throw new ForbiddenException('You can only announce to your own courses');
    }
    return this.prisma.announcement.update({ where: { id }, data: { title: b.title, content: b.content, courseId: b.courseId === undefined ? undefined : (b.courseId || null), publishAt: b.publishAt === undefined ? undefined : this.publishAt(b.publishAt) } });
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  @Permissions('delete')
  async remove(@Param('id') id: string, @CurrentUser() user: any) {
    const announcement = await this.prisma.announcement.findUniqueOrThrow({ where: { id } });
    if (user.role !== Role.ADMIN && announcement.createdBy !== user.id) throw new ForbiddenException('You can only delete your own announcements');
    return this.prisma.announcement.delete({ where: { id }, select: { id: true } });
  }
}
