import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TelegramModule } from '../telegram/telegram.module';
import { CacheModule } from '../cache/cache.module';
import { SecurityService } from './security.service';

@Module({ imports: [ConfigModule, TelegramModule, CacheModule], providers: [SecurityService], exports: [SecurityService] })
export class SecurityModule {}
