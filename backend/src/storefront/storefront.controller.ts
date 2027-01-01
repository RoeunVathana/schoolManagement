import { BadRequestException, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getCoursePricing } from '../common/course-pricing';
import { PaymentService } from '../payments/payment.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CacheService } from '../cache/cache.service';
import { isCoursePaymentOpen } from '../common/course-availability';

@Controller('storefront')
export class StorefrontController {
  constructor(private readonly prisma: PrismaService, private readonly payments: PaymentService, private readonly cache: CacheService) {}

  private withPricing(course: any) {
    const pricing = getCoursePricing(course);
    return { ...course, ...pricing, paymentOpen: isCoursePaymentOpen(course.endDate, course.paymentEnabled) };
  }

  @Get('course-filters')
  async courseFilters() {
    return this.cache.remember('cache:storefront:course-filters', 300, async () => {
      const combinations = await this.prisma.course.groupBy({ by: ['category', 'level'], where: { status: 'ACTIVE' } });
      return {
        categories: [...new Set(combinations.map((item) => item.category).filter(Boolean))].sort(),
        levels: [...new Set(combinations.map((item) => item.level).filter(Boolean))].sort(),
      };
    });
  }

  @Get('courses')
  async listCourses(@Query('search') search?: string, @Query('category') category?: string, @Query('level') level?: string) {
    const term = search?.trim() || '';
    const categoryFilter = category?.trim() || '';
    const levelFilter = level?.trim() || '';
    if (term.length > 120 || categoryFilter.length > 100 || levelFilter.length > 100) throw new BadRequestException('Search filters are too long.');
    return this.cache.remember(`cache:storefront:courses:${JSON.stringify([term.toLowerCase(), categoryFilter.toLowerCase(), levelFilter.toLowerCase()])}`, 30, async () => {
      // DEV NOTE: Both search branches are parameterized. The full text index
      // handles words; substring matching keeps partial codes and Khmer usable.
      const matchingIds = term ? (await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT c.id FROM courses c
        WHERE c.status = 'ACTIVE'
          AND (${categoryFilter} = '' OR c.category = ${categoryFilter})
          AND (${levelFilter} = '' OR c.level = ${levelFilter})
          AND (
            to_tsvector('simple', coalesce(c."courseName", '') || ' ' || coalesce(c."courseCode", '') || ' ' || coalesce(c.description, '') || ' ' || coalesce(c.category, '') || ' ' || coalesce(c.tags, '')) @@ plainto_tsquery('simple', ${term})
            OR strpos(lower(concat_ws(' ', c."courseName", c."courseCode", c.description, c.category, c.tags)), lower(${term})) > 0
          )
        ORDER BY ts_rank(to_tsvector('simple', coalesce(c."courseName", '') || ' ' || coalesce(c."courseCode", '') || ' ' || coalesce(c.description, '') || ' ' || coalesce(c.category, '') || ' ' || coalesce(c.tags, '')), plainto_tsquery('simple', ${term})) DESC, c."createdAt" DESC
        LIMIT 100
      `).map((row) => row.id) : null;
      if (matchingIds && !matchingIds.length) return [];
      const courses = await this.prisma.course.findMany({
        where: {
          status: 'ACTIVE',
          ...(matchingIds ? { id: { in: matchingIds } } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(levelFilter ? { level: levelFilter } : {}),
        },
        select: {
          id: true,
          courseCode: true,
          courseName: true,
          description: true,
          category: true,
          level: true,
          tags: true,
          durationWeeks: true,
          maxStudents: true,
          startDate: true,
          endDate: true,
          imageUrl: true,
          price: true,
          currency: true,
          discountPercent: true,
          discountStart: true,
          discountEnd: true,
          paymentEnabled: true,
          monthlyPaymentEnabled: true,
          monthlyPrice: true,
          schedules: { select: { id: true, dayOfWeek: true, startTime: true, endTime: true, room: true }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
          teacher: { select: { specialization: true, user: { select: { fullName: true, profileImageUrl: true } } } },
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } }, assignments: true, exams: true, materials: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      const byId = new Map(courses.map((course) => [course.id, course]));
      return (matchingIds ? matchingIds.map((id) => byId.get(id)).filter((course) => course !== undefined) : courses)
        .map((course) => this.withPricing(course));
    });
  }

  @Get('courses/:id')
  async getCourse(@Param('id') id: string) {
    return this.cache.remember(`cache:storefront:course:${id}`, 60, async () => {
      const course = await this.prisma.course.findFirstOrThrow({
        where: { id, status: 'ACTIVE' },
        select: {
          id: true,
          courseCode: true,
          courseName: true,
          description: true,
          category: true,
          level: true,
          tags: true,
          durationWeeks: true,
          maxStudents: true,
          startDate: true,
          endDate: true,
          imageUrl: true,
          price: true,
          currency: true,
          discountPercent: true,
          discountStart: true,
          discountEnd: true,
          paymentEnabled: true,
          monthlyPaymentEnabled: true,
          monthlyPrice: true,
          teacher: { select: { specialization: true, user: { select: { fullName: true, email: true, profileImageUrl: true } } } },
          schedules: { select: { id: true, dayOfWeek: true, startTime: true, endTime: true, room: true }, orderBy: { dayOfWeek: 'asc' } },
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        },
      });
      return this.withPricing(course);
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('courses/:id/access')
  async getCourseAccess(@Param('id') id: string, @CurrentUser() user: any) {
    const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const enrollment = await this.prisma.enrollment.findFirst({ where: { courseId: id, studentId: student.id, status: 'ACTIVE' }, select: { id: true } });
    if (!enrollment) throw new ForbiddenException('Purchase this course before viewing learning content');

    const course = await this.prisma.course.findFirstOrThrow({
      where: { id, status: 'ACTIVE' },
      select: {
        id: true,
        courseCode: true,
        courseName: true,
        description: true,
        category: true,
        level: true,
        tags: true,
        durationWeeks: true,
        startDate: true,
        endDate: true,
        imageUrl: true,
        price: true,
        currency: true,
        discountPercent: true,
        discountStart: true,
        discountEnd: true,
        paymentEnabled: true,
        monthlyPaymentEnabled: true,
        monthlyPrice: true,
        teacher: { select: { specialization: true, user: { select: { fullName: true, email: true, profileImageUrl: true } } } },
        schedules: { select: { id: true, dayOfWeek: true, startTime: true, endTime: true, room: true }, orderBy: { dayOfWeek: 'asc' } },
        assignments: { select: { id: true, title: true, description: true, maxScore: true }, orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }] },
        exams: { select: { id: true, title: true, examDate: true, maxScore: true }, orderBy: { examDate: 'asc' } },
        materials: { select: { id: true, title: true, description: true, fileUrl: true, originalName: true, mimeType: true, fileSize: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        _count: { select: { enrollments: true, assignments: true, exams: true, materials: true } },
      },
    });
    return this.withPricing(course);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('courses/:courseId/checkout')
  checkout(@Param('courseId') courseId: string, @CurrentUser() user: any, @Query('refresh') refresh?: string, @Query('plan') plan?: string) {
    return this.payments.createCoursePayment(courseId, user.id, refresh === '1' || refresh === 'true', plan);
  }
}
