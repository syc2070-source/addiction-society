import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NewsSnapshot } from './entities/news-snapshot.entity';
import { NewsController } from './news.controller';

@Module({
  imports: [TypeOrmModule.forFeature([NewsSnapshot])],
  controllers: [NewsController],
})
export class NewsModule {}
