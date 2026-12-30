import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';

function setAuthCookies(res: Response, tokens: { accessToken: string; refreshToken: string }) {
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  const sameSite: 'none' | 'lax' = isProd ? 'none' : 'lax';
  res.cookie('cg_access_token', tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('cg_refresh_token', tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

function clearAuthCookies(res: Response) {
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  const sameSite: 'none' | 'lax' = isProd ? 'none' : 'lax';
  res.clearCookie('cg_access_token', { path: '/', secure: isProd, sameSite });
  res.clearCookie('cg_refresh_token', { path: '/api/v1/auth', secure: isProd, sameSite });
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @RateLimit({ name: 'auth-register', capacity: 5, refillPerSecond: 0.05, keyBy: 'ip' })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto);
    setAuthCookies(res, result.tokens);
    return result;
  }

  @RateLimit({ name: 'auth-login', capacity: 10, refillPerSecond: 0.2, keyBy: 'ip' })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    setAuthCookies(res, result.tokens);
    return result;
  }

  @Post('refresh')
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      dto.refreshToken ||
      (req.cookies?.['cg_refresh_token'] as string | undefined);
    if (!token) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token missing',
      });
    }
    const result = await this.authService.refresh({ refreshToken: token });
    setAuthCookies(res, result.tokens);
    return result;
  }

  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @RateLimit({ name: 'auth-forgot-password', capacity: 3, refillPerSecond: 0.02, keyBy: 'ip' })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @RateLimit({ name: 'auth-reset-password', capacity: 5, refillPerSecond: 0.05, keyBy: 'ip' })
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    clearAuthCookies(res);
    return this.authService.logout(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }
}
