import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { PrismaService } from '../prisma/prisma.service';
import { MediaStorageService } from '../media/media-storage.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { coverImageUpload } from '../common/upload.options';

const publicFields = {
  id: true,
  title: true,
  slug: true,
  description: true,
  category: true,
  framework: true,
  previewUrl: true,
  githubUrl: true,
  imageUrl: true,
  price: true,
  currency: true,
  published: true,
  createdAt: true,
  createdBy: { select: { id: true, fullName: true, role: true } },
} as const;

const managementFields = { ...publicFields, fileName: true, createdById: true } as const;
type AuthenticatedUser = { id: string; role: Role };
const managerRoles = [Role.OWNER, Role.ADMIN, Role.TEACHER, Role.STUDENT] as const;

@ApiTags('templates')
@Controller('templates')
export class TemplateCatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.uiTemplate.findMany({ where: { published: true, fileKey: { not: null } }, select: publicFields, orderBy: { createdAt: 'desc' }, take: 100 });
  }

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

  @Roles(...managerRoles)
  @Get('manage')
  manage(@CurrentUser() user: AuthenticatedUser) {
    const elevated = user.role === Role.OWNER || user.role === Role.ADMIN;
    return this.prisma.uiTemplate.findMany({
      where: elevated ? undefined : { OR: [{ published: true, fileKey: { not: null } }, { createdById: user.id }] },
      select: managementFields,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  // Kept for existing admin clients while the dashboard moves to /manage.
  @Roles(Role.OWNER, Role.ADMIN)
  @Get('admin/all')
  all() { return this.prisma.uiTemplate.findMany({ select: managementFields, orderBy: { createdAt: 'desc' }, take: 200 }); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('mine/purchases')
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.templatePurchase.findMany({ where: { userId: user.id }, select: { templateId: true, createdAt: true, template: { select: publicFields } }, orderBy: { createdAt: 'desc' } });
  }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get(':id/download')
  async download(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Res() response: Response) {
    const purchase = await this.prisma.templatePurchase.findUnique({ where: { userId_templateId: { userId: user.id, templateId: id } }, include: { template: true, order: { select: { status: true } } } });
    if (!purchase || purchase.order.status !== 'PAID' || !purchase.template.fileKey) throw new NotFoundException('Purchased template was not found.');
    const content = await this.storage.readPrivateTemplate(purchase.template.fileKey);
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Disposition', `attachment; filename="${purchase.template.slug.replace(/[^a-z0-9-]/g, '') || 'template'}.zip"`);
    response.send(content);
  }

  @Roles(...managerRoles)
  @Post(['manage', 'admin'])
  async save(@Body() body: any, @CurrentUser() user: AuthenticatedUser) { return this.write(body, undefined, user); }

  @Roles(...managerRoles)
  @Patch(['manage/:id', 'admin/:id'])
  async update(@Param('id') id: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) { return this.write(body, id, user); }

  @Roles(...managerRoles)
  @Delete('manage/:id')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const template = await this.findManageable(id, user);
    const purchases = await this.prisma.templatePurchase.count({ where: { templateId: id } });
    if (purchases > 0) throw new BadRequestException('Purchased templates cannot be deleted. Unpublish it instead.');
    await this.prisma.uiTemplate.delete({ where: { id } });
    if (template.fileKey) await this.storage.removePrivateTemplate(template.fileKey).catch(() => undefined);
    if (template.imageUrl) await this.storage.remove(template.imageUrl).catch(() => undefined);
    return { deleted: true, id };
  }

  @Roles(...managerRoles)
  @Post(['manage/:id/archive', 'admin/:id/archive'])
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  async upload(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() user: AuthenticatedUser) {
    const template = await this.findManageable(id, user);
    if (!file || !/\.zip$/i.test(file.originalname)) throw new BadRequestException('Choose a ZIP file.');
    const key = await this.storage.uploadPrivateTemplate(file);
    try {
      const updated = await this.prisma.uiTemplate.update({ where: { id }, data: { fileKey: key, fileName: file.originalname.slice(0, 160) }, select: managementFields });
      if (template.fileKey) await this.storage.removePrivateTemplate(template.fileKey).catch(() => undefined);
      return updated;
    } catch (error) {
      await this.storage.removePrivateTemplate(key).catch(() => undefined);
      throw error;
    }
  }

  @Roles(...managerRoles)
  @Post(['manage/:id/cover', 'admin/:id/cover'])
  @UseInterceptors(FileInterceptor('cover', coverImageUpload))
  async uploadCover(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() user: AuthenticatedUser) {
    const template = await this.findManageable(id, user);
    if (!file) throw new BadRequestException('Choose a PNG, JPG, JPEG or WEBP cover image.');
    const uploaded = await this.storage.upload(file, 'covers');
    try {
      const updated = await this.prisma.uiTemplate.update({ where: { id }, data: { imageUrl: uploaded.url }, select: managementFields });
      if (template.imageUrl && template.imageUrl !== uploaded.url) await this.storage.remove(template.imageUrl).catch(() => undefined);
      return updated;
    } catch (error) {
      await this.storage.remove(uploaded.url).catch(() => undefined);
      throw error;
    }
  }

  private async write(body: any, id: string | undefined, user: AuthenticatedUser) {
    const title = String(body?.title || '').trim();
    const slug = String(body?.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim().toLowerCase();
    const price = Number(body?.price);
    if (title.length < 3 || title.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 120) throw new BadRequestException('Enter a title and a URL slug.');
    if (!Number.isFinite(price) || price <= 0 || price > 100000) throw new BadRequestException('Enter a valid price.');
    const url = (value: any) => { const text = String(value || '').trim(); if (text && (!/^https:\/\/[^\s]+$/i.test(text) || text.length > 2048)) throw new BadRequestException('Preview, GitHub and image URLs must use HTTPS.'); return text || null; };
    const githubUrl = (value: any) => { const text = url(value); if (text && !/^https:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*(?:[?#].*)?$/i.test(text)) throw new BadRequestException('GitHub URL must point to github.com.'); return text; };
    const existing = id ? await this.findManageable(id, user) : null;
    if (body?.published && !existing?.fileKey) throw new BadRequestException('Upload the ZIP archive before publishing.');
    const commonData = {
      title,
      slug,
      description: String(body?.description || '').trim().slice(0, 5000) || null,
      category: String(body?.category || 'Website').trim().slice(0, 60),
      framework: String(body?.framework || 'HTML/CSS').trim().slice(0, 60),
      previewUrl: url(body?.previewUrl),
      githubUrl: githubUrl(body?.githubUrl),
      imageUrl: url(body?.imageUrl),
      price,
      currency: ['USD', 'KHR'].includes(body?.currency) ? body.currency : 'USD',
      published: body?.published === true,
    };
    try {
      if (id) {
        return this.prisma.uiTemplate.update({ where: { id }, data: commonData, select: managementFields });
      }
      return this.prisma.uiTemplate.create({
        data: { id: randomUUID(), ...commonData, createdBy: { connect: { id: user.id } } },
        select: managementFields,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('That template slug is already in use.');
      throw error;
    }
  }

  private async findManageable(id: string, user: AuthenticatedUser) {
    const template = await this.prisma.uiTemplate.findUnique({ where: { id } });
    if (!template) throw new NotFoundException('Template was not found.');
    const elevated = user.role === Role.OWNER || user.role === Role.ADMIN;
    if (!elevated && template.createdById !== user.id) throw new ForbiddenException('You can only manage templates you created.');
    return template;
  }
}
