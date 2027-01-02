import { IsEmail, IsString, Length } from 'class-validator';
import { UserRole } from '../../common/enums';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

/** 비밀번호 정하기 — 한 번 쓰는 주소의 글자와 로그인에 쓸 이메일 · 비밀번호 */
export class SetupDto {
  @IsString()
  @Length(20, 100)
  token: string;

  @IsEmail()
  email: string;

  @IsString()
  @Length(10, 72, { message: '비밀번호는 10자 이상 72자 이하로 정해 주세요.' })
  password: string;
}

export class AuthResponseDto {
  accessToken: string;
  user: {
    id: number;
    email: string;
    name: string;
    role: UserRole;
  };
}
