import { describe, it, expect } from 'vitest';
import { hasPermission } from '../../src/store/permissions';

describe('hasPermission', () => {
  it('gates nothing when the session carries no permission list (demo/offline)', () => {
    expect(hasPermission(undefined, 'ticket.update')).toBe(true);
  });

  it('allows a granted key', () => {
    expect(hasPermission(['ticket.read', 'ticket.update'], 'ticket.update')).toBe(true);
  });

  it('denies a key the session was not granted', () => {
    expect(hasPermission(['ticket.read', 'ticket.create'], 'ticket.update')).toBe(false);
  });

  it('an empty list denies everything (a verified session with no grants)', () => {
    expect(hasPermission([], 'ticket.read')).toBe(false);
  });
});
