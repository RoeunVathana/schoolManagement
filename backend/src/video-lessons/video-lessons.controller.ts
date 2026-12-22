import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, VideoLessonStatus } from '@prisma/client';
import { existsSync, unlinkSync } from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { MediaStorageService } from '../media/media-storage.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { coverImageUpload, MAX_VIDEO_LESSON_SIZE_BYTES, videoLessonPreviewUpload, videoLessonWithCoverUpload, videoLessonUpload } from '../common/upload.options';

@ApiTags('video-lessons')
@Controller('video-lessons')
export class VideoLessonsController {
  constructor(private readonly prisma: PrismaService, private readonly media: MediaStorageService) {}

  private publicLesson(lesson: any, includeFile = false) {
    const extraParts = Array.isArray(lesson.parts) ? lesson.parts : [];
    const parts = [
      {
        partNumber: 1,
        title: 'Part 1',
        originalName: lesson.originalName,
        mimeType: lesson.mimeType,
        fileSize: lesson.fileSize,
        ...(includeFile ? { fileUrl: lesson.fileUrl } : {}),
      },
      ...extraParts.map((part: any) => ({
        id: part.id,
        partNumber: part.partNumber,
        title: part.title,
        originalName: part.originalName,
        mimeType: part.mimeType,
        fileSize: part.fileSize,
        ...(includeFile ? { fileUrl: part.fileUrl } : {}),
      })),
    ];
    return {
      id: lesson.id,
      title: lesson.title,
      description: lesson.description,
      language: lesson.language,
      category: lesson.category,
      coverUrl: lesson.coverUrl,
      hasPreview: Boolean(lesson.previewFileUrl),
      partCount: parts.length,
      parts,
      price: lesson.price?.toString?.() ?? String(lesson.price),
      currency: lesson.currency,
      status: lesson.status,
      originalName: lesson.originalName,
      mimeType: lesson.mimeType,
      fileSize: lesson.fileSize,
      createdAt: lesson.createdAt,
      updatedAt: lesson.updatedAt,
      ...(includeFile ? { fileUrl: lesson.fileUrl, previewFileUrl: lesson.previewFileUrl } : {}),
    };
  }

  private lessonData(body: any, partial = false) {
    const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
    const data: any = {};
    if (!partial || has('title')) {
      const title = String(body.title || '').trim();
      if (!title || title.length > 180) throw new BadRequestException('Enter a video lesson title up to 180 characters.');
      data.title = title;
    }
    if (!partial || has('description')) data.description = body.description?.trim() || null;
    if (!partial || has('language')) data.language = String(body.language || 'en').trim().toLowerCase().slice(0, 20) || 'en';
    if (!partial || has('category')) data.category = String(body.category || 'language').trim().slice(0, 80) || 'language';
    if (!partial || has('price')) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price <= 0) throw new BadRequestException('Video lesson price must be greater than zero.');
      data.price = price;
    }
    if (!partial || has('currency')) {
      const currency = String(body.currency || 'USD').trim().toUpperCase();
      if (!['USD', 'KHR'].includes(currency)) throw new BadRequestException('Currency must be USD or KHR.');
      data.currency = currency;
    }
    if (!partial || has('status')) {
      const status = String(body.status || VideoLessonStatus.DRAFT).toUpperCase();
      if (!Object.values(VideoLessonStatus).includes(status as VideoLessonStatus)) throw new BadRequestException('Choose Draft or Published.');
      data.status = status;
    }
    return data;
  }

  @Get()
  async listPublished() {
    const lessons = await this.prisma.videoLesson.findMany({ where: { status: VideoLessonStatus.PUBLISHED }, include: { parts: { orderBy: { partNumber: 'asc' } } }, orderBy: { createdAt: 'desc' } });
    return lessons.map((lesson) => this.publicLesson(lesson));
  }

  @Get('admin')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async listAdmin() {
    const lessons = await this.prisma.videoLesson.findMany({ include: { parts: { orderBy: { partNumber: 'asc' } } }, orderBy: { createdAt: 'desc' } });
    return lessons.map((lesson) => this.publicLesson(lesson, true));
  }

  @Get('my')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  async myLessons(@CurrentUser() user: any) {
    const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const purchases = await this.prisma.videoLessonPurchase.findMany({ where: { studentId: student.id, status: 'PAID' }, include: { videoLesson: { include: { parts: { orderBy: { partNumber: 'asc' } } } } }, orderBy: { paidAt: 'desc' } });
    return purchases.map((purchase) => ({ ...this.publicLesson(purchase.videoLesson, true), purchaseId: purchase.id, paidAt: purchase.paidAt }));
  }

  @Get(':id/access')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.STUDENT, Role.CUSTOMER)
  async access(@Param('id') id: string, @CurrentUser() user: any) {
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
    if (user.role === Role.ADMIN) return this.publicLesson(lesson, true);
    const student = await this.prisma.student.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
    const purchase = await this.prisma.videoLessonPurchase.findUnique({ where: { videoLessonId_studentId: { videoLessonId: id, studentId: student.id } }, select: { status: true, paidAt: true } });
    if (!purchase || purchase.status !== 'PAID') throw new ForbiddenException('Purchase this video lesson before watching it.');
    return { ...this.publicLesson(lesson, true), paidAt: purchase.paidAt };
  }

  @Get(':id/preview')
  async preview(@Param('id') id: string) {
    const lesson = await this.prisma.videoLesson.findFirstOrThrow({ where: { id, status: VideoLessonStatus.PUBLISHED } });
    if (!lesson.previewFileUrl) throw new NotFoundException('A free preview episode is not available for this lesson.');
    return { id: lesson.id, title: lesson.title, fileUrl: lesson.previewFileUrl };
  }

  @Get(':id')
  async getPublished(@Param('id') id: string) {
    const lesson = await this.prisma.videoLesson.findFirstOrThrow({ where: { id, status: VideoLessonStatus.PUBLISHED }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
    return this.publicLesson(lesson);
  }

  @Post('admin')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('create')
  @UseInterceptors(FileFieldsInterceptor([{ name: 'file', maxCount: 1 }, { name: 'cover', maxCount: 1 }], videoLessonWithCoverUpload))
  async create(@Body() body: any, @UploadedFiles() files?: { file?: Express.Multer.File[]; cover?: Express.Multer.File[] }) {
    const file = files?.file?.[0];
    const cover = files?.cover?.[0];
    if (!file) throw new BadRequestException('Please select a video lesson file.');
    const uploaded = await this.media.upload(file, 'video-lessons');
    let uploadedCover: { url: string } | undefined;
    try {
      if (cover) uploadedCover = await this.media.upload(cover, 'covers');
      return this.publicLesson(await this.prisma.videoLesson.create({ data: { ...this.lessonData(body), coverUrl: uploadedCover?.url || null, fileUrl: uploaded.url, originalName: file.originalname, mimeType: file.mimetype, fileSize: file.size } }), true);
    } catch (error) {
      await this.media.remove(uploaded.url);
      await this.media.remove(uploadedCover?.url);
      throw error;
    }
  }

  @Patch('admin/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  async update(@Param('id') id: string, @Body() body: any) {
    await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    return this.publicLesson(await this.prisma.videoLesson.update({ where: { id }, data: this.lessonData(body, true), include: { parts: { orderBy: { partNumber: 'asc' } } } }), true);
  }

  @Post('admin/:id/file')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  @UseInterceptors(FileInterceptor('file', videoLessonUpload))
  async replaceFile(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Please select a replacement video lesson file.');
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    const uploaded = await this.media.upload(file, 'video-lessons');
    try {
      const updated = await this.prisma.videoLesson.update({ where: { id }, data: { fileUrl: uploaded.url, originalName: file.originalname, mimeType: file.mimetype, fileSize: file.size }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
      await this.media.remove(lesson.fileUrl);
      return this.publicLesson(updated, true);
    } catch (error) {
      await this.media.remove(uploaded.url);
      throw error;
    }
  }

  @Post('admin/:id/preview')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  @UseInterceptors(FileInterceptor('preview', videoLessonPreviewUpload))
  async replacePreview(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Please select a free preview episode video.');
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    const uploaded = await this.media.upload(file, 'video-lessons');
    try {
      const updated = await this.prisma.videoLesson.update({ where: { id }, data: { previewFileUrl: uploaded.url } });
      await this.media.remove(lesson.previewFileUrl);
      return this.publicLesson(updated, true);
    } catch (error) {
      await this.media.remove(uploaded.url);
      throw error;
    }
  }

  @Post('admin/:id/parts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  @UseInterceptors(FilesInterceptor('files', 10, videoLessonUpload))
  async addParts(@Param('id') id: string, @UploadedFiles() files: Express.Multer.File[] | undefined) {
    if (!files?.length) throw new BadRequestException('Select at least one lesson part video.');
    const totalSize = files.reduce((total, file) => total + file.size, 0);
    if (totalSize > MAX_VIDEO_LESSON_SIZE_BYTES) {
      for (const file of files) if (file.path && existsSync(file.path)) unlinkSync(file.path);
      throw new BadRequestException('Added lesson parts must total 500 MB or less per save.');
    }
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    const lastPart = await this.prisma.videoLessonPart.findFirst({ where: { videoLessonId: id }, orderBy: { partNumber: 'desc' }, select: { partNumber: true } });
    const firstPartNumber = (lastPart?.partNumber || 1) + 1;
    const uploaded: Array<{ url: string }> = [];
    try {
      for (const file of files) uploaded.push(await this.media.upload(file, 'video-lessons'));
      await this.prisma.$transaction(uploaded.map((mediaFile, index) => this.prisma.videoLessonPart.create({
        data: {
          videoLessonId: lesson.id,
          partNumber: firstPartNumber + index,
          title: `Part ${firstPartNumber + index}`,
          fileUrl: mediaFile.url,
          originalName: files[index].originalname,
          mimeType: files[index].mimetype,
          fileSize: files[index].size,
        },
      })));
      const updated = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
      return this.publicLesson(updated, true);
    } catch (error) {
      for (const mediaFile of uploaded) await this.media.remove(mediaFile.url);
      for (const file of files) if (file.path && existsSync(file.path)) unlinkSync(file.path);
      throw error;
    }
  }

  @Post('admin/:id/parts/:partId/file')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  @UseInterceptors(FileInterceptor('file', videoLessonUpload))
  async replacePartFile(@Param('id') id: string, @Param('partId') partId: string, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Select a replacement video for this part.');
    const part = await this.prisma.videoLessonPart.findFirstOrThrow({ where: { id: partId, videoLessonId: id } });
    const uploaded = await this.media.upload(file, 'video-lessons');
    try {
      await this.prisma.videoLessonPart.update({ where: { id: partId }, data: { fileUrl: uploaded.url, originalName: file.originalname, mimeType: file.mimetype, fileSize: file.size } });
    } catch (error) {
      await this.media.remove(uploaded.url);
      throw error;
    }
    await this.media.remove(part.fileUrl);
    const updated = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
    return this.publicLesson(updated, true);
  }

  @Delete('admin/:id/parts/:partId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  async removePart(@Param('id') id: string, @Param('partId') partId: string) {
    const part = await this.prisma.videoLessonPart.findFirstOrThrow({ where: { id: partId, videoLessonId: id } });
    await this.prisma.$transaction(async (tx) => {
      await tx.videoLessonPart.delete({ where: { id: partId } });
      const laterParts = await tx.videoLessonPart.findMany({ where: { videoLessonId: id, partNumber: { gt: part.partNumber } }, orderBy: { partNumber: 'desc' }, select: { id: true, partNumber: true } });
      for (const laterPart of laterParts) await tx.videoLessonPart.update({ where: { id: laterPart.id }, data: { partNumber: laterPart.partNumber - 1, title: `Part ${laterPart.partNumber - 1}` } });
    });
    await this.media.remove(part.fileUrl);
    const updated = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
    return this.publicLesson(updated, true);
  }

  @Delete('admin/:id/preview')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  async removePreview(@Param('id') id: string) {
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    const updated = await this.prisma.videoLesson.update({ where: { id }, data: { previewFileUrl: null } });
    await this.media.remove(lesson.previewFileUrl);
    return this.publicLesson(updated, true);
  }

  @Post('admin/:id/cover')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('edit')
  @UseInterceptors(FileInterceptor('cover', coverImageUpload))
  async replaceCover(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Please select a cover image.');
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id } });
    const uploaded = await this.media.upload(file, 'covers');
    try {
      const updated = await this.prisma.videoLesson.update({ where: { id }, data: { coverUrl: uploaded.url }, include: { parts: { orderBy: { partNumber: 'asc' } } } });
      await this.media.remove(lesson.coverUrl);
      return this.publicLesson(updated, true);
    } catch (error) {
      await this.media.remove(uploaded.url);
      throw error;
    }
  }

  @Delete('admin/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Permissions('delete')
  async remove(@Param('id') id: string) {
    const lesson = await this.prisma.videoLesson.findUniqueOrThrow({ where: { id }, include: { parts: true } });
    await this.prisma.videoLesson.delete({ where: { id } });
    await this.media.remove(lesson.fileUrl);
    await this.media.remove(lesson.previewFileUrl);
    await this.media.remove(lesson.coverUrl);
    for (const part of lesson.parts) await this.media.remove(part.fileUrl);
    return { id };
  }
}
