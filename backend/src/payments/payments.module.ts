import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsController } from './payments.controller';
import { PaymentService } from './payment.service';
import { BakongSettingsController } from './bakong-settings.controller';
import { BakongSettingsService } from './bakong-settings.service';
import { TelegramModule } from '../telegram/telegram.module';
import { MailModule } from '../mail/mail.module';
import { BusinessController, BusinessPublicController } from '../business/business.controller';
import { BusinessService } from '../business/business.service';
import { TemplateAccountController, TemplateCatalogController } from '../business/templates.controller';

@Module({ imports: [ConfigModule, PrismaModule, TelegramModule, MailModule], controllers: [PaymentsController, BakongSettingsController, BusinessController, BusinessPublicController, TemplateAccountController, TemplateCatalogController], providers: [PaymentService, BakongSettingsService, BusinessService], exports: [PaymentService, BakongSettingsService, BusinessService] })
export class PaymentsModule {}
