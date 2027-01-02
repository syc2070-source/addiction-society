import {
  Controller,
  Post,
  Body,
  Delete,
  Get,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, SetupDto } from './dto/auth.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './roles.decorator';
import { UserRole } from '../common/enums';
import { LoginLimiter, placeOf } from './login-limiter';

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly limiter: LoginLimiter,
  ) {}

  /** 공개 회원가입은 AUTH-001 경계에서 항상 거부한다. */
  @Post('register')
  register(): never {
    return this.authService.register();
  }

  @Post('login')
  async login(
    @Body() loginDto: LoginDto,
    @Request() req: { headers: Record<string, unknown>; ip?: string },
  ) {
    const key = [placeOf(req), loginDto.email.toLowerCase()] as const;
    this.limiter.take(...key);
    const res = await this.authService.login(loginDto);
    this.limiter.clear(...key);
    return res;
  }

  /** 한 번 쓰는 주소로 관리자의 이메일과 비밀번호를 정한다(SOC-ADDICT-12 ■4) */
  @Post('setup')
  async setup(
    @Body() dto: SetupDto,
    @Request() req: { headers: Record<string, unknown>; ip?: string },
  ) {
    const key = [placeOf(req), 'setup'] as const;
    this.limiter.take(...key);
    const res = await this.authService.setup(dto);
    this.limiter.clear(...key);
    return res;
  }

  /** 시험이 끝나면 시험용 계정을 지운다 */
  @Roles(UserRole.ADMIN, UserRole.TRIAL)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Delete('trial')
  removeTrial() {
    return this.authService.removeTrial();
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@Request() req) {
    return req.user;
  }
}
