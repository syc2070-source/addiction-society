import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WritingImage, WritingPdf, WritingVersion } from './writings.entities';
import { WritingsService } from './writings.service';
import {
  WritingsAdminController,
  WritingsPublicController,
} from './writings.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([WritingVersion, WritingImage, WritingPdf]),
  ],
  controllers: [WritingsPublicController, WritingsAdminController],
  providers: [WritingsService],
})
export class WritingsModule {}
