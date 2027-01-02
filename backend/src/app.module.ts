import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ResearchModule } from './research/research.module';
import { PolicyModule } from './policy/policy.module';
import { RecoveryModule } from './recovery/recovery.module';
import { TagsModule } from './tags/tags.module';
import { AuthModule } from './auth/auth.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { ReportsModule } from './reports/reports.module';
import { SourcesModule } from './sources/sources.module';
import { NewsModule } from './news/news.module';
import { IndicatorsModule } from './indicators/indicators.module';

import { User } from './auth/entities/user.entity';
import { Research } from './research/entities/research.entity';
import { Document } from './policy/entities/document.entity';
import { AssessmentCell } from './policy/entities/assessment-cell.entity';
import { RecoveryResource } from './recovery/entities/recovery-resource.entity';
import { Tag } from './tags/entities/tag.entity';
import { Source } from './sources/entities/source.entity';
import { SourceEvent } from './sources/entities/source-event.entity';
import { BroadcastItem } from './sources/entities/broadcast-item.entity';
import { Indicator } from './indicators/entities/indicator.entity';
import { Observation } from './indicators/entities/observation.entity';
import { JobRun } from './scheduler/entities/job-run.entity';
import { EcoInboxItem } from './evidence/entities/eco-inbox.entity';
import { NewsSnapshot } from './news/entities/news-snapshot.entity';
import { WatchFailure } from './sources/entities/watch-failure.entity';
import {
  WritingImage,
  WritingPdf,
  WritingVersion,
} from './writings/writings.entities';
import { AdminSetupToken } from './auth/entities/admin-setup-token.entity';
import {
  PolicyUpdate,
  PolicyWatchState,
} from './policy-updates/policy-updates.entities';
import { WritingsModule } from './writings/writings.module';
import { PolicyUpdatesModule } from './policy-updates/policy-updates.module';
import { EvidenceModule } from './evidence/evidence.module';
import { validateJwtEnvironment } from './auth/jwt.config';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validate: validateJwtEnvironment,
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST', 'localhost'),
        port: configService.get<number>('DB_PORT', 5432),
        username: configService.get('DB_USER', 'postgres'),
        password: configService.get('DB_PASSWORD', ''),
        database: configService.get('DB_NAME', 'addiction_society'),
        // Supabase 등 원격 DB는 SSL 필요. 로컬은 DB_SSL 미설정(false)이라 영향 없음.
        ssl:
          configService.get('DB_SSL') === 'true'
            ? { rejectUnauthorized: false }
            : false,
        // 엔티티 추가 시 data-source.ts에도 등록할 것 (역방향 동일)
        entities: [
          User,
          Research,
          Document,
          AssessmentCell,
          RecoveryResource,
          Tag,
          Source,
          SourceEvent,
          BroadcastItem,
          Indicator,
          Observation,
          JobRun,
          EcoInboxItem,
          NewsSnapshot,
          WatchFailure,
          WritingVersion,
          WritingImage,
          WritingPdf,
          AdminSetupToken,
          PolicyUpdate,
          PolicyWatchState,
        ],
        // 스키마 변경은 오직 마이그레이션으로만. DB_SYNCHRONIZE='true'를 명시한
        // 경우에만 켜짐(기본 false). 운영에서는 절대 금지(테이블 파괴 위험).
        synchronize: configService.get('DB_SYNCHRONIZE') === 'true',
        // 마이그레이션은 배포 스크립트에서 수동 실행(npm run migration:run)한다.
        migrationsRun: false,
        // 쿼리 로깅은 기본 off. 헬스체크(/summary)마다 쿼리가 찍혀 운영 로그가 오염되므로
        // DB_LOGGING='true'를 명시한 로컬 디버깅 때만 켠다.
        logging: configService.get('DB_LOGGING') === 'true',
      }),
      inject: [ConfigService],
    }),

    ResearchModule,
    PolicyModule,
    RecoveryModule,
    TagsModule,
    AuthModule,
    // AS-FIX-1: UploadModule 폐기 — 호출자 0 + 휘발성 디스크 + 저장형 XSS 벡터
    SchedulerModule,
    ReportsModule,
    SourcesModule,
    NewsModule,
    IndicatorsModule,
    EvidenceModule,
    WritingsModule,
    PolicyUpdatesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
