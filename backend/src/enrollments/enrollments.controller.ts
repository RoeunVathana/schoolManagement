import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common'; import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'; import { EnrollmentStatus, PaymentStatus, Role } from '@prisma/client'; import { PrismaService } from '../prisma/prisma.service'; import { JwtAuthGuard } from '../common/guards/jwt-auth.guard'; import { RolesGuard } from '../common/guards/roles.guard'; import { Roles } from '../common/decorators/roles.decorator'; import { CurrentUser } from '../common/decorators/current-user.decorator'; import { pagination, paginationResult } from '../common/pagination'; import { assertCoursePrerequisitesCompleted } from '../courses/course-prerequisites'; import { isCoursePaymentOpen } from '../common/course-availability';
@ApiTags('enrollments') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.CUSTOMER)
@Controller('enrollments') export class EnrollmentsController { constructor(private readonly prisma: PrismaService) {}
  @Get('available-students/:courseId') @Roles(Role.ADMIN)
  availableStudents(@Param('courseId') courseId: string) {
    return this.prisma.student.findMany({
      // The enrollment form must show only people who have never been added
      // to this course. Payment status is not a reliable enrollment check.
      where: { enrollments: { none: { courseId } } },
      select: { id: true, studentCode: true, user: { select: { fullName: true } } },
      orderBy: { studentCode: 'asc' },
    });
  }
  @Post() @Roles(Role.ADMIN) async create(@Body() b: any) {
    if (!b.courseId || !b.studentId) throw new BadRequestException('Please select a course and student.');
    const status = b.status ?? EnrollmentStatus.ACTIVE;
    if (!Object.values(EnrollmentStatus).includes(status)) throw new BadRequestException('Invalid enrollment status.');
    const existing = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId: b.courseId, studentId: b.studentId } }, select: { id: true } });
    if (existing) throw new ConflictException('This student is already registered for the selected course.');
    if (status === EnrollmentStatus.ACTIVE) {
      await assertCoursePrerequisitesCompleted(this.prisma, b.courseId, b.studentId);
      await this.assertSeatAvailable(b.courseId);
    }
    return this.prisma.enrollment.create({ data: { courseId: b.courseId, studentId: b.studentId, status }, include: { course: true, student: { include: { user: { select: { fullName: true, email: true } } } } } });
  }
  @Get() @Roles(Role.ADMIN, Role.TEACHER) async list(@Query() q: any, @CurrentUser() user: any) { const where: any = { courseId: q.courseId, studentId: q.studentId, status: q.status }; if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); where.course = { teacherId: teacher.id }; } const paged = q.page !== undefined || q.limit !== undefined; const { page, limit, skip } = pagination(q.page, q.limit); const [data, total] = await Promise.all([this.prisma.enrollment.findMany({ where, skip: paged ? skip : undefined, take: paged ? limit : undefined, include: { course: true, student: { include: { user: { select: { fullName: true, email: true } } } } }, orderBy: { enrollmentDate: 'desc' } }), paged ? this.prisma.enrollment.count({ where }) : Promise.resolve(0)]); const paymentByEnrollment = await this.latestPaymentsFor(data); const enriched = data.map((enrollment) => { const payment = paymentByEnrollment.get(`${enrollment.courseId}:${enrollment.studentId}`); return { ...enrollment, paymentStatus: payment?.status || 'MANUAL', paymentAmount: payment?.amount?.toString?.() || null, paymentCurrency: payment?.currency || enrollment.course?.currency || 'USD', paymentPlan: payment?.paymentPlan || null, paymentPeriod: payment?.billingPeriod || null, paidAt: payment?.paidAt || null, paymentExpiresAt: payment?.expiresAt || null, paymentOpen: enrollment.course ? isCoursePaymentOpen(enrollment.course.endDate, enrollment.course.paymentEnabled) : false }; }); return paged ? paginationResult(enriched, total, page, limit) : enriched; }
  @Get('me') @Roles(Role.STUDENT, Role.CUSTOMER) async me(@CurrentUser() user: any) { const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id } }); const enrollments = await this.prisma.enrollment.findMany({ where: { studentId: student.id, status: 'ACTIVE' }, include: { course: { include: { teacher: { include: { user: { select: { fullName: true } } } }, schedules: true } } }, orderBy: { enrollmentDate: 'desc' } }); const paidPayments = await this.prisma.coursePayment.findMany({ where: { studentId: student.id, status: PaymentStatus.PAID, courseId: { in: enrollments.map((enrollment) => enrollment.courseId) } }, select: { courseId: true, paidAt: true, paymentPlan: true, billingPeriod: true }, orderBy: { paidAt: 'desc' } }); const paidByCourse = new Map(paidPayments.map((payment) => [payment.courseId, payment])); return enrollments.map((enrollment) => ({ ...enrollment, paymentStatus: paidByCourse.has(enrollment.courseId) ? PaymentStatus.PAID : 'MANUAL', paymentPlan: paidByCourse.get(enrollment.courseId)?.paymentPlan || 'FULL', paymentPeriod: paidByCourse.get(enrollment.courseId)?.billingPeriod || null, paidAt: paidByCourse.get(enrollment.courseId)?.paidAt || null })); }
  @Get('student/:studentId') @Roles(Role.ADMIN, Role.TEACHER) async byStudent(@Param('studentId') studentId: string, @CurrentUser() user: any) { const where: any = { studentId }; if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); where.course = { teacherId: teacher.id }; } return this.prisma.enrollment.findMany({ where, include: { course: { include: { teacher: { include: { user: { select: { fullName: true } } } }, schedules: true } } } }); }
  @Get('course/:courseId') @Roles(Role.ADMIN, Role.TEACHER) async byCourse(@Param('courseId') courseId: string, @CurrentUser() user: any) { if (user.role === Role.TEACHER) { const course = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { teacherId: true } }); const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); if (course.teacherId !== teacher.id) throw new ForbiddenException('You can only access enrollments for your assigned courses.'); } return this.prisma.enrollment.findMany({ where: { courseId }, include: { student: { include: { user: { select: { fullName: true, email: true } } } } } }); }
  @Patch(':id') @Roles(Role.ADMIN) async update(@Param('id') id: string, @Body() b: any) { if (!Object.values(EnrollmentStatus).includes(b.status)) throw new BadRequestException('Invalid enrollment status.'); const enrollment = await this.prisma.enrollment.findUniqueOrThrow({ where: { id }, select: { courseId: true, studentId: true, status: true } }); if (b.status === EnrollmentStatus.ACTIVE) { await assertCoursePrerequisitesCompleted(this.prisma, enrollment.courseId, enrollment.studentId); if (enrollment.status !== EnrollmentStatus.ACTIVE) await this.assertSeatAvailable(enrollment.courseId); } return this.prisma.enrollment.update({ where: { id }, data: { status: b.status } }); }
  private async assertSeatAvailable(courseId: string) {
    const course = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId }, select: { maxStudents: true } });
    if (!course.maxStudents) return;
    const [enrolled, businessReservations, directReservations] = await Promise.all([
      this.prisma.enrollment.count({ where: { courseId, status: EnrollmentStatus.ACTIVE } }),
      this.prisma.businessOrderItem.count({ where: { courseId, order: { status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } } }),
      this.prisma.coursePayment.count({ where: { courseId, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } }),
    ]);
    if (enrolled + businessReservations + directReservations >= course.maxStudents) throw new ConflictException('This course is full. Students can join its waitlist.');
  }
  @Delete(':id') @Roles(Role.ADMIN) remove(@Param('id') id: string) { return this.prisma.enrollment.delete({ where: { id }, select: { id: true } }); }
  private async latestPaymentsFor(enrollments: Array<{ courseId: string; studentId: string }>) {
    if (!enrollments.length) return new Map<string, any>();
    const payments = await this.prisma.coursePayment.findMany({ where: { OR: enrollments.map(({ courseId, studentId }) => ({ courseId, studentId })) }, select: { courseId: true, studentId: true, status: true, amount: true, currency: true, paymentPlan: true, billingPeriod: true, paidAt: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
    const latest = new Map<string, any>();
    for (const payment of payments) { const key = `${payment.courseId}:${payment.studentId}`; if (!latest.has(key)) latest.set(key, payment); }
    return latest;
  }
}
