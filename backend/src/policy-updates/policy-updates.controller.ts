import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../common/enums';
import { PolicyUpdatesService } from './policy-updates.service';

/** 손님 — 오너가 정부 원문으로 확인해 승인한 것만 */
@Controller('api/policy-updates')
export class PolicyUpdatesPublicController {
  constructor(private readonly updates: PolicyUpdatesService) {}

  @Get()
  published() {
    return this.updates.published();
  }
}

/** 갱신 후보 — 관리자만 */
@Roles(UserRole.ADMIN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/admin/policy-updates')
export class PolicyUpdatesAdminController {
  constructor(private readonly updates: PolicyUpdatesService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.updates.list(status ?? 'pending');
  }

  @Put('reviewed')
  markReviewed() {
    return this.updates.markReviewed();
  }

  @Put(':id')
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Record<string, unknown>,
    @Request() req: { user: { id: number } },
  ) {
    return this.updates.decide(id, req.user.id, body);
  }
}
