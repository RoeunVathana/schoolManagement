import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { isLearnerRole } from '../common/learner-roles';
import { PrismaService } from '../prisma/prisma.service';

const slugify = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

@ApiTags('learning-paths')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.STUDENT, Role.CUSTOMER)
@Controller('learning-paths')
export class LearningPathsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: any) {
    const learner = isLearnerRole(user.role);
    const paths = await this.prisma.learningPath.findMany({
      where: learner ? { active: true } : undefined,
      include: {
        courses: {
          orderBy: { position: 'asc' },
          include: {
            course: {
              select: {
                id: true, courseCode: true, courseName: true, description: true, level: true, status: true, imageUrl: true,
                prerequisites: { include: { prerequisiteCourse: { select: { id: true, courseName: true, courseCode: true } } } },
              },
            },
          },
        },
        _count: { select: { courses: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!learner) return paths;
    const student = await this.prisma.student.findUnique({ where: { userId: user.id }, select: { id: true } });
    const enrollments = student ? await this.prisma.enrollment.findMany({ where: { studentId: student.id }, select: { courseId: true, status: true } }) : [];
    const byCourse = new Map(enrollments.map((enrollment) => [enrollment.courseId, enrollment.status]));
    return paths.map((path) => ({
      ...path,
      courses: path.courses.map((item) => {
        const status = byCourse.get(item.courseId);
        const missingPrerequisites = item.course.prerequisites
          .filter((requirement) => byCourse.get(requirement.prerequisiteCourseId) !== 'COMPLETED')
          .map((requirement) => requirement.prerequisiteCourse.courseName);
        return { ...item, completed: status === 'COMPLETED', enrolled: status === 'ACTIVE', missingPrerequisites };
      }),
    }));
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() body: any) { return this.savePath(null, body); }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(@Param('id') id: string, @Body() body: any) {
    return this.savePath(null, body, id);
  }

  private async savePath(user: any, body: any, id?: string) {
    void user;
    const existing = id ? await this.prisma.learningPath.findUnique({ where: { id }, select: { id: true, active: true } }) : null;
    if (id && !existing) throw new BadRequestException('Learning path was not found.');
    const name = String(body?.name || '').trim();
    const description = String(body?.description || '').trim() || null;
    const active = body?.active === undefined ? existing?.active ?? true : body.active === true || body.active === 'true';
    if (name.length < 3 || name.length > 120) throw new BadRequestException('Learning path name must be between 3 and 120 characters.');
    if (description && description.length > 2000) throw new BadRequestException('Learning path description is too long.');
    const courseIds = body?.courseIds === undefined ? undefined : body.courseIds;
    if (courseIds !== undefined && (!Array.isArray(courseIds) || courseIds.length > 100 || courseIds.some((courseId: any) => typeof courseId !== 'string' || !courseId.trim()))) {
      throw new BadRequestException('Choose up to 100 valid courses for this path.');
    }
    const orderedIds: string[] | undefined = courseIds === undefined ? undefined : [...new Set<string>(courseIds as string[])];
    if (orderedIds && orderedIds.length !== courseIds.length) throw new BadRequestException('A course can only appear once in a learning path.');
    if (orderedIds?.length) {
      const count = await this.prisma.course.count({ where: { id: { in: orderedIds } } });
      if (count !== orderedIds.length) throw new BadRequestException('One or more selected courses no longer exist.');
    }
    if (!id) {
      const base = slugify(name) || 'learning-path';
      return this.prisma.learningPath.create({ data: {
        name, description, active, slug: `${base}-${randomUUID().slice(0, 8)}`,
        ...(orderedIds ? { courses: { create: orderedIds.map((courseId, position) => ({ courseId, position })) } } : {}),
      }, include: { courses: { orderBy: { position: 'asc' }, include: { course: true } } } });
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.learningPath.update({ where: { id }, data: { name, description, active } });
      if (orderedIds !== undefined) {
        await tx.learningPathCourse.deleteMany({ where: { pathId: id } });
        if (orderedIds.length) await tx.learningPathCourse.createMany({ data: orderedIds.map((courseId, position) => ({ pathId: id, courseId, position })) });
      }
      return tx.learningPath.findUniqueOrThrow({ where: { id }, include: { courses: { orderBy: { position: 'asc' }, include: { course: true } } } });
    });
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  async remove(@Param('id') id: string) {
    return this.prisma.learningPath.delete({ where: { id }, select: { id: true } });
  }

  @Patch('courses/:courseId/prerequisites')
  @Roles(Role.ADMIN)
  async setPrerequisites(@Param('courseId') courseId: string, @Body() body: any) {
    const ids = body?.prerequisiteCourseIds;
    if (!Array.isArray(ids) || ids.length > 50 || ids.some((value: any) => typeof value !== 'string' || !value.trim())) {
      throw new BadRequestException('Choose up to 50 valid prerequisite courses.');
    }
    const uniqueIds: string[] = [...new Set<string>(ids as string[])];
    if (uniqueIds.length !== ids.length) throw new BadRequestException('A prerequisite course can only be selected once.');
    if (uniqueIds.includes(courseId)) throw new BadRequestException('A course cannot be a prerequisite for itself.');
    const target = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!target) throw new BadRequestException('Course was not found.');
    if (uniqueIds.length) {
      const count = await this.prisma.course.count({ where: { id: { in: uniqueIds } } });
      if (count !== uniqueIds.length) throw new BadRequestException('One or more prerequisite courses no longer exist.');
    }

    const edges = await this.prisma.coursePrerequisite.findMany({ select: { courseId: true, prerequisiteCourseId: true } });
    const graph = new Map<string, string[]>();
    for (const edge of edges) graph.set(edge.courseId, [...(graph.get(edge.courseId) || []), edge.prerequisiteCourseId]);
    for (const prerequisiteId of uniqueIds) {
      const seen = new Set<string>();
      const stack = [prerequisiteId];
      while (stack.length) {
        const current = stack.pop() as string;
        if (current === courseId) throw new ConflictException('These prerequisites would create a course cycle.');
        if (seen.has(current)) continue;
        seen.add(current);
        stack.push(...(graph.get(current) || []));
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.coursePrerequisite.deleteMany({ where: { courseId } });
      if (uniqueIds.length) await tx.coursePrerequisite.createMany({ data: uniqueIds.map((prerequisiteCourseId) => ({ courseId, prerequisiteCourseId })) });
    });
    return this.prisma.coursePrerequisite.findMany({ where: { courseId }, include: { prerequisiteCourse: { select: { id: true, courseName: true, courseCode: true } } } });
  }

  @Get('courses/:courseId/prerequisites')
  @Roles(Role.ADMIN)
  async getPrerequisites(@Param('courseId') courseId: string) {
    return this.prisma.coursePrerequisite.findMany({ where: { courseId }, include: { prerequisiteCourse: { select: { id: true, courseName: true, courseCode: true } } } });
  }
}
