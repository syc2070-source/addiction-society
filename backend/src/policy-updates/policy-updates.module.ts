import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PolicyUpdate, PolicyWatchState } from './policy-updates.entities';
import { PolicyUpdatesService } from './policy-updates.service';
import {
  PolicyUpdatesAdminController,
  PolicyUpdatesPublicController,
} from './policy-updates.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PolicyUpdate, PolicyWatchState])],
  controllers: [PolicyUpdatesPublicController, PolicyUpdatesAdminController],
  providers: [PolicyUpdatesService],
  exports: [PolicyUpdatesService],
})
export class PolicyUpdatesModule {}
