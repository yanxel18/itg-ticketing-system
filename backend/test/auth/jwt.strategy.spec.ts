import { describe, it, expect, vi } from 'vitest';
import { JwtStrategy } from '../../src/auth/strategies/jwt.strategy';

describe('JwtStrategy', () => {
  it('validate maps payload fields', async () => {
    const config = { get: vi.fn().mockReturnValue('secret') };
    const strategy = new JwtStrategy(config as any);
    const user = await strategy.validate({
      sub: 'u1',
      email: 'a@b.com',
      role: 'ADMIN',
    });
    expect(user).toEqual({ sub: 'u1', email: 'a@b.com', role: 'ADMIN' });
    expect(config.get).toHaveBeenCalledWith(
      'JWT_SECRET',
      'dev-secret-change-me',
    );
  });
});