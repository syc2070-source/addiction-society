import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Source } from './entities/source.entity';
import { SourceEvent } from './entities/source-event.entity';
import { BroadcastItem } from './entities/broadcast-item.entity';
import { SourcesService } from './sources.service';
import { SourcesController } from './sources.controller';
import { TimelineController } from './timeline.controller';
import { SourcesScheduler } from './sources.scheduler';
import { SourcesNotifier } from './discord.notifier';
import { ReleaseWatchService } from './release-watch.service';
import { SourceEventsService } from './source-events.service';

// ScheduleModule.forRoot()는 SchedulerModule에서 이미 등록됨 → 여기서 재등록하지 않는다.
@Module({
  imports: [TypeOrmModule.forFeature([Source, SourceEvent, BroadcastItem])],
  controllers: [SourcesController, TimelineController],
  providers: [
    SourcesService,
    SourcesScheduler,
    ReleaseWatchService,
    SourcesNotifier,
    SourceEventsService,
  ],
  exports: [SourcesService, SourceEventsService, SourcesNotifier],
})
export class SourcesModule {}
