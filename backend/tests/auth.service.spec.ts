import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from '../src/modules/auth/auth.service';

describe('AuthService', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mockPrisma: Record<string, any> = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> => cb(mockPrisma)),
  };
  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    verifyAsync: jest.fn(),
  } as unknown as JwtService;
  const mockAudit = { log: jest.fn() };

  let authService: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    authService = new AuthService(mockPrisma as never, mockJwt, mockAudit as never);
  });

  it('rejects duplicate email registration', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'test@example.com' });
    await expect(
      authService.register({
        email: 'test@example.com',
        password: 'Password123!',
        fullName: 'Aarav Sharma',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects login for suspended users', async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'test@example.com',
      passwordHash: hash,
      role: UserRole.USER,
      status: AccountStatus.SUSPENDED,
    });
    await expect(
      authService.login({ email: 'test@example.com', password: 'Password123!' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
