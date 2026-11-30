import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TelegramModule } from '../telegram/telegram.module';
import { SecurityService } from './security.service';

@Module({ imports: [ConfigModule, TelegramModule], providers: [SecurityService], exports: [SecurityService] })
export class SecurityModule {}
