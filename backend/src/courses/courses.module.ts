import { Module } from '@nestjs/common'; import { CoursesController } from './courses.controller'; import { LearningPathsController } from './learning-paths.controller';
import { TelegramModule } from '../telegram/telegram.module';
@Module({ imports: [TelegramModule], controllers: [CoursesController, LearningPathsController] }) export class CoursesModule {}
