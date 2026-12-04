import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common'; import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'; import { Role } from '@prisma/client'; import { PrismaService } from '../prisma/prisma.service'; import { TelegramService } from '../telegram/telegram.service'; import { JwtAuthGuard } from '../common/guards/jwt-auth.guard'; import { RolesGuard } from '../common/guards/roles.guard'; import { Roles } from '../common/decorators/roles.decorator'; import { Permissions } from '../common/decorators/permissions.decorator'; import { CurrentUser } from '../common/decorators/current-user.decorator'; import { pagination, paginationResult } from '../common/pagination';
@ApiTags('attendance') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT)
@Controller('attendance') export class AttendanceController { constructor(private readonly prisma: PrismaService, private readonly telegram: TelegramService) {}
  private readonly studentCallCooldownMs = 20 * 60 * 60 * 1000;
  private async assertCourseAccess(courseId: string, user: any) { if (user.role === Role.ADMIN) return null; const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id } }); const course = await this.prisma.course.findUniqueOrThrow({ where: { id: courseId } }); if (course.teacherId !== teacher.id) throw new ForbiddenException('You can only manage attendance for your assigned courses'); return teacher; }
  private attendanceDay(value?: string) { const day = value || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date()); const date = new Date(`${day}T00:00:00.000Z`); if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(date.getTime())) throw new BadRequestException('Invalid attendance date.'); return date; }
  private attendanceSince(value?: string) { if (!value) return undefined; const date = new Date(value); if (Number.isNaN(date.getTime())) throw new BadRequestException('Invalid attendance filter time.'); return date; }
  private teacherInclude = { teacher: { include: { user: { select: { id: true, fullName: true, email: true } } } } };
  private async teacherForUser(userId: string) { return this.prisma.teacher.findUniqueOrThrow({ where: { userId } }); }
  private teacherTimestamp(value: any, label: string) { if (!value) return null; const parsed = new Date(value); if (Number.isNaN(parsed.getTime())) throw new BadRequestException(`Invalid ${label}.`); return parsed; }
  private teacherRecordPayload(body: any) { const attendanceDate = this.attendanceDay(body.attendanceDate || body.date); const checkInAt = this.teacherTimestamp(body.checkInAt, 'check-in time'); const checkOutAt = this.teacherTimestamp(body.checkOutAt, 'check-out time'); if (checkInAt && checkOutAt && checkOutAt < checkInAt) throw new BadRequestException('Check-out time must be after check-in time.'); const allowedStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']; const status = body.status || 'PRESENT'; if (!allowedStatuses.includes(status)) throw new BadRequestException('Invalid attendance status.'); return { attendanceDate, checkInAt, checkOutAt, status: status as any, note: body.note === undefined ? null : (body.note ? String(body.note).trim() : null) }; }
  private async ownTeacherAttendance(id: string, user: any) { const teacher = await this.teacherForUser(user.id); const record = await this.prisma.teacherAttendance.findUniqueOrThrow({ where: { id } }); if (record.teacherId !== teacher.id) throw new ForbiddenException('You can only manage your own attendance records.'); return record; }
  private async adminTeacherAttendance(teacherId: string, id: string) { await this.prisma.teacher.findUniqueOrThrow({ where: { id: teacherId } }); const record = await this.prisma.teacherAttendance.findUniqueOrThrow({ where: { id } }); if (record.teacherId !== teacherId) throw new ForbiddenException('This attendance record does not belong to the selected teacher.'); return record; }
  private googleMeetingUrl(value?: string) {
    const raw = String(value || '').trim();
    if (!raw) throw new BadRequestException('A Google Meet link is required before checking in.');
    let parsed: URL;
    try { parsed = new URL(raw); } catch { throw new BadRequestException('Please enter a valid Google Meet link.'); }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'meet.google.com' || parsed.pathname.length < 2) throw new BadRequestException('Please enter a valid https://meet.google.com/... link.');
    return parsed.toString();
  }
  private async teacherAction(teacherId: string, action: 'checkIn' | 'checkOut', dateValue?: string, actor?: { fullName?: string; role?: string }, options: { meetingUrl?: string } = {}) {
    const attendanceDate = this.attendanceDay(dateValue);
    const now = new Date();
    const existing = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId, attendanceDate } } });
    if (action === 'checkIn') {
      if (existing?.checkInAt) return existing;
      const meetingUrl = this.googleMeetingUrl(options.meetingUrl);
      if (existing) {
        const updated = await this.prisma.teacherAttendance.update({ where: { id: existing.id }, data: { checkInAt: now, checkOutAt: null, status: 'PRESENT', meetingUrl, meetingActive: true, meetingStartedAt: now, meetingEndedAt: null }, include: this.teacherInclude });
        this.queueAttendanceReport(updated, 'CHECK_IN', actor);
        this.queueMeetingAlert(updated, 'CHECK_IN');
        return updated;
      }
      const created = await this.prisma.teacherAttendance.create({ data: { teacherId, attendanceDate, checkInAt: now, status: 'PRESENT', meetingUrl, meetingActive: true, meetingStartedAt: now }, include: this.teacherInclude });
      this.queueAttendanceReport(created, 'CHECK_IN', actor);
      this.queueMeetingAlert(created, 'CHECK_IN');
      return created;
    }
    if (!existing?.checkInAt) throw new BadRequestException('Teacher must check in before checking out.');
    if (existing.checkOutAt) return existing;
    const updated = await this.prisma.teacherAttendance.update({ where: { id: existing.id }, data: { checkOutAt: now, meetingActive: false, meetingEndedAt: now }, include: this.teacherInclude });
    this.queueAttendanceReport(updated, 'CHECK_OUT', actor);
    this.queueMeetingAlert(updated, 'CHECK_OUT');
    return updated;
  }

  private queueAttendanceReport(attendance: any, action: 'CHECK_IN' | 'CHECK_OUT', actor?: { fullName?: string; role?: string }) {
    void this.telegram.sendTeacherAttendanceReport({
      action,
      teacherName: attendance.teacher?.user?.fullName || 'Unknown teacher',
      teacherCode: attendance.teacher?.teacherCode,
      attendanceDate: attendance.attendanceDate,
      checkInAt: attendance.checkInAt,
      checkOutAt: attendance.checkOutAt,
      performedBy: actor?.fullName,
      performedByRole: actor?.role,
    }).catch(() => undefined);
  }

  private queueMeetingAlert(attendance: any, action: 'CHECK_IN' | 'CHECK_OUT' | 'UPDATE' | 'DELETE') {
    void this.prisma.teacherTelegramSetting.findUnique({ where: { teacherId: attendance.teacherId } }).then((setting) => {
      if (!setting?.enabled || !setting.botToken || !setting.chatId) return null;
      return this.telegram.sendTeacherMeetingAlert({
        botToken: setting.botToken,
        chatId: setting.chatId,
        action,
        teacherName: attendance.teacher?.user?.fullName || 'Unknown teacher',
        meetingUrl: attendance.meetingUrl,
        attendanceDate: attendance.attendanceDate,
        checkInAt: attendance.checkInAt,
        checkOutAt: attendance.checkOutAt,
      });
    }).catch(() => undefined);
  }

  private async saveMeeting(teacherId: string, dateValue: string | undefined, meetingUrl: string | undefined) {
    const attendanceDate = this.attendanceDay(dateValue);
    const normalizedUrl = this.googleMeetingUrl(meetingUrl);
    const existing = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId, attendanceDate } } });
    const attendance = existing
      ? await this.prisma.teacherAttendance.update({ where: { id: existing.id }, data: { meetingUrl: normalizedUrl }, include: this.teacherInclude })
      : await this.prisma.teacherAttendance.create({ data: { teacherId, attendanceDate, status: 'PRESENT', meetingUrl: normalizedUrl }, include: this.teacherInclude });
    this.queueMeetingAlert(attendance, 'UPDATE');
    return attendance;
  }

  private async deleteMeeting(teacherId: string, dateValue?: string) {
    const attendanceDate = this.attendanceDay(dateValue);
    const existing = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId, attendanceDate } } });
    if (!existing?.meetingUrl) throw new BadRequestException('No Google Meet link exists for this date.');
    const now = new Date();
    const attendance = await this.prisma.teacherAttendance.update({ where: { id: existing.id }, data: { meetingUrl: null, meetingActive: false, meetingEndedAt: existing.meetingActive ? now : existing.meetingEndedAt }, include: this.teacherInclude });
    this.queueMeetingAlert(attendance, 'DELETE');
    return attendance;
  }

  @Get('teacher/me') @Roles(Role.TEACHER) async teacherMe(@CurrentUser() user: any, @Query('date') date?: string) { const teacher = await this.teacherForUser(user.id); return this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId: teacher.id, attendanceDate: this.attendanceDay(date) } }, include: this.teacherInclude }); }
  @Get('teacher/history') @Roles(Role.TEACHER) async myTeacherHistory(@CurrentUser() user: any, @Query() q: any) { const teacher = await this.teacherForUser(user.id); const { page, limit, skip } = pagination(q.page, q.limit); const where: any = { teacherId: teacher.id }; const from = q.from ? this.attendanceDay(q.from) : undefined; const to = q.to ? this.attendanceDay(q.to) : undefined; if (from || to) { where.attendanceDate = {}; if (from) where.attendanceDate.gte = from; if (to) { to.setUTCDate(to.getUTCDate() + 1); where.attendanceDate.lt = to; } } const [data, total] = await Promise.all([this.prisma.teacherAttendance.findMany({ where, skip, take: limit, include: this.teacherInclude, orderBy: [{ attendanceDate: 'desc' }, { updatedAt: 'desc' }] }), this.prisma.teacherAttendance.count({ where })]); return paginationResult(data, total, page, limit); }
  @Post('teacher/records') @Roles(Role.TEACHER) async createTeacherRecord(@CurrentUser() user: any, @Body() body: any) { const teacher = await this.teacherForUser(user.id); const data = this.teacherRecordPayload(body); const existing = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId: teacher.id, attendanceDate: data.attendanceDate } }, select: { id: true } }); if (existing) throw new BadRequestException('An attendance record already exists for this date. Edit the existing record instead.'); return this.prisma.teacherAttendance.create({ data: { teacherId: teacher.id, ...data }, include: this.teacherInclude }); }
  @Patch('teacher/records/:id') @Roles(Role.TEACHER) async updateTeacherRecord(@Param('id') id: string, @CurrentUser() user: any, @Body() body: any) { const existing = await this.ownTeacherAttendance(id, user); const data = this.teacherRecordPayload(body); const duplicate = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId: existing.teacherId, attendanceDate: data.attendanceDate } }, select: { id: true } }); if (duplicate && duplicate.id !== existing.id) throw new BadRequestException('An attendance record already exists for this date.'); return this.prisma.teacherAttendance.update({ where: { id }, data, include: this.teacherInclude }); }
  @Delete('teacher/records/:id') @Roles(Role.TEACHER) async deleteTeacherRecord(@Param('id') id: string, @CurrentUser() user: any) { await this.ownTeacherAttendance(id, user); return this.prisma.teacherAttendance.delete({ where: { id }, select: { id: true } }); }
  @Get('teacher/telegram') @Roles(Role.TEACHER) async teacherTelegram(@CurrentUser() user: any) { const teacher = await this.teacherForUser(user.id); return this.telegram.teacherSettings(teacher.id); }
  @Patch('teacher/telegram') @Roles(Role.TEACHER) async saveTeacherTelegram(@CurrentUser() user: any, @Body() body: { botToken?: string; chatId?: string; enabled?: boolean }) { const teacher = await this.teacherForUser(user.id); return this.telegram.saveTeacherSettings(teacher.id, body); }
  @Post('teacher/telegram/test') @Roles(Role.TEACHER) async testTeacherTelegram(@CurrentUser() user: any) { const teacher = await this.teacherForUser(user.id); return this.telegram.testTeacherSettings(teacher.id); }
  @Post('teacher/meeting') @Roles(Role.TEACHER) async teacherCreateMeeting(@CurrentUser() user: any, @Body() body: { meetingUrl?: string; date?: string }) { const teacher = await this.teacherForUser(user.id); return this.saveMeeting(teacher.id, body.date, body.meetingUrl); }
  @Patch('teacher/meeting') @Roles(Role.TEACHER) async teacherUpdateMeeting(@CurrentUser() user: any, @Body() body: { meetingUrl?: string; date?: string }) { const teacher = await this.teacherForUser(user.id); return this.saveMeeting(teacher.id, body.date, body.meetingUrl); }
  @Delete('teacher/meeting') @Roles(Role.TEACHER) async teacherDeleteMeeting(@CurrentUser() user: any, @Body() body: { date?: string }) { const teacher = await this.teacherForUser(user.id); return this.deleteMeeting(teacher.id, body.date); }
  @Post('teacher/check-in') @Roles(Role.TEACHER) async teacherCheckIn(@CurrentUser() user: any, @Body() body: { meetingUrl?: string }) { const teacher = await this.teacherForUser(user.id); return this.teacherAction(teacher.id, 'checkIn', undefined, user, body); }
  @Post('teacher/check-out') @Roles(Role.TEACHER) async teacherCheckOut(@CurrentUser() user: any) { const teacher = await this.teacherForUser(user.id); return this.teacherAction(teacher.id, 'checkOut', undefined, user); }
  @Get('teachers') @Roles(Role.ADMIN) async teacherList(@Query('date') date?: string) { const attendanceDate = this.attendanceDay(date); const teachers = await this.prisma.teacher.findMany({ include: { user: { select: { id: true, fullName: true, email: true } }, teacherAttendance: { where: { attendanceDate }, take: 1 } }, orderBy: { createdAt: 'asc' } }); return teachers.map(({ teacherAttendance, ...teacher }) => ({ ...teacher, attendance: teacherAttendance[0] || null })); }
  @Get('teachers/history') @Roles(Role.ADMIN) async teacherHistory(@Query() q: any) { const { page, limit, skip } = pagination(q.page, q.limit); const where: any = {}; if (q.teacherId) where.teacherId = q.teacherId; const from = q.from ? this.attendanceDay(q.from) : undefined; const to = q.to ? this.attendanceDay(q.to) : undefined; if (from || to) { where.attendanceDate = {}; if (from) where.attendanceDate.gte = from; if (to) { to.setUTCDate(to.getUTCDate() + 1); where.attendanceDate.lt = to; } } const [data, total] = await Promise.all([this.prisma.teacherAttendance.findMany({ where, skip, take: limit, include: this.teacherInclude, orderBy: [{ attendanceDate: 'desc' }, { updatedAt: 'desc' }] }), this.prisma.teacherAttendance.count({ where })]); return paginationResult(data, total, page, limit); }
  @Post('teachers/:teacherId/records') @Roles(Role.ADMIN) async createAdminTeacherRecord(@Param('teacherId') teacherId: string, @Body() body: any) { await this.prisma.teacher.findUniqueOrThrow({ where: { id: teacherId } }); const data = this.teacherRecordPayload(body); const existing = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId, attendanceDate: data.attendanceDate } }, select: { id: true } }); if (existing) throw new BadRequestException('An attendance record already exists for this teacher and date.'); return this.prisma.teacherAttendance.create({ data: { teacherId, ...data }, include: this.teacherInclude }); }
  @Patch('teachers/:teacherId/records/:id') @Roles(Role.ADMIN) async updateAdminTeacherRecord(@Param('teacherId') teacherId: string, @Param('id') id: string, @Body() body: any) { const existing = await this.adminTeacherAttendance(teacherId, id); const data = this.teacherRecordPayload(body); const duplicate = await this.prisma.teacherAttendance.findUnique({ where: { teacherId_attendanceDate: { teacherId: existing.teacherId, attendanceDate: data.attendanceDate } }, select: { id: true } }); if (duplicate && duplicate.id !== existing.id) throw new BadRequestException('An attendance record already exists for this teacher and date.'); return this.prisma.teacherAttendance.update({ where: { id }, data, include: this.teacherInclude }); }
  @Delete('teachers/:teacherId/records/:id') @Roles(Role.ADMIN) async deleteAdminTeacherRecord(@Param('teacherId') teacherId: string, @Param('id') id: string) { await this.adminTeacherAttendance(teacherId, id); return this.prisma.teacherAttendance.delete({ where: { id }, select: { id: true } }); }
  @Post('teachers/:teacherId/check-in') @Roles(Role.ADMIN) teacherAdminCheckIn(@Param('teacherId') teacherId: string, @Body() body: any, @CurrentUser() user: any) { return this.teacherAction(teacherId, 'checkIn', body?.date, user, body); }
  @Post('teachers/:teacherId/check-out') @Roles(Role.ADMIN) teacherAdminCheckOut(@Param('teacherId') teacherId: string, @Body() body: any, @CurrentUser() user: any) { return this.teacherAction(teacherId, 'checkOut', body?.date, user); }
  @Post('teachers/:teacherId/meeting') @Roles(Role.ADMIN) teacherAdminCreateMeeting(@Param('teacherId') teacherId: string, @Body() body: any) { return this.saveMeeting(teacherId, body?.date, body?.meetingUrl); }
  @Patch('teachers/:teacherId/meeting') @Roles(Role.ADMIN) teacherAdminUpdateMeeting(@Param('teacherId') teacherId: string, @Body() body: any) { return this.saveMeeting(teacherId, body?.date, body?.meetingUrl); }
  @Delete('teachers/:teacherId/meeting') @Roles(Role.ADMIN) teacherAdminDeleteMeeting(@Param('teacherId') teacherId: string, @Body() body: any) { return this.deleteMeeting(teacherId, body?.date); }
  @Patch('teachers/:teacherId') @Roles(Role.ADMIN) @Permissions('edit') async updateTeacherAttendance(@Param('teacherId') teacherId: string, @Body() b: any) { await this.prisma.teacher.findUniqueOrThrow({ where: { id: teacherId } }); const attendanceDate = this.attendanceDay(b.attendanceDate || b.date); const checkInAt = this.teacherTimestamp(b.checkInAt, 'check-in time'); const checkOutAt = this.teacherTimestamp(b.checkOutAt, 'check-out time'); if (checkInAt && checkOutAt && checkOutAt < checkInAt) throw new BadRequestException('Check-out time must be after check-in time.'); const allowedStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']; const status = b.status || 'PRESENT'; if (!allowedStatuses.includes(status)) throw new BadRequestException('Invalid attendance status.'); return this.prisma.teacherAttendance.upsert({ where: { teacherId_attendanceDate: { teacherId, attendanceDate } }, update: { checkInAt, checkOutAt, status: status as any, note: b.note ?? null }, create: { teacherId, attendanceDate, checkInAt, checkOutAt, status: status as any, note: b.note ?? null }, include: this.teacherInclude }); }
  @Get('callable-students') @Roles(Role.TEACHER) async callableStudents(@CurrentUser() user: any, @Query('courseId') courseId?: string) {
    if (!courseId) throw new BadRequestException('Course is required.');
    const teacher = await this.assertCourseAccess(courseId, user);
    if (!teacher) throw new ForbiddenException('Only teachers can manage student call cooldowns.');
    const cutoff = new Date(Date.now() - this.studentCallCooldownMs);
    const [enrollments, cooldowns] = await Promise.all([
      this.prisma.enrollment.findMany({ where: { courseId, status: 'ACTIVE' }, include: { student: { include: { user: { select: { id: true, fullName: true, email: true } } } } }, orderBy: { enrollmentDate: 'asc' } }),
      this.prisma.studentCallCooldown.findMany({ where: { teacherId: teacher.id, courseId, calledAt: { gt: cutoff } }, include: { student: { include: { user: { select: { id: true, fullName: true, email: true } } } } }, orderBy: { calledAt: 'asc' } }),
    ]);
    const cooldownStudentIds = new Set(cooldowns.map((item) => item.studentId));
    return {
      courseId,
      cooldownHours: 20,
      students: enrollments.filter((enrollment) => !cooldownStudentIds.has(enrollment.studentId)).map((enrollment) => enrollment.student),
      cooldowns: cooldowns.map((item) => ({ studentId: item.studentId, calledAt: item.calledAt, availableAt: new Date(item.calledAt.getTime() + this.studentCallCooldownMs), student: item.student })),
    };
  }
  @Post('call-cooldowns/:studentId/reset') @Roles(Role.TEACHER) async resetStudentCallCooldown(@Param('studentId') studentId: string, @Body() body: { courseId?: string }, @CurrentUser() user: any) {
    if (!body.courseId) throw new BadRequestException('Course is required.');
    const teacher = await this.assertCourseAccess(body.courseId, user);
    if (!teacher) throw new ForbiddenException('Only teachers can manage student call cooldowns.');
    const result = await this.prisma.studentCallCooldown.deleteMany({ where: { teacherId: teacher.id, courseId: body.courseId, studentId } });
    return { reset: result.count > 0, studentId, courseId: body.courseId };
  }
  @Post() @Roles(Role.ADMIN, Role.TEACHER) @Permissions('create') async create(@Body() b: any, @CurrentUser() user: any) { const teacher = await this.assertCourseAccess(b.courseId, user); const attendanceDate = new Date(b.attendanceDate); const attendance = await this.prisma.attendance.upsert({ where: { courseId_studentId_attendanceDate: { courseId: b.courseId, studentId: b.studentId, attendanceDate } }, update: { status: b.status, note: b.note }, create: { courseId: b.courseId, studentId: b.studentId, attendanceDate, status: b.status, note: b.note } }); if (teacher) await this.prisma.studentCallCooldown.upsert({ where: { teacherId_courseId_studentId: { teacherId: teacher.id, courseId: b.courseId, studentId: b.studentId } }, update: { calledAt: new Date() }, create: { teacherId: teacher.id, courseId: b.courseId, studentId: b.studentId } }); return attendance; }
  @Post('bulk') @Roles(Role.ADMIN, Role.TEACHER) @Permissions('create') async bulk(@Body() b: { courseId: string; attendanceDate: string; records: Array<{ studentId: string; status: string; note?: string }> }, @CurrentUser() user: any) { const teacher = await this.assertCourseAccess(b.courseId, user); const date = new Date(b.attendanceDate); const result = await this.prisma.$transaction(b.records.map((r) => this.prisma.attendance.upsert({ where: { courseId_studentId_attendanceDate: { courseId: b.courseId, studentId: r.studentId, attendanceDate: date } }, update: { status: r.status as any, note: r.note }, create: { courseId: b.courseId, studentId: r.studentId, attendanceDate: date, status: r.status as any, note: r.note } }))); if (teacher && b.records.length) await this.prisma.$transaction(b.records.map((r) => this.prisma.studentCallCooldown.upsert({ where: { teacherId_courseId_studentId: { teacherId: teacher.id, courseId: b.courseId, studentId: r.studentId } }, update: { calledAt: new Date() }, create: { teacherId: teacher.id, courseId: b.courseId, studentId: r.studentId } }))); return { count: result.length }; }
  @Get() @Roles(Role.ADMIN, Role.TEACHER) async list(@CurrentUser() user: any, @Query() q: any) { const where: any = {}; if (q.courseId) where.courseId = q.courseId; if (q.studentId) where.studentId = q.studentId; const since = this.attendanceSince(q.since); if (since) where.createdAt = { gte: since }; if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id } }); where.course = { teacherId: teacher.id }; } return this.listRows(where, q); }
  @Get('course/:courseId') @Roles(Role.ADMIN, Role.TEACHER) async byCourse(@Param('courseId') courseId: string, @CurrentUser() user: any) { await this.assertCourseAccess(courseId, user); return this.prisma.attendance.findMany({ where: { courseId }, include: { student: { include: { user: { select: { fullName: true } } } } }, orderBy: { attendanceDate: 'desc' } }); }
  @Get('student/:studentId') async byStudent(@Param('studentId') studentId: string, @CurrentUser() user: any, @Query() q: any) { const where: any = { studentId }; if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); where.course = { teacherId: teacher.id }; } else if (user.role !== Role.ADMIN) { const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); if (student.id !== studentId) throw new ForbiddenException('You can only access your own attendance.'); } return this.listRows(where, q, { course: true }); }
  @Get('me') @Roles(Role.STUDENT) async me(@CurrentUser() user: any, @Query() q: any) { const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id } }); return this.byStudent(student.id, user, q); }
  private async listRows(where: any, q: any, include: any = { course: true, student: { include: { user: { select: { fullName: true, email: true } } } } }) { const paged = q.page !== undefined || q.limit !== undefined; const { page, limit, skip } = pagination(q.page, q.limit); const [data, total] = await Promise.all([this.prisma.attendance.findMany({ where, skip: paged ? skip : undefined, take: paged ? limit : undefined, include, orderBy: { attendanceDate: 'desc' } }), paged ? this.prisma.attendance.count({ where }) : Promise.resolve(0)]); return paged ? paginationResult(data, total, page, limit) : data; }
  @Get('student/:studentId/summary') async summary(@Param('studentId') studentId: string, @CurrentUser() user: any) { const where: any = { studentId }; if (user.role === Role.TEACHER) { const teacher = await this.prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); where.course = { teacherId: teacher.id }; } else if (user.role !== Role.ADMIN) { const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } }); if (student.id !== studentId) throw new ForbiddenException('You can only access your own attendance.'); } const rows = await this.prisma.attendance.findMany({ where }); const present = rows.filter((r) => r.status === 'PRESENT').length; return { total: rows.length, present, absent: rows.filter((r) => r.status === 'ABSENT').length, late: rows.filter((r) => r.status === 'LATE').length, excused: rows.filter((r) => r.status === 'EXCUSED').length, percentage: rows.length ? Math.round((present / rows.length) * 100) : 0 }; }
  @Patch(':id') @Roles(Role.ADMIN, Role.TEACHER) @Permissions('edit') async update(@Param('id') id: string, @Body() b: any, @CurrentUser() user: any) {
    const existing = await this.prisma.attendance.findUniqueOrThrow({ where: { id } });
    await this.assertCourseAccess(existing.courseId, user);

    const courseId = String(b.courseId || existing.courseId).trim();
    const studentId = String(b.studentId || existing.studentId).trim();
    if (!courseId || !studentId) throw new BadRequestException('Course and student are required.');
    await this.assertCourseAccess(courseId, user);

    const attendanceDate = this.attendanceDay(
      b.attendanceDate || existing.attendanceDate.toISOString().slice(0, 10),
    );
    const allowedStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
    const status = b.status || existing.status;
    if (!allowedStatuses.includes(status)) throw new BadRequestException('Invalid attendance status.');

    const duplicate = await this.prisma.attendance.findFirst({
      where: {
        courseId,
        studentId,
        attendanceDate,
        NOT: { id },
      },
      select: { id: true },
    });
    if (duplicate) throw new BadRequestException('Attendance already exists for this student, course and date.');

    return this.prisma.attendance.update({
      where: { id },
      data: {
        courseId,
        studentId,
        attendanceDate,
        status: status as any,
        note: b.note === undefined ? existing.note : (b.note ? String(b.note).trim() : null),
      },
    });
  }
  @Delete(':id') @Roles(Role.ADMIN, Role.TEACHER) @Permissions('delete') async remove(@Param('id') id: string, @CurrentUser() user: any) { const existing = await this.prisma.attendance.findUniqueOrThrow({ where: { id } }); await this.assertCourseAccess(existing.courseId, user); return this.prisma.attendance.delete({ where: { id }, select: { id: true } }); }
}
