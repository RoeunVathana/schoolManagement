import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BusinessRecordStatus, DiscountType, PaymentStatus, WaitlistStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { getCoursePricing } from '../common/course-pricing';
import { assertCoursePrerequisitesCompleted } from '../courses/course-prerequisites';

const currency = (value: unknown) => {
  const result = String(value || 'USD').toUpperCase();
  if (!['USD', 'KHR'].includes(result)) throw new BadRequestException('Currency must be USD or KHR.');
  return result;
};

@Injectable()
export class BusinessService {
  constructor(private readonly prisma: PrismaService) {}

  listPlans() { return this.prisma.subscriptionPlan.findMany({ where: { active: true }, orderBy: [{ tier: 'asc' }, { price: 'asc' }] }); }

  async getCart(userId: string) {
    const items = await this.prisma.businessCartItem.findMany({ where: { userId }, include: { course: { select: { id: true, courseCode: true, courseName: true, imageUrl: true, price: true, currency: true, discountPercent: true, discountStart: true, discountEnd: true, endDate: true, paymentEnabled: true, maxStudents: true, _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } } } }, plan: true, template: { select: { id: true, title: true, slug: true, price: true, currency: true, imageUrl: true } } }, orderBy: { createdAt: 'asc' } });
    return items.map((item) => item.course ? { ...item, course: { ...item.course, ...getCoursePricing(item.course) } } : item);
  }

  async addCartItem(userId: string, body: any) {
    const courseId = String(body?.courseId || '').trim() || null;
    const planId = String(body?.planId || '').trim() || null;
    const templateId = String(body?.templateId || '').trim() || null;
    if ([courseId, planId, templateId].filter(Boolean).length !== 1) throw new BadRequestException('Choose exactly one course, plan, or template.');
    if (courseId) {
      const course = await this.prisma.course.findFirst({ where: { id: courseId, status: 'ACTIVE', paymentEnabled: true } });
      if (!course || course.endDate < new Date()) throw new NotFoundException('This course is not available for purchase.');
      if (course.maxStudents) {
        const [enrolled, businessReservations, directReservations] = await Promise.all([
          this.prisma.enrollment.count({ where: { courseId, status: 'ACTIVE' } }),
          this.prisma.businessOrderItem.count({ where: { courseId, order: { status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } } }),
          this.prisma.coursePayment.count({ where: { courseId, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } }),
        ]);
        if (enrolled + businessReservations + directReservations >= course.maxStudents) throw new ConflictException('This course is full. Join the course waitlist instead.');
      }
      const student = await this.prisma.student.findUnique({ where: { userId }, select: { id: true } });
      if (student) {
        if (await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } } })) throw new ConflictException('You are already enrolled in this course.');
      }
      await assertCoursePrerequisitesCompleted(this.prisma, courseId, student?.id);
    } else if (templateId) {
      const template = await this.prisma.uiTemplate.findFirst({ where: { id: templateId, published: true, fileKey: { not: null } } });
      if (!template) throw new NotFoundException('This template is not available.');
      if (await this.prisma.templatePurchase.findUnique({ where: { userId_templateId: { userId, templateId } } })) throw new ConflictException('You already own this template.');
    } else if (!await this.prisma.subscriptionPlan.findFirst({ where: { id: planId as string, active: true } })) {
      throw new NotFoundException('This subscription plan is not available.');
    }
    if (planId) {
      const existingPlan = await this.prisma.businessCartItem.findFirst({ where: { userId, planId: { not: null } } });
      if (existingPlan && existingPlan.planId !== planId) throw new ConflictException('Only one subscription plan can be in your cart at a time.');
    }
    const duplicate = await this.prisma.businessCartItem.findFirst({ where: { userId, courseId, planId, templateId } });
    if (duplicate) return duplicate;
    return this.prisma.businessCartItem.create({ data: { userId, courseId, planId, templateId } });
  }

  async removeCartItem(userId: string, itemId: string) {
    const result = await this.prisma.businessCartItem.deleteMany({ where: { id: itemId, userId } });
    if (!result.count) throw new NotFoundException('Cart item was not found.');
    return { deleted: true };
  }

  async waitlist(userId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, status: 'ACTIVE' } });
    if (!course) throw new NotFoundException('Course was not found.');
    if (!course.maxStudents) throw new BadRequestException('This course has no enrollment limit.');
    const [enrolled, reserved, directReservations] = await Promise.all([
      this.prisma.enrollment.count({ where: { courseId, status: 'ACTIVE' } }),
      this.prisma.businessOrderItem.count({ where: { courseId, order: { status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } } }),
      this.prisma.coursePayment.count({ where: { courseId, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } }),
    ]);
    if (enrolled + reserved + directReservations < course.maxStudents) throw new ConflictException('This course still has seats. Add it to your cart instead.');
    return this.prisma.courseWaitlist.upsert({ where: { courseId_userId: { courseId, userId } }, update: { status: WaitlistStatus.WAITING, createdAt: new Date() }, create: { courseId, userId } });
  }

  myWaitlist(userId: string) { return this.prisma.courseWaitlist.findMany({ where: { userId }, include: { course: { select: { id: true, courseName: true, courseCode: true } } }, orderBy: { createdAt: 'desc' } }); }
  mySubscriptions(userId: string) { return this.prisma.userSubscription.findMany({ where: { userId }, include: { plan: { select: { name: true, tier: true, interval: true, courseDiscount: true } } }, orderBy: { endsAt: 'desc' } }); }
  async myOrders(userId: string) {
    await this.prisma.businessOrder.updateMany({ where: { userId, status: PaymentStatus.PENDING, expiresAt: { lte: new Date() } }, data: { status: PaymentStatus.EXPIRED } });
    return this.prisma.businessOrder.findMany({ where: { userId }, include: { items: true, refundRequests: true }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async requestRefund(userId: string, body: any) {
    const order = await this.prisma.businessOrder.findFirst({ where: { id: String(body?.orderId || ''), userId, status: PaymentStatus.PAID } });
    if (!order) throw new NotFoundException('Paid invoice was not found.');
    const reason = String(body?.reason || '').trim();
    if (reason.length < 8 || reason.length > 2000) throw new BadRequestException('Explain the refund request in 8 to 2000 characters.');
    const existing = await this.prisma.businessRefundRequest.findFirst({ where: { orderId: order.id, status: { in: [BusinessRecordStatus.PENDING, BusinessRecordStatus.APPROVED] } } });
    if (existing) throw new ConflictException('A refund request is already under review.');
    return this.prisma.businessRefundRequest.create({ data: { orderId: order.id, userId, reason, amount: order.amount, currency: order.currency } });
  }

  async referralSummary(userId: string) {
    let referralCode = await this.prisma.referralCode.findUnique({ where: { userId } });
    if (!referralCode) {
      referralCode = await this.prisma.referralCode.create({ data: { userId, code: `CF${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}` } });
    }
    const rewards = await this.prisma.referralReward.findMany({ where: { referrerId: userId }, include: { referredUser: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } });
    return { code: referralCode.code, rewards };
  }

  async adminOverview() {
    await this.prisma.businessOrder.updateMany({ where: { status: PaymentStatus.PENDING, expiresAt: { lte: new Date() } }, data: { status: PaymentStatus.EXPIRED } });
    const [plans, coupons, orders, expenses, commissions, referrals, refunds, waitlist, subscriptions] = await Promise.all([
      this.prisma.subscriptionPlan.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.businessCoupon.findMany({ include: { _count: { select: { redemptions: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.businessOrder.findMany({ include: { user: { select: { fullName: true, email: true } }, items: true }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.businessExpense.findMany({ orderBy: { incurredAt: 'desc' }, take: 100 }),
      this.prisma.teacherCommission.findMany({ include: { teacher: { include: { user: { select: { fullName: true } } } }, orderItem: { include: { order: { select: { invoiceNumber: true } } } }, coursePayment: { select: { invoiceNumber: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.referralReward.findMany({ include: { referrer: { select: { fullName: true, email: true } }, referredUser: { select: { fullName: true } }, order: { select: { invoiceNumber: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.businessRefundRequest.findMany({ include: { user: { select: { fullName: true, email: true } }, order: { select: { invoiceNumber: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.courseWaitlist.findMany({ include: { course: { select: { courseName: true, courseCode: true } }, user: { select: { fullName: true, email: true } } }, orderBy: { createdAt: 'asc' }, take: 200 }),
      this.prisma.userSubscription.findMany({ include: { user: { select: { fullName: true, email: true } }, plan: { select: { name: true, tier: true, interval: true } } }, orderBy: { endsAt: 'desc' }, take: 200 }),
    ]);
    const paidUsd = orders.filter((o) => o.status === PaymentStatus.PAID && o.currency === 'USD').reduce((sum, o) => sum + Number(o.amount), 0);
    const paidKhr = orders.filter((o) => o.status === PaymentStatus.PAID && o.currency === 'KHR').reduce((sum, o) => sum + Number(o.amount), 0);
    return { plans, coupons, orders, expenses, commissions, referrals, refunds, waitlist, subscriptions, summary: { paidUsd, paidKhr, pendingOrders: orders.filter((o) => o.status === PaymentStatus.PENDING).length, pendingRefunds: refunds.filter((r) => r.status === BusinessRecordStatus.PENDING).length } };
  }

  async teacherEarnings(userId: string) {
    const teacher = await this.prisma.teacher.findUnique({ where: { userId }, select: { id: true } });
    if (!teacher) throw new NotFoundException('Teacher profile was not found.');
    const [commissions, grouped] = await Promise.all([
      this.prisma.teacherCommission.findMany({
        where: { teacherId: teacher.id },
        include: {
          orderItem: { select: { title: true, order: { select: { invoiceNumber: true, paidAt: true } } } },
          coursePayment: { select: { invoiceNumber: true, paidAt: true, course: { select: { courseName: true } } } },
        },
        orderBy: { createdAt: 'desc' }, take: 200,
      }),
      this.prisma.teacherCommission.groupBy({ by: ['currency', 'status'], where: { teacherId: teacher.id }, _sum: { amount: true } }),
    ]);
    const totals: Record<string, { pending: number; approved: number; paid: number }> = {};
    for (const group of grouped) {
      const row = totals[group.currency] ||= { pending: 0, approved: 0, paid: 0 };
      const amount = Number(group._sum.amount || 0);
      if (group.status === BusinessRecordStatus.PENDING) row.pending = amount;
      if (group.status === BusinessRecordStatus.APPROVED) row.approved = amount;
      if (group.status === BusinessRecordStatus.PAID) row.paid = amount;
    }
    return { commissions, totals };
  }

  async savePlan(body: any, id?: string) {
    const name = String(body?.name || '').trim();
    const price = Number(body?.price);
    const days = Number(body?.durationDays);
    const discount = Number(body?.courseDiscount || 0);
    const interval = String(body?.interval || 'MONTHLY').toUpperCase();
    if (name.length < 2 || name.length > 100) throw new BadRequestException('Plan name must be 2 to 100 characters.');
    if (!Number.isFinite(price) || price <= 0 || price > 100000000) throw new BadRequestException('Enter a valid plan price.');
    if (!Number.isInteger(days) || days < 1 || days > 3660) throw new BadRequestException('Plan duration must be between 1 and 3660 days.');
    if (!['MONTHLY', 'YEARLY'].includes(interval)) throw new BadRequestException('Choose a monthly or yearly interval.');
    if (!Number.isFinite(discount) || discount < 0 || discount > 99) throw new BadRequestException('Plan discount must be from 0 to 99 percent.');
    const slug = String(body?.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).slice(0, 100);
    if (!slug) throw new BadRequestException('Plan slug is required.');
    const data = { name, slug, description: String(body?.description || '').trim() || null, tier: String(body?.tier || 'STUDENT').trim().toUpperCase().slice(0, 32), interval: interval as any, durationDays: days, price, currency: currency(body?.currency), courseDiscount: discount, active: body?.active !== false };
    return id ? this.prisma.subscriptionPlan.update({ where: { id }, data }) : this.prisma.subscriptionPlan.create({ data });
  }

  async saveCoupon(body: any, id?: string) {
    const code = String(body?.code || '').trim().toUpperCase();
    const type = String(body?.discountType || 'PERCENT').toUpperCase();
    const value = Number(body?.discountValue);
    const maximum = body?.maxRedemptions === '' || body?.maxRedemptions == null ? null : Number(body.maxRedemptions);
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new BadRequestException('Coupon code must use 3 to 40 letters, numbers, hyphens or underscores.');
    if (!['PERCENT', 'FIXED'].includes(type) || !Number.isFinite(value) || value <= 0 || (type === 'PERCENT' && value > 99.99)) throw new BadRequestException('Enter a valid coupon discount.');
    if (maximum !== null && (!Number.isInteger(maximum) || maximum < 1)) throw new BadRequestException('Maximum redemptions must be a positive whole number.');
    const startsAt = body?.startsAt ? new Date(body.startsAt) : null;
    const endsAt = body?.endsAt ? new Date(body.endsAt) : null;
    if ((startsAt && Number.isNaN(startsAt.getTime())) || (endsAt && Number.isNaN(endsAt.getTime())) || (startsAt && endsAt && endsAt <= startsAt)) throw new BadRequestException('Enter a valid coupon date range.');
    const data = { code, description: String(body?.description || '').trim() || null, discountType: type as DiscountType, discountValue: value, currency: currency(body?.currency), startsAt, endsAt, maxRedemptions: maximum, active: body?.active !== false, courseId: String(body?.courseId || '').trim() || null };
    return id ? this.prisma.businessCoupon.update({ where: { id }, data }) : this.prisma.businessCoupon.create({ data });
  }

  async saveExpense(body: any, id?: string) {
    const title = String(body?.title || '').trim();
    const category = String(body?.category || '').trim();
    const amount = Number(body?.amount);
    const incurredAt = body?.incurredAt ? new Date(body.incurredAt) : new Date();
    if (!title || title.length > 160 || !category || category.length > 80 || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new BadRequestException('Enter a title, category, and positive expense amount.');
    if (Number.isNaN(incurredAt.getTime())) throw new BadRequestException('Enter a valid expense date.');
    const data = { title, category, vendor: String(body?.vendor || '').trim() || null, amount, currency: currency(body?.currency), incurredAt, note: String(body?.note || '').trim() || null };
    return id ? this.prisma.businessExpense.update({ where: { id }, data }) : this.prisma.businessExpense.create({ data });
  }

  async deleteExpense(id: string) { await this.prisma.businessExpense.delete({ where: { id } }); return { deleted: true }; }

  async updateRecordStatus(kind: 'commission' | 'referral' | 'refund' | 'waitlist', id: string, status: string, adminNote?: string) {
    const allowed: Record<string, string[]> = { commission: ['APPROVED', 'PAID', 'REJECTED'], referral: ['APPROVED', 'PAID', 'REJECTED'], refund: ['APPROVED', 'REJECTED', 'COMPLETED'], waitlist: ['NOTIFIED', 'CANCELLED'] };
    const next = String(status || '').toUpperCase();
    if (!allowed[kind].includes(next)) throw new BadRequestException('Invalid status transition.');
    const validPrevious: Record<string, string[]> = { commission: next === 'APPROVED' || next === 'REJECTED' ? ['PENDING'] : ['APPROVED'], referral: next === 'APPROVED' || next === 'REJECTED' ? ['PENDING'] : ['APPROVED'], refund: next === 'APPROVED' || next === 'REJECTED' ? ['PENDING'] : ['APPROVED'], waitlist: next === 'NOTIFIED' ? ['WAITING'] : ['WAITING', 'NOTIFIED'] };
    if (kind === 'commission') {
      const row = await this.prisma.teacherCommission.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (!validPrevious[kind].includes(row.status)) throw new ConflictException('This commission has already been processed.');
      return this.prisma.teacherCommission.update({ where: { id }, data: { status: next as BusinessRecordStatus } });
    }
    if (kind === 'referral') {
      const row = await this.prisma.referralReward.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (!validPrevious[kind].includes(row.status)) throw new ConflictException('This referral reward has already been processed.');
      return this.prisma.referralReward.update({ where: { id }, data: { status: next as BusinessRecordStatus } });
    }
    if (kind === 'refund') {
      const row = await this.prisma.businessRefundRequest.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (!validPrevious[kind].includes(row.status)) throw new ConflictException('This refund request has already been processed.');
      return this.prisma.businessRefundRequest.update({ where: { id }, data: { status: next as BusinessRecordStatus, adminNote: String(adminNote || '').trim() || null } });
    }
    const row = await this.prisma.courseWaitlist.findUniqueOrThrow({ where: { id }, select: { status: true } });
    if (!validPrevious[kind].includes(row.status)) throw new ConflictException('This waitlist entry has already been processed.');
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.courseWaitlist.update({ where: { id }, data: { status: next as WaitlistStatus }, include: { course: { select: { courseName: true } } } });
      if (next === 'NOTIFIED') await tx.notification.create({ data: { userId: entry.userId, title: 'Course waitlist update', message: `A place may now be available in ${entry.course.courseName}. Open the course page to continue.` } });
      return entry;
    });
  }

  async deactivate(kind: 'plan' | 'coupon', id: string) {
    if (kind === 'plan') { await this.prisma.subscriptionPlan.update({ where: { id }, data: { active: false } }); return { active: false }; }
    await this.prisma.businessCoupon.update({ where: { id }, data: { active: false } });
    return { active: false };
  }
}
