import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response } from 'express';
import { Roles } from '../auth/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../common/enums';
import { WritingsService, type Editor } from './writings.service';

/** 손님이 읽는 길 — 고친 화면만 준다(고친 적이 없으면 404 · 사이트가 처음 글을 그린다) */
@Controller('api/writings')
export class WritingsPublicController {
  constructor(private readonly writings: WritingsService) {}

  @Get('images/:id')
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { mime, bytes } = await this.writings.image(id);
    res
      .set({
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(bytes);
  }

  @Get(':writing')
  summary(@Param('writing') writing: string) {
    return this.writings.summary(writing);
  }

  @Get(':writing/pdf')
  async pdf(
    @Param('writing') writing: string,
    @Res() res: Response,
  ): Promise<void> {
    const bytes = await this.writings.pdf(writing);
    res
      .set({
        'Content-Type': 'application/pdf',
        'Cache-Control': 'public, max-age=60',
      })
      .send(bytes);
  }

  @Get(':writing/:slug')
  page(@Param('writing') writing: string, @Param('slug') slug: string) {
    return this.writings.page(writing, slug);
  }
}

/** 고치는 길 — 모두 로그인한 관리자만(시험용 계정은 시험용 글만 · 서비스가 가른다) */
@Roles(UserRole.ADMIN, UserRole.TRIAL)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/admin/writings')
export class WritingsAdminController {
  constructor(private readonly writings: WritingsService) {}

  @Get('versions/:id')
  version(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: Editor },
  ) {
    return this.writings.version(req.user, id);
  }

  @Post('versions/:id/restore')
  restore(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: Editor },
  ) {
    return this.writings.restore(req.user, id);
  }

  @Delete('trial')
  clearTrial() {
    return this.writings.clearTrial().then((removed) => ({ removed }));
  }

  @Post(':writing/images')
  addImage(
    @Param('writing') writing: string,
    @Headers('content-type') mime: string,
    @Req() req: ExpressRequest & { user: Editor },
  ) {
    return this.writings.addImage(req.user, writing, mime, req.body);
  }

  @Put(':writing/pdf')
  putPdf(
    @Param('writing') writing: string,
    @Req() req: ExpressRequest & { user: Editor },
  ) {
    return this.writings.putPdf(req.user, writing, req.body);
  }

  @Get(':writing/:slug/versions')
  history(
    @Param('writing') writing: string,
    @Param('slug') slug: string,
    @Request() req: { user: Editor },
  ) {
    return this.writings.history(req.user, writing, slug);
  }

  @Put(':writing')
  save(
    @Param('writing') writing: string,
    @Body() body: { action?: unknown; items?: unknown },
    @Request() req: { user: Editor },
  ) {
    const items = body?.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 20)
      throw new BadRequestException('저장할 글이 없습니다.');
    return this.writings.save(
      req.user,
      writing,
      items.map((x: Record<string, unknown>) => ({
        slug: String(x?.slug),
        page: x?.page,
        base: x?.base,
        from: typeof x?.from === 'number' ? x.from : null,
      })),
      body.action === 'word' ? 'word' : 'edit',
    );
  }
}
