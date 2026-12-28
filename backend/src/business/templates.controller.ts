import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { PrismaService } from '../prisma/prisma.service';
import { MediaStorageService } from '../media/media-storage.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const publicFields = { id: true, title: true, slug: true, description: true, category: true, framework: true, previewUrl: true, imageUrl: true, price: true, currency: true, published: true, createdAt: true } as const;

@ApiTags('templates')
@Controller('templates')
export class TemplateCatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() { return this.prisma.uiTemplate.findMany({ where: { published: true, fileKey: { not: null } }, select: publicFields, orderBy: { createdAt: 'desc' }, take: 100 }); }

  @Get(':slug')
  async get(@Param('slug') slug: string) {
    const template = await this.prisma.uiTemplate.findFirst({ where: { slug, published: true, fileKey: { not: null } }, select: publicFields });
    if (!template) throw new NotFoundException('Template was not found.');
    return template;
  }
}

@ApiTags('templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('templates')
export class TemplateAccountController {
  constructor(private readonly prisma: PrismaService, private readonly storage: MediaStorageService) {}

  @Roles(Role.ADMIN)
  @Get('admin/all')
  all() { return this.prisma.uiTemplate.findMany({ select: { ...publicFields, fileName: true }, orderBy: { createdAt: 'desc' }, take: 200 }); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('mine/purchases')
  mine(@CurrentUser() user: any) {
    return this.prisma.templatePurchase.findMany({ where: { userId: user.id }, select: { templateId: true, createdAt: true, template: { select: publicFields } }, orderBy: { createdAt: 'desc' } });
  }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get(':id/download')
  async download(@Param('id') id: string, @CurrentUser() user: any, @Res() response: Response) {
    const purchase = await this.prisma.templatePurchase.findUnique({ where: { userId_templateId: { userId: user.id, templateId: id } }, include: { template: true, order: { select: { status: true } } } });
    if (!purchase || purchase.order.status !== 'PAID' || !purchase.template.fileKey) throw new NotFoundException('Purchased template was not found.');
    const content = await this.storage.readPrivateTemplate(purchase.template.fileKey);
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Disposition', `attachment; filename="${purchase.template.slug.replace(/[^a-z0-9-]/g, '') || 'template'}.zip"`);
    response.send(content);
  }

  @Roles(Role.ADMIN)
  @Post('admin')
  save(@Body() body: any) { return this.write(body); }

  @Roles(Role.ADMIN)
  @Patch('admin/:id')
  update(@Param('id') id: string, @Body() body: any) { return this.write(body, id); }

  private async write(body: any, id?: string) {
    const title = String(body?.title || '').trim();
    const slug = String(body?.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim().toLowerCase();
    const price = Number(body?.price);
    if (title.length < 3 || title.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 120) throw new BadRequestException('Enter a title and a URL slug.');
    if (!Number.isFinite(price) || price <= 0 || price > 100000) throw new BadRequestException('Enter a valid price.');
    const url = (value: any) => { const text = String(value || '').trim(); if (text && (!/^https:\/\/[^\s]+$/i.test(text) || text.length > 2048)) throw new BadRequestException('Preview and image URLs must use HTTPS.'); return text || null; };
    const existing = id ? await this.prisma.uiTemplate.findUniqueOrThrow({ where: { id } }) : null;
    if (body?.published && !existing?.fileKey) throw new BadRequestException('Upload the ZIP archive before publishing.');
    const data = { title, slug, description: String(body?.description || '').trim().slice(0, 5000) || null, category: String(body?.category || 'Website').trim().slice(0, 60), framework: String(body?.framework || 'HTML/CSS').trim().slice(0, 60), previewUrl: url(body?.previewUrl), imageUrl: url(body?.imageUrl), price, currency: ['USD', 'KHR'].includes(body?.currency) ? body.currency : 'USD', published: body?.published === true };
    return id ? this.prisma.uiTemplate.update({ where: { id }, data, select: { ...publicFields, fileName: true } }) : this.prisma.uiTemplate.create({ data: { id: randomUUID(), ...data }, select: { ...publicFields, fileName: true } });
  }

  @Roles(Role.ADMIN)
  @Post('admin/:id/archive')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  async upload(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    const template = await this.prisma.uiTemplate.findUniqueOrThrow({ where: { id } });
    if (!file || !/\.zip$/i.test(file.originalname)) throw new BadRequestException('Choose a ZIP file.');
    const key = await this.storage.uploadPrivateTemplate(file);
    try {
      const updated = await this.prisma.uiTemplate.update({ where: { id }, data: { fileKey: key, fileName: file.originalname.slice(0, 160) }, select: { ...publicFields, fileName: true } });
      if (template.fileKey) await this.storage.removePrivateTemplate(template.fileKey).catch(() => undefined);
      return updated;
    } catch (error) {
      await this.storage.removePrivateTemplate(key).catch(() => undefined);
      throw error;
    }
  }
}
