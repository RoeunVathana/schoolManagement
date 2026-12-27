import { Controller, Get, Header, NotFoundException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('privacy')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.CUSTOMER)
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('export')
  @Header('Cache-Control', 'private, no-store')
  async exportMyData(@CurrentUser() currentUser: any) {
    // DEV NOTE: Export only rows owned by the authenticated account. Explicit
    // selects keep credential hashes, reset tokens and service secrets out.
    const account = await this.prisma.user.findUnique({ where: { id: currentUser.id }, select: {
      id: true, fullName: true, email: true, firstName: true, lastName: true, phone: true,
      profileImageUrl: true, role: true, status: true, language: true, createdAt: true,
      profile: { select: { username: true, bio: true, avatar: true, coverImage: true, phone: true, location: true, website: true, telegramUsername: true, school: true, course: true, yearLevel: true, company: true } },
      student: { select: { id: true, studentCode: true, gender: true, dateOfBirth: true, address: true, guardianName: true, guardianPhone: true } },
      teacher: { select: { id: true, teacherCode: true, specialization: true, address: true } },
    } });
    if (!account) throw new NotFoundException('Account was not found.');
    const studentId = account.student?.id;
    const teacherId = account.teacher?.id;
    const [enrollments, submissions, exams, certificates, coursePayments, orders, subscriptions, commissions, notifications, posts, comments, messages] = await Promise.all([
      studentId ? this.prisma.enrollment.findMany({ where: { studentId }, select: { enrollmentDate: true, status: true, course: { select: { courseCode: true, courseName: true } } }, orderBy: { enrollmentDate: 'desc' } }) : [],
      studentId ? this.prisma.submission.findMany({ where: { studentId }, select: { answerText: true, fileUrl: true, submittedAt: true, status: true, assignment: { select: { title: true, course: { select: { courseName: true } } } }, grade: { select: { score: true, feedback: true, gradedAt: true } } }, orderBy: { submittedAt: 'desc' } }) : [],
      studentId ? this.prisma.examResult.findMany({ where: { studentId }, select: { score: true, feedback: true, answerText: true, fileUrl: true, submittedAt: true, exam: { select: { title: true, course: { select: { courseName: true } } } } }, orderBy: { createdAt: 'desc' } }) : [],
      studentId ? this.prisma.courseCertificate.findMany({ where: { studentId }, select: { title: true, description: true, fileUrl: true, issuedAt: true, course: { select: { courseName: true } } }, orderBy: { issuedAt: 'desc' } }) : [],
      studentId ? this.prisma.coursePayment.findMany({ where: { studentId }, select: { invoiceNumber: true, amount: true, currency: true, paymentPlan: true, status: true, paidAt: true, course: { select: { courseName: true } } }, orderBy: { createdAt: 'desc' } }) : [],
      this.prisma.businessOrder.findMany({ where: { userId: currentUser.id }, select: { invoiceNumber: true, subtotal: true, discountAmount: true, amount: true, currency: true, status: true, paidAt: true, createdAt: true, items: { select: { type: true, title: true, unitAmount: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.userSubscription.findMany({ where: { userId: currentUser.id }, select: { startsAt: true, endsAt: true, status: true, plan: { select: { name: true, tier: true, interval: true } } }, orderBy: { endsAt: 'desc' } }),
      teacherId ? this.prisma.teacherCommission.findMany({ where: { teacherId }, select: { amount: true, currency: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' } }) : [],
      this.prisma.notification.findMany({ where: { userId: currentUser.id }, select: { title: true, message: true, isRead: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.post.findMany({ where: { authorId: currentUser.id }, select: { content: true, imageUrl: true, visibility: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.postComment.findMany({ where: { authorId: currentUser.id }, select: { content: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.message.findMany({ where: { senderId: currentUser.id }, select: { body: true, imageUrl: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
    ]);
    return { exportedAt: new Date(), account, learning: { enrollments, submissions, exams, certificates }, payments: { coursePayments, orders, subscriptions, commissions }, notifications, social: { posts, comments, messages } };
  }
}
