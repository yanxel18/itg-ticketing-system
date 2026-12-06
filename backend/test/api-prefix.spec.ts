import { describe, it, expect } from 'vitest';
import { normalizeApiPrefix, graphQlPath } from '../src/api-prefix';

describe('normalizeApiPrefix', () => {
  it('returns empty string for unset/empty/root values', () => {
    expect(normalizeApiPrefix(undefined)).toBe('');
    expect(normalizeApiPrefix('')).toBe('');
    expect(normalizeApiPrefix('   ')).toBe('');
    expect(normalizeApiPrefix('/')).toBe('');
  });

  it('adds a leading slash when missing', () => {
    expect(normalizeApiPrefix('ticketing-api/v1')).toBe('/ticketing-api/v1');
  });

  it('strips trailing slashes', () => {
    expect(normalizeApiPrefix('/ticketing-api/v1/')).toBe('/ticketing-api/v1');
    expect(normalizeApiPrefix('/ticketing-api/v1///')).toBe(
      '/ticketing-api/v1',
    );
  });

  it('trims whitespace', () => {
    expect(normalizeApiPrefix('  /ticketing-api/v1  ')).toBe(
      '/ticketing-api/v1',
    );
  });
});

describe('graphQlPath', () => {
  it('stays at /graphql without a prefix', () => {
    expect(graphQlPath('')).toBe('/graphql');
  });

  it('mounts GraphQL under the prefix', () => {
    expect(graphQlPath('/ticketing-api/v1')).toBe(
      '/ticketing-api/v1/graphql',
    );
  });
});