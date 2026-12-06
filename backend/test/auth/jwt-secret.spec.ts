import { describe, it, expect } from 'vitest';
import { resolveJwtSecret } from '../../src/auth/jwt-secret';

describe('resolveJwtSecret', () => {
  it('returns a strong secret unchanged', () => {
    const secret = 'a'.repeat(48);
    expect(resolveJwtSecret(secret)).toBe(secret);
  });

  it('throws when the secret is missing', () => {
    expect(() => resolveJwtSecret(undefined)).toThrow(/JWT_SECRET/);
    expect(() => resolveJwtSecret('')).toThrow(/JWT_SECRET/);
  });

  it('throws for well-known weak secrets (case-insensitive)', () => {
    expect(() => resolveJwtSecret('change-me-in-production')).toThrow(
      /JWT_SECRET/,
    );
    expect(() => resolveJwtSecret('dev-secret-change-me')).toThrow(
      /JWT_SECRET/,
    );
    expect(() => resolveJwtSecret('SECRET')).toThrow(/JWT_SECRET/);
  });

  it('throws for secrets shorter than 32 characters', () => {
    expect(() => resolveJwtSecret('shortbutrandom1234567890abc')).toThrow(
      /too short/i,
    );
  });
});