import { BadRequestException, Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('learning-progress')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('learning-progress')
export class LearningProgressController {
  constructor(private readonly prisma: PrismaService) {}

  private subject(value: string) {
    const subjectSlug = String(value || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(subjectSlug)) throw new BadRequestException('Invalid subject slug.');
    return subjectSlug;
  }

  private lesson(value: unknown) {
    const lessonId = String(value || '').trim();
    if (!/^[a-z0-9][a-z0-9-]{0,140}$/i.test(lessonId)) throw new BadRequestException('Invalid lesson id.');
    return lessonId;
  }

  @Get(':subjectSlug')
  async list(@Param('subjectSlug') rawSubject: string, @CurrentUser() user: { id: string }) {
    const subjectSlug = this.subject(rawSubject);
    const rows = await this.prisma.lessonProgress.findMany({
      where: { userId: user.id, subjectSlug },
      orderBy: { lastViewedAt: 'desc' },
      select: { lessonId: true, completed: true, lastViewedAt: true, completedAt: true },
    });
    return {
      subjectSlug,
      completedLessonIds: rows.filter((row) => row.completed).map((row) => row.lessonId),
      lastViewedLessonId: rows[0]?.lessonId || null,
      updatedAt: rows[0]?.lastViewedAt || null,
    };
  }

  @Patch(':subjectSlug')
  async update(
    @Param('subjectSlug') rawSubject: string,
    @Body() body: { lessonId?: unknown; completed?: unknown },
    @CurrentUser() user: { id: string },
  ) {
    const subjectSlug = this.subject(rawSubject);
    const lessonId = this.lesson(body?.lessonId);
    const hasCompleted = typeof body?.completed === 'boolean';
    const completed = hasCompleted ? Boolean(body.completed) : undefined;
    const now = new Date();
    return this.prisma.lessonProgress.upsert({
      where: { userId_subjectSlug_lessonId: { userId: user.id, subjectSlug, lessonId } },
      create: { userId: user.id, subjectSlug, lessonId, completed: completed ?? false, lastViewedAt: now, completedAt: completed ? now : null },
      update: {
        lastViewedAt: now,
        ...(hasCompleted ? { completed, completedAt: completed ? now : null } : {}),
      },
      select: { lessonId: true, completed: true, lastViewedAt: true, completedAt: true },
    });
  }
}
