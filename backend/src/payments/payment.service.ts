import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CoursePaymentPlan, PaymentStatus, UserStatus, VideoLessonStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { getCoursePricing } from '../common/course-pricing';
import { TelegramService } from '../telegram/telegram.service';
import { MailService } from '../auth/mail.service';
import { isCoursePaymentOpen } from '../common/course-availability';
import { assertCoursePrerequisitesCompleted } from '../courses/course-prerequisites';
import { BakongRuntimeConfig, BakongSettingsService } from './bakong-settings.service';

// The official NBC JavaScript KHQR SDK is CommonJS and does not ship TypeScript declarations.
const { BakongKHQR, khqrData, IndividualInfo } = require('bakong-khqr');

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly telegram: TelegramService, private readonly mail: MailService, private readonly bakong: BakongSettingsService) {}

  async isRegistrationPaymentRequired() {
    return (await this.bakong.resolve()).registrationPaymentRequired;
  }

  async createRegistrationPayment(userId: string) {
    const settings = await this.bakong.resolve();
    const amount = Number(settings.registrationFee);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('REGISTRATION_FEE must be a positive number.');
    const currencyName = this.normalizedCurrency(settings.registrationCurrency);
    const invoiceNumber = `REG-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const expiresAt = this.paymentExpiry(settings);
    const generated = this.generateKhqr({ amount, currencyName, invoiceNumber, expiresAt, purpose: 'Student registration', terminalLabel: 'Registration' }, settings);
    const payment = await this.prisma.registrationPayment.create({
      data: { userId, invoiceNumber, publicToken: randomUUID(), qrString: generated.qr, md5Hash: generated.md5, amount, currency: currencyName, expiresAt },
    });
    return this.toPublicPayment(payment);
  }

  async getRegistrationPayment(publicToken: string) {
    const payment = await this.expireRegistrationIfNeeded(publicToken);
    // Registration payments created before the KHQR length fix may contain a
    // malformed QR. Refresh only those pending records so a completed payment
    // is never invalidated by a routine page refresh.
    if (payment.status === PaymentStatus.PENDING && !this.isValidKhqr(payment.qrString)) {
      const settings = await this.bakong.resolve();
      const generated = this.generateKhqr({ amount: Number(payment.amount), currencyName: payment.currency, invoiceNumber: payment.invoiceNumber, expiresAt: payment.expiresAt, purpose: 'Student registration', terminalLabel: 'Registration' }, settings);
      const refreshed = await this.prisma.registrationPayment.update({ where: { id: payment.id }, data: { qrString: generated.qr, md5Hash: generated.md5 } });
      return this.toPublicPayment(refreshed);
    }
    return this.toPublicPayment(payment);
  }

  async checkRegistrationPayment(publicToken: string) {
    const payment = await this.expireRegistrationIfNeeded(publicToken);
    if (payment.status !== PaymentStatus.PENDING) return this.toPublicPayment(payment);
    const result = await this.checkBakong(payment.md5Hash);
    if (!result.enabled) return this.toPublicPayment(payment, { verification: 'not_configured', message: 'Bakong verification is not configured yet. Please contact admin support.' });
    if (result.rateLimited) return this.toPublicPayment(payment, { verification: 'rate_limited', message: result.message });
    if (result.unavailable) return this.toPublicPayment(payment, { verification: 'unavailable', message: result.message || 'Payment verification is temporarily unavailable. Please contact admin support.' });
    if (result.data) return this.confirmRegistrationPayment(payment, result.data, result.config);
    const message = result.message || 'Payment is still pending.';
    if (/failed/i.test(message)) {
      const failed = await this.prisma.registrationPayment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED } });
      return this.toPublicPayment(failed, { message });
    }
    return this.toPublicPayment(payment, { message });
  }

  async createCoursePayment(courseId: string, userId: string, refresh = false, requestedPlan = 'FULL') {
    const paymentPlan = String(requestedPlan || 'FULL').toUpperCase() as CoursePaymentPlan;
    if (![CoursePaymentPlan.FULL, CoursePaymentPlan.MONTHLY].includes(paymentPlan)) throw new BadRequestException('Choose a valid course payment plan.');
    const student = await this.prisma.student.findUniqueOrThrow({ where: { userId }, select: { id: true } });
    const course = await this.prisma.course.findFirst({ where: { id: courseId, status: 'ACTIVE' } });
    if (!course) throw new NotFoundException('This course is not available for purchase.');
    if (!isCoursePaymentOpen(course.endDate, course.paymentEnabled)) throw new ConflictException('Course payment is closed by the administrator or because this course has ended.');
    const currentEnrollment = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } } });
    if (paymentPlan === CoursePaymentPlan.FULL && currentEnrollment?.status === 'ACTIVE') throw new ConflictException('You have already purchased this course.');
    await assertCoursePrerequisitesCompleted(this.prisma, courseId, student.id);
    if (currentEnrollment?.status !== 'ACTIVE' && course.maxStudents) {
      const [enrolled, cartReservations, directReservations] = await Promise.all([
        this.prisma.enrollment.count({ where: { courseId, status: 'ACTIVE' } }),
        this.prisma.businessOrderItem.count({ where: { courseId, order: { status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } } }),
        this.prisma.coursePayment.count({ where: { courseId, studentId: { not: student.id }, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } }),
      ]);
      if (enrolled + cartReservations + directReservations >= course.maxStudents) {
        throw new ConflictException('This course is full. Join its waitlist for the next available place.');
      }
    }

    const pricing = getCoursePricing(course);
    const billingPeriod = paymentPlan === CoursePaymentPlan.MONTHLY ? this.currentBillingPeriod() : null;
    if (paymentPlan === CoursePaymentPlan.MONTHLY && (!course.monthlyPaymentEnabled || !course.monthlyPrice || Number(course.monthlyPrice) <= 0)) throw new BadRequestException('Monthly payment is not available for this course.');
    const amount = paymentPlan === CoursePaymentPlan.MONTHLY ? Number(course.monthlyPrice) : pricing.salePrice;
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('This course has an invalid price.');

    if (paymentPlan === CoursePaymentPlan.MONTHLY) {
      const paidThisPeriod = await this.prisma.coursePayment.findFirst({ where: { courseId, studentId: student.id, paymentPlan, billingPeriod, status: PaymentStatus.PAID } });
      if (paidThisPeriod) throw new ConflictException('Your monthly payment for this period is already completed.');
    }

    // Full-course payments have a nullable billing period, so a refreshed QR
    // can safely create a new row. Monthly payments are unique per course,
    // student and billing period; keep that row and refresh its QR instead of
    // creating a second row that would violate the compound unique index.
    if (refresh && paymentPlan !== CoursePaymentPlan.MONTHLY) await this.prisma.coursePayment.updateMany({ where: { courseId, studentId: student.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.EXPIRED } });

    const pendingPayment = await this.prisma.coursePayment.findFirst({ where: { courseId, studentId: student.id, paymentPlan, billingPeriod, status: PaymentStatus.PENDING }, include: { course: true, student: { select: { userId: true } } }, orderBy: { createdAt: 'desc' } });
    // Older payments can contain a malformed QR generated before the optional
    // KHQR fields were kept within the EMV two-digit length limit. Never reuse
    // one of those codes: create a fresh payment instead.
    const pendingMatchesCurrentPrice = pendingPayment && Math.abs(Number(pendingPayment.amount) - amount) < 0.0001;
    if (!refresh && pendingMatchesCurrentPrice && pendingPayment.expiresAt > new Date() && this.isValidKhqr(pendingPayment.qrString)) return this.toPublicCoursePayment(pendingPayment, { originalAmount: pricing.originalPrice, discountPercent: pricing.discountPercent, discountActive: pricing.discountActive });
    const currencyName = this.normalizedCurrency(course.currency);
    // KHQR additional-data bill numbers may be at most 25 characters.
    const compactCourseCode = course.courseCode.replace(/[^A-Za-z0-9]/g, '').slice(-6);
    const invoiceNumber = `CP-${compactCourseCode}-${Date.now().toString().slice(-8)}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const settings = await this.bakong.resolve();
    const expiresAt = this.paymentExpiry(settings);
    const generated = this.generateKhqr({ amount, currencyName, invoiceNumber, expiresAt, purpose: `Course ${course.courseName}`, terminalLabel: 'Course purchase' }, settings);
    const paymentData = { invoiceNumber, publicToken: randomUUID(), qrString: generated.qr, md5Hash: generated.md5, amount, currency: currencyName, paymentPlan, billingPeriod, expiresAt, status: PaymentStatus.PENDING, paidAt: null, transactionHash: null, fromAccountId: null, toAccountId: null };

    if (paymentPlan === CoursePaymentPlan.MONTHLY) {
      const existingMonthlyPayment = await this.prisma.coursePayment.findUnique({ where: { courseId_studentId_paymentPlan_billingPeriod: { courseId, studentId: student.id, paymentPlan, billingPeriod: billingPeriod as string } } });
      if (existingMonthlyPayment?.status === PaymentStatus.PAID) throw new ConflictException('Your monthly payment for this period is already completed.');
      if (existingMonthlyPayment) {
        const payment = await this.prisma.coursePayment.update({ where: { id: existingMonthlyPayment.id }, data: paymentData, include: { course: true, student: { select: { userId: true } } } });
        return this.toPublicCoursePayment(payment, { originalAmount: pricing.originalPrice, discountPercent: pricing.discountPercent, discountActive: pricing.discountActive, monthlyPrice: course.monthlyPrice?.toString() || null, monthlyPaymentEnabled: course.monthlyPaymentEnabled });
      }
    }

    if (pendingPayment) await this.prisma.coursePayment.update({ where: { id: pendingPayment.id }, data: { status: PaymentStatus.EXPIRED } });
    const payment = await this.prisma.coursePayment.create({
      data: { courseId, studentId: student.id, ...paymentData },
      include: { course: true, student: { select: { userId: true } } },
    });
    return this.toPublicCoursePayment(payment, { originalAmount: pricing.originalPrice, discountPercent: pricing.discountPercent, discountActive: pricing.discountActive, monthlyPrice: course.monthlyPrice?.toString() || null, monthlyPaymentEnabled: course.monthlyPaymentEnabled });
  }

  async getCoursePayment(publicToken: string, userId: string) {
    const payment = await this.expireCourseIfNeeded(publicToken, userId);
    return this.toPublicCoursePayment(payment);
  }

  async checkCoursePayment(publicToken: string, userId: string) {
    const payment = await this.expireCourseIfNeeded(publicToken, userId);
    if (payment.status !== PaymentStatus.PENDING) return this.toPublicCoursePayment(payment);
    const result = await this.checkBakong(payment.md5Hash);
    if (!result.enabled) return this.toPublicCoursePayment(payment, { verification: 'not_configured', message: 'Bakong verification is not configured yet. Please contact admin support.' });
    if (result.rateLimited) return this.toPublicCoursePayment(payment, { verification: 'rate_limited', message: result.message });
    if (result.unavailable) return this.toPublicCoursePayment(payment, { verification: 'unavailable', message: result.message || 'Payment verification is temporarily unavailable. Please contact admin support.' });
    if (result.data) return this.confirmCoursePayment(payment, result.data, result.config);
    const message = result.message || 'Payment is still pending.';
    if (/failed/i.test(message)) {
      const failed = await this.prisma.coursePayment.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED }, include: { course: true, student: { select: { userId: true } } } });
      return this.toPublicCoursePayment(failed, { message });
    }
    return this.toPublicCoursePayment(payment, { message });
  }

  async createBusinessOrder(userId: string, couponCode?: string, referralCode?: string) {
    const cart = await this.prisma.businessCartItem.findMany({ where: { userId }, include: { course: true, plan: true, template: true }, orderBy: { createdAt: 'asc' } });
    if (!cart.length) throw new BadRequestException('Your cart is empty.');
    if (cart.filter((entry) => entry.planId).length > 1) throw new BadRequestException('Only one subscription plan can be purchased in a checkout.');
    const pending = await this.prisma.businessOrder.findFirst({ where: { userId, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    if (pending) throw new ConflictException('You already have an unpaid invoice. Finish or wait for it to expire before creating another.');

    const settings = await this.bakong.resolve();
    const lines: Array<{ type: 'COURSE' | 'SUBSCRIPTION' | 'TEMPLATE'; courseId?: string; planId?: string; templateId?: string; title: string; amount: number; currency: string; teacherId?: string }> = [];
    const student = await this.prisma.student.findUnique({ where: { userId }, select: { id: true } });
    for (const entry of cart) {
      if ([entry.courseId, entry.planId, entry.templateId].filter(Boolean).length !== 1) throw new BadRequestException('Each cart item must contain exactly one product.');
      if (entry.course) {
        const course = entry.course;
        if (course.status !== 'ACTIVE' || !isCoursePaymentOpen(course.endDate, course.paymentEnabled)) throw new ConflictException(`${course.courseName} is not accepting payments.`);
        if (student) {
          const enrollment = await this.prisma.enrollment.findUnique({ where: { courseId_studentId: { courseId: course.id, studentId: student.id } }, select: { status: true } });
          if (enrollment?.status === 'ACTIVE') throw new ConflictException(`You already have access to ${course.courseName}.`);
        }
        await assertCoursePrerequisitesCompleted(this.prisma, course.id, student?.id);
        const pricing = getCoursePricing(course);
        const amount = Number(pricing.salePrice);
        if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(`${course.courseName} has an invalid price.`);
        const currency = this.normalizedCurrency(course.currency);
        if (course.maxStudents) {
          const [enrolled, reserved, directReservations] = await Promise.all([
            this.prisma.enrollment.count({ where: { courseId: course.id, status: 'ACTIVE' } }),
            this.prisma.businessOrderItem.count({ where: { courseId: course.id, order: { status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } } }),
            this.prisma.coursePayment.count({ where: { courseId: course.id, status: PaymentStatus.PENDING, expiresAt: { gt: new Date() } } }),
          ]);
          if (enrolled + reserved + directReservations >= course.maxStudents) throw new ConflictException(`${course.courseName} is full. Join its waitlist for the next available place.`);
        }
        lines.push({ type: 'COURSE', courseId: course.id, title: course.courseName, amount, currency, teacherId: course.teacherId });
      } else if (entry.template) {
        const template = entry.template;
        if (!template.published || !template.fileKey) throw new ConflictException(`${template.title} is no longer available.`);
        if (await this.prisma.templatePurchase.findUnique({ where: { userId_templateId: { userId, templateId: template.id } } })) throw new ConflictException(`You already own ${template.title}.`);
        const amount = Number(template.price);
        if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(`${template.title} has an invalid price.`);
        lines.push({ type: 'TEMPLATE', templateId: template.id, title: template.title, amount, currency: this.normalizedCurrency(template.currency) });
      } else if (entry.plan?.active) {
        const plan = entry.plan;
        const amount = Number(plan.price);
        if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException(`${plan.name} has an invalid price.`);
        lines.push({ type: 'SUBSCRIPTION', planId: plan.id, title: plan.name, amount, currency: this.normalizedCurrency(plan.currency) });
      } else {
        throw new ConflictException('A subscription in your cart is no longer available.');
      }
    }
    const currencies = new Set(lines.map((line) => line.currency));
    if (currencies.size !== 1) throw new BadRequestException('A cart can only contain items in one currency. Remove USD or KHR items so the currency matches.');
    const currency = lines[0].currency;
    const activeSubscriptions = await this.prisma.userSubscription.findMany({ where: { userId, status: 'PAID', startsAt: { lte: new Date() }, endsAt: { gt: new Date() } }, include: { plan: { select: { courseDiscount: true } } } });
    const membershipDiscount = Math.max(0, ...activeSubscriptions.map((subscription) => Number(subscription.plan.courseDiscount || 0)));
    if (membershipDiscount > 0) {
      for (const line of lines) if (line.type === 'COURSE') line.amount = Number((line.amount * (1 - membershipDiscount / 100)).toFixed(2));
    }
    const subtotal = Number(lines.reduce((sum, line) => sum + line.amount, 0).toFixed(2));
    let discountAmount = 0;
    let coupon: any = null;
    const normalizedCoupon = String(couponCode || '').trim().toUpperCase();
    if (normalizedCoupon) {
      coupon = await this.prisma.businessCoupon.findUnique({ where: { code: normalizedCoupon }, include: { _count: { select: { redemptions: true } } } });
      const now = new Date();
      if (!coupon?.active || (coupon.startsAt && coupon.startsAt > now) || (coupon.endsAt && coupon.endsAt <= now)) throw new BadRequestException('This coupon is not active.');
      if (coupon.maxRedemptions) {
        const pendingUses = await this.prisma.businessOrder.count({ where: { couponCode: coupon.code, status: PaymentStatus.PENDING, expiresAt: { gt: now } } });
        if (coupon._count.redemptions + pendingUses >= coupon.maxRedemptions) throw new BadRequestException('This coupon has reached its redemption limit.');
      }
      if (coupon.currency !== currency && coupon.discountType === 'FIXED') throw new BadRequestException(`This fixed discount is only valid for ${coupon.currency}.`);
      if (coupon.courseId && !lines.some((line) => line.courseId === coupon.courseId)) throw new BadRequestException('This coupon does not apply to items in your cart.');
      if (await this.prisma.couponRedemption.findUnique({ where: { couponId_userId: { couponId: coupon.id, userId } } })) throw new ConflictException('You already used this coupon.');
      const eligibleSubtotal = lines.filter((line) => !coupon.courseId || line.courseId === coupon.courseId).reduce((sum, line) => sum + line.amount, 0);
      const value = Number(coupon.discountValue);
      discountAmount = coupon.discountType === 'PERCENT' ? eligibleSubtotal * value / 100 : Math.min(eligibleSubtotal, value);
      discountAmount = Number(Math.min(subtotal, Math.max(0, discountAmount)).toFixed(2));
    }
    const amount = Number((subtotal - discountAmount).toFixed(2));
    if (amount <= 0) throw new BadRequestException('The final invoice amount must be greater than zero.');
    const couponEligibleLines = lines.filter((line) => !coupon?.courseId || line.courseId === coupon.courseId);
    const couponEligibleSubtotal = couponEligibleLines.reduce((sum, line) => sum + line.amount, 0);
    const normalizedReferral = String(referralCode || '').trim().toUpperCase();
    if (normalizedReferral) {
      const referral = await this.prisma.referralCode.findUnique({ where: { code: normalizedReferral } });
      if (!referral || referral.userId === userId) throw new BadRequestException('Enter a valid referral code from another user.');
      const student = await this.prisma.student.findUnique({ where: { userId }, select: { id: true } });
      const [previousOrder, previousCoursePayment] = await Promise.all([
        this.prisma.businessOrder.findFirst({ where: { userId, status: PaymentStatus.PAID }, select: { id: true } }),
        student ? this.prisma.coursePayment.findFirst({ where: { studentId: student.id, status: PaymentStatus.PAID }, select: { id: true } }) : Promise.resolve(null),
      ]);
      if (previousOrder || previousCoursePayment) throw new BadRequestException('Referral rewards are available on a learner’s first paid purchase only.');
    }
    const invoiceNumber = `CF-${Date.now().toString().slice(-9)}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const expiresAt = this.paymentExpiry(settings);
    const generated = this.generateKhqr({ amount, currencyName: currency, invoiceNumber, expiresAt, purpose: 'CampusFlow order', terminalLabel: 'Course checkout' }, settings);
    const order = await this.prisma.businessOrder.create({
      data: {
        userId, invoiceNumber, publicToken: randomUUID(), qrString: generated.qr, md5Hash: generated.md5,
        subtotal, discountAmount, amount, currency, expiresAt, referralCode: normalizedReferral || null,
        couponCode: coupon?.code || null,
        items: { create: lines.map((line) => {
          const lineCouponShare = couponEligibleSubtotal > 0 && couponEligibleLines.includes(line) ? discountAmount * line.amount / couponEligibleSubtotal : 0;
          const commissionBase = Math.max(0, line.amount - lineCouponShare);
          return { type: line.type, courseId: line.courseId, planId: line.planId, templateId: line.templateId, title: line.title, unitAmount: line.amount, currency: line.currency, teacherId: line.teacherId, commissionAmount: line.type === 'COURSE' ? Number((commissionBase * 0.1).toFixed(2)) : 0 };
        }) },
      }, include: { items: true },
    });
    return this.toPublicBusinessOrder(order);
  }

  async getBusinessOrder(publicToken: string, userId: string) {
    return this.toPublicBusinessOrder(await this.expireBusinessOrder(publicToken, userId));
  }

  async checkBusinessOrder(publicToken: string, userId: string) {
    const order = await this.expireBusinessOrder(publicToken, userId);
    if (order.status !== PaymentStatus.PENDING) return this.toPublicBusinessOrder(order);
    const result = await this.checkBakong(order.md5Hash);
    if (!result.enabled) return this.toPublicBusinessOrder(order, { verification: 'not_configured', message: 'Bakong verification is not configured yet. Please contact admin support.' });
    if (result.rateLimited) return this.toPublicBusinessOrder(order, { verification: 'rate_limited', message: result.message });
    if (result.unavailable) return this.toPublicBusinessOrder(order, { verification: 'unavailable', message: result.message || 'Payment verification is temporarily unavailable. Please contact admin support.' });
    if (result.data) return this.confirmBusinessOrder(order, result.data, result.config);
    const message = result.message || 'Payment is still pending.';
    if (/failed/i.test(message)) {
      const failed = await this.prisma.businessOrder.update({ where: { id: order.id }, data: { status: PaymentStatus.FAILED }, include: { items: true } });
      return this.toPublicBusinessOrder(failed, { message });
    }
    return this.toPublicBusinessOrder(order, { message });
  }

  async createVideoLessonPayment(videoLessonId: string, userId: string, refresh = false) {
    const student = await this.prisma.student.findUniqueOrThrow({ where: { userId }, select: { id: true } });
    const lesson = await this.prisma.videoLesson.findFirst({ where: { id: videoLessonId, status: VideoLessonStatus.PUBLISHED } });
    if (!lesson) throw new NotFoundException('This video lesson is not available for purchase.');
    const amount = Number(lesson.price);
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('This video lesson has an invalid price.');
    const existing = await this.prisma.videoLessonPurchase.findUnique({ where: { videoLessonId_studentId: { videoLessonId, studentId: student.id } }, include: { videoLesson: true } });
    if (existing?.status === PaymentStatus.PAID) throw new ConflictException('You have already purchased this video lesson.');
    if (!refresh && existing?.status === PaymentStatus.PENDING && existing.expiresAt > new Date() && this.isValidKhqr(existing.qrString)) return this.toPublicVideoLessonPayment(existing);

    const currencyName = this.normalizedCurrency(lesson.currency);
    const compactLessonId = lesson.id.replace(/[^A-Za-z0-9]/g, '').slice(-6);
    const invoiceNumber = `VL-${compactLessonId}-${Date.now().toString().slice(-8)}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const settings = await this.bakong.resolve();
    const expiresAt = this.paymentExpiry(settings);
    const generated = this.generateKhqr({ amount, currencyName, invoiceNumber, expiresAt, purpose: `Video lesson ${lesson.title}`, terminalLabel: 'Video lesson' }, settings);
    const paymentData = { invoiceNumber, publicToken: randomUUID(), qrString: generated.qr, md5Hash: generated.md5, amount, currency: currencyName, expiresAt, status: PaymentStatus.PENDING, paidAt: null, transactionHash: null, fromAccountId: null, toAccountId: null };
    const payment = existing
      ? await this.prisma.videoLessonPurchase.update({ where: { id: existing.id }, data: paymentData, include: { videoLesson: true } })
      : await this.prisma.videoLessonPurchase.create({ data: { videoLessonId, studentId: student.id, ...paymentData }, include: { videoLesson: true } });
    return this.toPublicVideoLessonPayment(payment);
  }

  async getVideoLessonPayment(publicToken: string, userId: string) {
    return this.toPublicVideoLessonPayment(await this.expireVideoLessonIfNeeded(publicToken, userId));
  }

  async checkVideoLessonPayment(publicToken: string, userId: string) {
    const payment = await this.expireVideoLessonIfNeeded(publicToken, userId);
    if (payment.status !== PaymentStatus.PENDING) return this.toPublicVideoLessonPayment(payment);
    const result = await this.checkBakong(payment.md5Hash);
    if (!result.enabled) return this.toPublicVideoLessonPayment(payment, { verification: 'not_configured', message: 'Bakong verification is not configured yet. Please contact admin support.' });
    if (result.rateLimited) return this.toPublicVideoLessonPayment(payment, { verification: 'rate_limited', message: result.message });
    if (result.unavailable) return this.toPublicVideoLessonPayment(payment, { verification: 'unavailable', message: result.message || 'Payment verification is temporarily unavailable. Please contact admin support.' });
    if (result.data) return this.confirmVideoLessonPayment(payment, result.data, result.config);
    const message = result.message || 'Payment is still pending.';
    if (/failed/i.test(message)) {
      const failed = await this.prisma.videoLessonPurchase.update({ where: { id: payment.id }, data: { status: PaymentStatus.FAILED }, include: { videoLesson: true } });
      return this.toPublicVideoLessonPayment(failed, { message });
    }
    return this.toPublicVideoLessonPayment(payment, { message });
  }

  private generateKhqr(input: { amount: number; currencyName: string; invoiceNumber: string; expiresAt: Date; purpose: string; terminalLabel: string }, settings: BakongRuntimeConfig) {
    const accountId = settings.accountId;
    if (!accountId) throw new ServiceUnavailableException('KHQR payment is not configured. Please contact admin support.');
    const currency = input.currencyName === 'KHR' ? khqrData.currency.khr : input.currencyName === 'USD' ? khqrData.currency.usd : null;
    if (!currency) throw new BadRequestException('Course currency must be USD or KHR.');
    const merchantName = (settings.merchantName || settings.bakongMerchantName || 'CampusFlow').slice(0, 25);
    const merchantCity = (settings.merchantCity || settings.bakongMerchantCity || 'Phnom Penh').slice(0, 15);
    const alternateMerchantCity = (settings.bakongMerchantCityKm || 'ភ្នំពេញ').trim().slice(0, 15);
    const storeLabel = (settings.storeLabel || 'CampusFlow').slice(0, 25);
    const mobileNumber = settings.merchantPhone || undefined;
    const alternateName = (settings.bakongMerchantNameKm || merchantName).slice(0, 25);
    const info = new IndividualInfo(accountId, merchantName, merchantCity, {
      currency,
      amount: input.amount,
      billNumber: input.invoiceNumber,
      mobileNumber,
      storeLabel,
      terminalLabel: input.terminalLabel.slice(0, 25),
      // The SDK encodes the complete additional-data value with a two-digit
      // length. Adding the course purpose can push that value over 99 chars
      // and produce a QR that scans as invalid. The invoice already identifies
      // the payment, so leave this optional field out.
      expirationTimestamp: input.expiresAt.getTime(),
      languagePreference: 'km',
      merchantNameAlternateLanguage: alternateName,
      // Keep the optional alternate city within the KHQR two-digit subtag
      // limit and allow production to override it with a valid Khmer value.
      merchantCityAlternateLanguage: alternateMerchantCity,
    });
    const generated = new BakongKHQR().generateIndividual(info);
    if (generated?.status?.code !== 0 || !generated?.data?.qr || !generated?.data?.md5) throw new BadRequestException(generated?.status?.message || 'Unable to generate KHQR payment code.');
    if (!this.isValidKhqr(generated.data.qr)) throw new BadRequestException('The generated KHQR is invalid. Please check the Bakong account configuration.');
    return { qr: generated.data.qr, md5: generated.data.md5 };
  }

  private isValidKhqr(qrString: string) {
    try {
      return Boolean(qrString && BakongKHQR.verify(qrString)?.isValid);
    } catch {
      return false;
    }
  }

  private async checkBakong(md5: string): Promise<{ enabled: boolean; unavailable?: boolean; rateLimited?: boolean; data?: any; message?: string; config: BakongRuntimeConfig }> {
    const settings = await this.bakong.resolve();
    const enabled = settings.apiEnabled;
    const accessToken = settings.apiToken;
    if (!enabled || !accessToken) return { enabled: false, config: settings };
    const apiUrl = settings.apiUrl.replace(/\/$/, '');
    const timeoutMs = Math.min(Math.max(Number(this.config.get<string>('BAKONG_CHECK_TIMEOUT_MS', '8000')), 3000), 15000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${apiUrl}/v1/check_transaction_by_md5`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ md5 }), signal: controller.signal });
      const result: any = await response.json();
      const message = String(result.responseMessage || '');
      if (response.status === 429 || result.errorCode === 17 || /daily request limit|request limit.*exceeded/i.test(message)) {
        return { enabled: true, rateLimited: true, message: 'Bakong verification has reached its daily request limit. Please try again tomorrow or contact admin support to configure a fresh Bakong API token.', config: settings };
      }
      if (response.status === 401 || response.status === 403 || result.errorCode === 6 || /unauthorized|invalid token|token.*invalid|not yet requested for token/i.test(message)) {
        return { enabled: true, unavailable: true, message: 'Bakong verification is not authorized. Update BAKONG_API_TOKEN on the server or in Bakong settings, then try again.', config: settings };
      }
      if (result.responseCode === 0 && result.data) return { enabled: true, data: result.data, config: settings };
      return { enabled: true, message: message || 'Payment is still pending.', config: settings };
    } catch (error) {
      this.logger.warn(`Bakong payment check failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { enabled: true, unavailable: true, config: settings };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async confirmRegistrationPayment(payment: any, transaction: any, settings: BakongRuntimeConfig) {
    const validation = this.validateBakongTransaction(payment, transaction, settings);
    if (validation.configurationError) return this.toPublicPayment(payment, { verification: 'not_configured', message: 'Bakong merchant verification is not configured. Please contact admin support.' });
    if (!validation.valid) {
      this.logger.warn(`Rejected registration payment ${payment.invoiceNumber}: ${validation.reason}`);
      const result = await this.prisma.registrationPayment.updateMany({ where: { id: payment.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
      const failed = result.count ? await this.prisma.registrationPayment.findUniqueOrThrow({ where: { id: payment.id } }) : await this.prisma.registrationPayment.findUniqueOrThrow({ where: { id: payment.id } });
      return this.toPublicPayment(failed, { message: 'Payment details did not match this registration invoice.' });
    }
    const transactionHash = validation.transactionHash;
    if (!transactionHash) throw new BadRequestException('Bakong returned an invalid transaction hash.');

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.registrationPayment.findUnique({ where: { id: payment.id } });
        if (!current) throw new NotFoundException('Registration payment was not found.');
        if (current.status !== PaymentStatus.PENDING) return { payment: current, newlyPaid: false };
        await tx.paymentTransaction.create({ data: { transactionHash, paymentType: 'REGISTRATION', paymentId: current.id } });
        const updated = await tx.registrationPayment.update({ where: { id: current.id }, data: { status: PaymentStatus.PAID, paidAt: new Date(), transactionHash, fromAccountId: validation.fromAccountId, toAccountId: validation.toAccountId } });
        await tx.user.update({ where: { id: current.userId }, data: { status: UserStatus.ACTIVE } });
        await tx.profile.updateMany({ where: { userId: current.userId }, data: { accountStatus: UserStatus.ACTIVE } });
        return { payment: updated, newlyPaid: true };
      });
      if (!result.newlyPaid) return this.toPublicPayment(result.payment);
      this.logger.log(`Confirmed registration payment ${result.payment.invoiceNumber} (hash …${transactionHash.slice(-8)})`);
      void this.notifyRegistrationPayment(result.payment);
      return this.toPublicPayment(result.payment, { message: 'Payment confirmed. Your account is now active.' });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) throw new ConflictException('This Bakong transaction has already been used.');
      throw error;
    }
  }

  private async confirmCoursePayment(payment: any, transaction: any, settings: BakongRuntimeConfig) {
    const validation = this.validateBakongTransaction(payment, transaction, settings);
    if (validation.configurationError) return this.toPublicCoursePayment(payment, { verification: 'not_configured', message: 'Bakong merchant verification is not configured. Please contact admin support.' });
    if (!validation.valid) {
      this.logger.warn(`Rejected course payment ${payment.invoiceNumber}: ${validation.reason}`);
      const result = await this.prisma.coursePayment.updateMany({ where: { id: payment.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
      const failed = await this.prisma.coursePayment.findUniqueOrThrow({ where: { id: payment.id }, include: { course: true, student: { select: { userId: true } } } });
      return this.toPublicCoursePayment(failed, { message: 'Payment details did not match this course invoice.' });
    }
    const transactionHash = validation.transactionHash;
    if (!transactionHash) throw new BadRequestException('Bakong returned an invalid transaction hash.');

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.coursePayment.findUnique({ where: { id: payment.id }, include: { course: true, student: { select: { userId: true } } } });
        if (!current) throw new NotFoundException('Course payment was not found.');
        if (current.status !== PaymentStatus.PENDING) return { payment: current, newlyPaid: false };
        await tx.paymentTransaction.create({ data: { transactionHash, paymentType: 'COURSE', paymentId: current.id } });
        const updated = await tx.coursePayment.update({ where: { id: current.id }, data: { status: PaymentStatus.PAID, paidAt: new Date(), transactionHash, fromAccountId: validation.fromAccountId, toAccountId: validation.toAccountId }, include: { course: true, student: { select: { userId: true } } } });
        await tx.enrollment.upsert({ where: { courseId_studentId: { courseId: updated.courseId, studentId: updated.studentId } }, update: { status: 'ACTIVE', enrollmentDate: new Date() }, create: { courseId: updated.courseId, studentId: updated.studentId, status: 'ACTIVE' } });
        await tx.teacherCommission.create({ data: { teacherId: updated.course.teacherId, coursePaymentId: updated.id, amount: Number((Number(updated.amount) * 0.1).toFixed(2)), currency: updated.currency, rate: 10 } });
        return { payment: updated, newlyPaid: true };
      });
      if (!result.newlyPaid) return this.toPublicCoursePayment(result.payment);
      this.logger.log(`Confirmed course payment ${result.payment.invoiceNumber} (hash …${transactionHash.slice(-8)})`);
      void this.notifyCoursePayment(result.payment);
      return this.toPublicCoursePayment(result.payment, { message: 'Payment confirmed. The course is now unlocked.', enrolled: true });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) throw new ConflictException('This Bakong transaction has already been used.');
      throw error;
    }
  }

  private async confirmBusinessOrder(order: any, transaction: any, settings: BakongRuntimeConfig) {
    const validation = this.validateBakongTransaction(order, transaction, settings);
    if (validation.configurationError) return this.toPublicBusinessOrder(order, { verification: 'not_configured', message: 'Bakong merchant verification is not configured. Please contact admin support.' });
    if (!validation.valid) {
      this.logger.warn(`Rejected business order ${order.invoiceNumber}: ${validation.reason}`);
      await this.prisma.businessOrder.updateMany({ where: { id: order.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
      const failed = await this.prisma.businessOrder.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
      return this.toPublicBusinessOrder(failed, { message: 'Payment details did not match this invoice.' });
    }
    const transactionHash = validation.transactionHash;
    if (!transactionHash) throw new BadRequestException('Bakong returned an invalid transaction hash.');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.businessOrder.findUnique({ where: { id: order.id }, include: { items: { include: { plan: true } } } });
        if (!current) throw new NotFoundException('Business invoice was not found.');
        if (current.status !== PaymentStatus.PENDING) return { order: current, newlyPaid: false };
        await tx.paymentTransaction.create({ data: { transactionHash, paymentType: 'BUSINESS_ORDER', paymentId: current.id } });
        const paid = await tx.businessOrder.update({ where: { id: current.id }, data: { status: PaymentStatus.PAID, paidAt: new Date(), transactionHash, fromAccountId: validation.fromAccountId, toAccountId: validation.toAccountId }, include: { items: { include: { plan: true } } } });
        let student = await tx.student.findUnique({ where: { userId: current.userId } });
        if (paid.items.some((item) => item.type === 'COURSE') && !student) {
          student = await tx.student.create({ data: { userId: current.userId, studentCode: `STU-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}` } });
        }
        for (const item of paid.items) {
          if (item.type === 'TEMPLATE' && item.templateId) {
            await tx.templatePurchase.upsert({ where: { userId_templateId: { userId: current.userId, templateId: item.templateId } }, update: {}, create: { userId: current.userId, templateId: item.templateId, orderId: current.id } });
          }
          if (item.type === 'COURSE' && item.courseId && student) {
            await tx.enrollment.upsert({ where: { courseId_studentId: { courseId: item.courseId, studentId: student.id } }, update: { status: 'ACTIVE', enrollmentDate: new Date() }, create: { courseId: item.courseId, studentId: student.id, status: 'ACTIVE' } });
            if (item.teacherId) await tx.teacherCommission.create({ data: { teacherId: item.teacherId, orderItemId: item.id, amount: item.commissionAmount, currency: item.currency, rate: item.commissionRate } });
          }
          if (item.type === 'SUBSCRIPTION' && item.planId && item.plan) {
            const active = await tx.userSubscription.findFirst({ where: { userId: current.userId, status: 'PAID', endsAt: { gt: new Date() } }, orderBy: { endsAt: 'desc' } });
            const startsAt = active && active.endsAt > new Date() ? active.endsAt : new Date();
            const endsAt = new Date(startsAt.getTime() + item.plan.durationDays * 86400000);
            await tx.userSubscription.create({ data: { userId: current.userId, planId: item.planId, startsAt, endsAt, status: 'PAID' } });
          }
        }
        if (current.couponCode) {
          const coupon = await tx.businessCoupon.findUnique({ where: { code: current.couponCode } });
          if (coupon && !await tx.couponRedemption.findUnique({ where: { couponId_userId: { couponId: coupon.id, userId: current.userId } } })) {
            // Honor a paid invoice even if a concurrent checkout crossed the advertised limit.
            await tx.couponRedemption.create({ data: { couponId: coupon.id, userId: current.userId, orderId: current.id, amount: current.discountAmount } });
          }
        }
        if (current.referralCode) {
          const referral = await tx.referralCode.findUnique({ where: { code: current.referralCode } });
          if (referral && referral.userId !== current.userId) {
            await tx.referralReward.create({ data: { referrerId: referral.userId, referredUserId: current.userId, orderId: current.id, amount: Number((Number(current.amount) * 0.05).toFixed(2)), currency: current.currency } });
          }
        }
        await tx.businessCartItem.deleteMany({ where: { userId: current.userId } });
        return { order: paid, newlyPaid: true };
      }, { isolationLevel: 'Serializable' });
      if (!result.newlyPaid) return this.toPublicBusinessOrder(result.order);
      this.logger.log(`Confirmed business invoice ${result.order.invoiceNumber} (hash …${transactionHash.slice(-8)})`);
      return this.toPublicBusinessOrder(result.order, { message: 'Payment confirmed. Your order is complete.' });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) throw new ConflictException('This Bakong transaction or coupon redemption has already been used.');
      throw error;
    }
  }

  private async confirmVideoLessonPayment(payment: any, transaction: any, settings: BakongRuntimeConfig) {
    const validation = this.validateBakongTransaction(payment, transaction, settings);
    if (validation.configurationError) return this.toPublicVideoLessonPayment(payment, { verification: 'not_configured', message: 'Bakong merchant verification is not configured. Please contact admin support.' });
    if (!validation.valid) {
      this.logger.warn(`Rejected video lesson payment ${payment.invoiceNumber}: ${validation.reason}`);
      const result = await this.prisma.videoLessonPurchase.updateMany({ where: { id: payment.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
      const failed = await this.prisma.videoLessonPurchase.findUniqueOrThrow({ where: { id: payment.id }, include: { videoLesson: true } });
      return this.toPublicVideoLessonPayment(failed, { message: 'Payment details did not match this video lesson invoice.' });
    }
    const transactionHash = validation.transactionHash;
    if (!transactionHash) throw new BadRequestException('Bakong returned an invalid transaction hash.');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const current = await tx.videoLessonPurchase.findUnique({ where: { id: payment.id }, include: { videoLesson: true } });
        if (!current) throw new NotFoundException('Video lesson payment was not found.');
        if (current.status !== PaymentStatus.PENDING) return { payment: current, newlyPaid: false };
        await tx.paymentTransaction.create({ data: { transactionHash, paymentType: 'VIDEO_LESSON', paymentId: current.id } });
        const updated = await tx.videoLessonPurchase.update({ where: { id: current.id }, data: { status: PaymentStatus.PAID, paidAt: new Date(), transactionHash, fromAccountId: validation.fromAccountId, toAccountId: validation.toAccountId }, include: { videoLesson: true } });
        return { payment: updated, newlyPaid: true };
      });
      if (!result.newlyPaid) return this.toPublicVideoLessonPayment(result.payment);
      this.logger.log(`Confirmed video lesson payment ${result.payment.invoiceNumber} (hash …${transactionHash.slice(-8)})`);
      return this.toPublicVideoLessonPayment(result.payment, { message: 'Payment confirmed. The video lesson is now unlocked.' });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) throw new ConflictException('This Bakong transaction has already been used.');
      throw error;
    }
  }

  private validateBakongTransaction(payment: any, transaction: any, settings: BakongRuntimeConfig) {
    const configuredAccount = String(settings.accountId || '').trim();
    if (!configuredAccount) return { valid: false, configurationError: true, reason: 'BAKONG_ACCOUNT_ID is not configured.' };

    const transactionHash = String(transaction?.hash || '').trim();
    const fromAccountId = String(transaction?.fromAccountId || '').trim();
    const toAccountId = String(transaction?.toAccountId || '').trim();
    const receivedAmount = this.normalizedAmount(transaction?.amount);
    const expectedAmount = this.normalizedAmount(payment.amount);
    const receivedCurrency = String(transaction?.currency || '').trim().toUpperCase();
    const expectedCurrency = String(payment.currency || '').trim().toUpperCase();
    const reasons: string[] = [];

    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{15,254}$/.test(transactionHash)) reasons.push('invalid transaction hash');
    if (!fromAccountId) reasons.push('missing sender account');
    if (!toAccountId || toAccountId.toLowerCase() !== configuredAccount.toLowerCase()) reasons.push('merchant account mismatch');
    if (!receivedAmount || !expectedAmount || receivedAmount !== expectedAmount) reasons.push('amount mismatch');
    if (!receivedCurrency || receivedCurrency !== expectedCurrency) reasons.push('currency mismatch');
    return { valid: reasons.length === 0, configurationError: false, reason: reasons.join(', ') || undefined, transactionHash, fromAccountId, toAccountId };
  }

  private normalizedAmount(value: unknown) {
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount.toFixed(2) : null;
  }

  private isUniqueConstraintError(error: unknown) {
    return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'P2002');
  }

  private async notifyRegistrationPayment(paid: any) {
    try {
      const customer = await this.prisma.user.findUnique({ where: { id: paid.userId }, select: { fullName: true, email: true } });
      await this.telegram.sendPaymentReport({ type: 'Student registration', invoiceNumber: paid.invoiceNumber, amount: paid.amount.toString(), currency: paid.currency, paidAt: paid.paidAt, customerName: customer?.fullName, customerEmail: customer?.email, transactionHash: paid.transactionHash });
    } catch (error) {
      this.logger.warn(`Registration payment notification could not be sent for ${paid.invoiceNumber}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async notifyCoursePayment(paid: any) {
    try {
      const customer = await this.prisma.student.findUnique({ where: { id: paid.studentId }, include: { user: { select: { fullName: true, email: true } } } });
      const tasks: Promise<unknown>[] = [this.telegram.sendPaymentReport({ type: 'Course purchase', invoiceNumber: paid.invoiceNumber, amount: paid.amount.toString(), currency: paid.currency, paymentPlan: paid.paymentPlan, billingPeriod: paid.billingPeriod, paidAt: paid.paidAt, courseName: paid.course?.courseName, customerName: customer?.user.fullName, customerEmail: customer?.user.email, transactionHash: paid.transactionHash })];
      if (customer?.user.email) tasks.push(this.mail.sendCoursePaymentConfirmation(customer.user.email, customer.user.fullName, { invoiceNumber: paid.invoiceNumber, courseName: paid.course?.courseName, amount: paid.amount.toString(), currency: paid.currency, paymentPlan: paid.paymentPlan, billingPeriod: paid.billingPeriod, paidAt: paid.paidAt }));
      const results = await Promise.allSettled(tasks);
      results.filter((result): result is PromiseRejectedResult => result.status === 'rejected').forEach((result) => this.logger.warn(`Course payment notification could not be sent for ${paid.invoiceNumber}: ${result.reason?.message || result.reason || 'unknown error'}`));
    } catch (error) {
      this.logger.warn(`Course payment notification could not be prepared for ${paid.invoiceNumber}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private paymentExpiry(settings: BakongRuntimeConfig) {
    const expirationMinutes = Math.min(Math.max(Number(settings.paymentQrExpiresMinutes), 1), 10);
    return new Date(Date.now() + expirationMinutes * 60 * 1000);
  }

  private currentBillingPeriod() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh', year: 'numeric', month: '2-digit' }).format(new Date());
  }

  private normalizedCurrency(value: string | undefined) {
    const currency = String(value || 'USD').toUpperCase();
    if (!['USD', 'KHR'].includes(currency)) throw new BadRequestException('Currency must be USD or KHR.');
    return currency;
  }

  private async expireRegistrationIfNeeded(publicToken: string) {
    const payment = await this.prisma.registrationPayment.findUnique({ where: { publicToken } });
    if (!payment) throw new NotFoundException('Registration payment was not found.');
    if (payment.status === PaymentStatus.PENDING && payment.expiresAt <= new Date()) return this.prisma.registrationPayment.update({ where: { id: payment.id }, data: { status: PaymentStatus.EXPIRED } });
    return payment;
  }

  private async expireCourseIfNeeded(publicToken: string, userId: string) {
    const payment = await this.prisma.coursePayment.findUnique({ where: { publicToken }, include: { course: true, student: { select: { userId: true } } } });
    if (!payment) throw new NotFoundException('Course payment was not found.');
    if (payment.student.userId !== userId) throw new ForbiddenException('You can only view your own course payment.');
    if (payment.status === PaymentStatus.PENDING && payment.expiresAt <= new Date()) return this.prisma.coursePayment.update({ where: { id: payment.id }, data: { status: PaymentStatus.EXPIRED }, include: { course: true, student: { select: { userId: true } } } });
    return payment;
  }

  private async expireVideoLessonIfNeeded(publicToken: string, userId: string) {
    const payment = await this.prisma.videoLessonPurchase.findUnique({ where: { publicToken }, include: { videoLesson: true, student: { select: { userId: true } } } });
    if (!payment) throw new NotFoundException('Video lesson payment was not found.');
    if (payment.student.userId !== userId) throw new ForbiddenException('You can only view your own video lesson payment.');
    if (payment.status === PaymentStatus.PENDING && payment.expiresAt <= new Date()) return this.prisma.videoLessonPurchase.update({ where: { id: payment.id }, data: { status: PaymentStatus.EXPIRED }, include: { videoLesson: true, student: { select: { userId: true } } } });
    return payment;
  }

  private async expireBusinessOrder(publicToken: string, userId: string) {
    const order = await this.prisma.businessOrder.findUnique({ where: { publicToken }, include: { items: true } });
    if (!order) throw new NotFoundException('Business invoice was not found.');
    if (order.userId !== userId) throw new ForbiddenException('You can only view your own invoice.');
    if (order.status === PaymentStatus.PENDING && order.expiresAt <= new Date()) return this.prisma.businessOrder.update({ where: { id: order.id }, data: { status: PaymentStatus.EXPIRED }, include: { items: true } });
    return order;
  }

  private toPublicPayment(payment: any, extra: Record<string, unknown> = {}) {
    return { id: payment.id, publicToken: payment.publicToken, invoiceNumber: payment.invoiceNumber, qrString: payment.qrString, amount: payment.amount.toString(), currency: payment.currency, status: payment.status, expiresAt: payment.expiresAt, paidAt: payment.paidAt, provider: 'KHQR', ...extra };
  }

  private toPublicCoursePayment(payment: any, extra: Record<string, unknown> = {}) {
    const pricing = payment.course ? getCoursePricing(payment.course) : null;
    return { ...this.toPublicPayment(payment, extra), courseId: payment.courseId, courseName: payment.course?.courseName, courseCode: payment.course?.courseCode, paymentPlan: payment.paymentPlan || CoursePaymentPlan.FULL, billingPeriod: payment.billingPeriod || null, monthlyPaymentEnabled: payment.course?.monthlyPaymentEnabled ?? false, monthlyPrice: payment.course?.monthlyPrice?.toString() || null, fullCourseAmount: pricing?.salePrice?.toString() || null, paymentOpen: isCoursePaymentOpen(payment.course?.endDate, payment.course?.paymentEnabled) };
  }

  private toPublicBusinessOrder(order: any, extra: Record<string, unknown> = {}) {
    return {
      id: order.id,
      publicToken: order.publicToken,
      invoiceNumber: order.invoiceNumber,
      qrString: order.qrString,
      subtotal: order.subtotal?.toString(),
      discountAmount: order.discountAmount?.toString(),
      amount: order.amount?.toString(),
      currency: order.currency,
      status: order.status,
      expiresAt: order.expiresAt,
      paidAt: order.paidAt,
      provider: 'KHQR',
      items: (order.items || []).map((item: any) => ({ type: item.type, title: item.title, amount: item.unitAmount?.toString(), currency: item.currency })),
      ...extra,
    };
  }

  private toPublicVideoLessonPayment(payment: any, extra: Record<string, unknown> = {}) {
    return { ...this.toPublicPayment(payment, extra), videoLessonId: payment.videoLessonId, courseName: payment.videoLesson?.title, videoLessonTitle: payment.videoLesson?.title, paymentPlan: CoursePaymentPlan.FULL, monthlyPaymentEnabled: false, fullCourseAmount: payment.amount?.toString?.() || String(payment.amount), paymentOpen: true };
  }
}
