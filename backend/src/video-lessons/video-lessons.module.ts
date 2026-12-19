import { Module } from '@nestjs/common';
import { VideoLessonsController } from './video-lessons.controller';

@Module({ controllers: [VideoLessonsController] })
export class VideoLessonsModule {}
