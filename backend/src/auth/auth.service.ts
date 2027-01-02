import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { createHash, randomUUID } from 'node:crypto';
import { AdminSetupToken } from './entities/admin-setup-token.entity';
import { UserRole } from '../common/enums';
import { LoginDto, AuthResponseDto, SetupDto } from './dto/auth.dto';

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** 없는 계정도 있는 계정과 같은 시간이 걸리게 견줄 값(어떤 비밀번호와도 맞지 않는다) */
const NO_USER_HASH = bcrypt.hashSync(randomUUID(), 12);

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private jwtService: JwtService,
    @InjectRepository(AdminSetupToken)
    private setupTokens: Repository<AdminSetupToken>,
  ) {}

  register(): never {
    throw new ForbiddenException('공개 회원가입은 허용되지 않습니다.');
  }

  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const { email, password } = loginDto;

    // 사용자 찾기
    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (!user) {
      await bcrypt.compare(password, NO_USER_HASH);
      throw new UnauthorizedException('이메일 또는 비밀번호가 잘못되었습니다.');
    }

    // 비밀번호 확인
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('이메일 또는 비밀번호가 잘못되었습니다.');
    }

    // 활성 상태 확인
    if (!user.isActive) {
      throw new UnauthorizedException('비활성화된 계정입니다.');
    }

    // 토큰 생성
    const token = this.generateToken(user);

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  /**
   * 비밀번호 정하기 — 주소는 한 번만 쓰인다(쓴 표시와 계정 바꾸기가 한 묶음).
   * owner 주소로 정하면 그 계정만 관리자로 남고 다른 관리자 계정은 쉬게 한다(지우지 않는다).
   */
  async setup(dto: SetupDto): Promise<{ email: string }> {
    if (Buffer.byteLength(dto.password, 'utf8') > 72)
      throw new BadRequestException('비밀번호가 너무 깁니다(한글은 24자까지).');
    const password = await bcrypt.hash(dto.password, 12);
    return this.userRepository.manager.transaction(async (em) => {
      const used = await em
        .createQueryBuilder()
        .update(AdminSetupToken)
        .set({ usedAt: () => 'now()' })
        .where('token_hash = :h', { h: hashToken(dto.token) })
        .andWhere('used_at IS NULL AND expires_at > now()')
        .returning('purpose')
        .execute();
      const purpose = (used.raw as Array<{ purpose: string }>)[0]?.purpose;
      if (!purpose)
        throw new ForbiddenException(
          '이미 쓴 주소이거나 기한이 지난 주소입니다.',
        );
      const users = em.getRepository(User);
      const role = purpose === 'owner' ? UserRole.ADMIN : UserRole.TRIAL;
      const found = await users.findOne({ where: { email: dto.email } });
      if (found && role === UserRole.TRIAL)
        throw new ForbiddenException('이미 있는 계정입니다.');
      if (role === UserRole.ADMIN)
        await users.update({ role: UserRole.ADMIN }, { isActive: false });
      await users.save({
        ...(found ?? {
          email: dto.email,
          name: role === UserRole.ADMIN ? '관리자' : '시험용',
        }),
        password,
        role,
        isActive: true,
      });
      return { email: dto.email };
    });
  }

  async removeTrial(): Promise<{ removed: number }> {
    const r = await this.userRepository.delete({ role: UserRole.TRIAL });
    return { removed: r.affected ?? 0 };
  }

  async validateUser(userId: number): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id: userId, isActive: true },
    });
  }

  private generateToken(user: User): string {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    return this.jwtService.sign(payload);
  }
}
