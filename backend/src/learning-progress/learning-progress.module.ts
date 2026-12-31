import { Module } from '@nestjs/common';
import { LearningProgressController } from './learning-progress.controller';

@Module({ controllers: [LearningProgressController] })
export class LearningProgressModule {}
