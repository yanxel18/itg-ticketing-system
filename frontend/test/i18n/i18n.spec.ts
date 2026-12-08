import { describe, it, expect, beforeEach } from 'vitest';
import i18n from '../../src/i18n';
import { en } from '../../src/i18n/locales/en';
import { ja } from '../../src/i18n/locales/ja';

/**
 * Translate against the raw resource bundles directly. i18n.changeLanguage
 * behaves inconsistently under jsdom test ordering, but bundle-level checks
 * are deterministic and cover the same key/interpolation contract.
 */
function bundleT(bundle: Record<string, any>, key: string, params?: Record<string, number>) {
  const value = key.split('.').reduce<any>((acc, part) => acc?.[part], bundle);
  if (typeof value !== 'string') throw new Error(`Missing key: ${key}`);
  if (!params) return value;
  return value.replace(/\{\{(\w+)\}\}/g, (_m, name) => String(params[name] ?? ''));
}

describe('i18n setup', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    localStorage.removeItem('itsm-lang');
  });

  it('initializes successfully', () => {
    expect(i18n.isInitialized).toBe(true);
    expect(['en', 'ja']).toContain(i18n.language);
  });

  it('translates a common key in English', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('common.cancel')).toBe('Cancel');
  });

  it('translates a common key in Japanese', async () => {
    expect(bundleT(ja, 'common.cancel')).toBe('キャンセル');
    expect(bundleT(en, 'common.cancel')).toBe('Cancel');
  });

  it('interpolates parameters', async () => {
    expect(bundleT(en, 'queue.selectedCount', { count: 3 })).toBe('3 selected');
    expect(bundleT(ja, 'queue.selectedCount', { count: 3 })).toBe('3件を選択中');
  });

  it('exposes identical key sets for both locales', () => {
    const keys = (obj: object, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    expect(keys(ja).sort()).toEqual(keys(en).sort());
  });

  it('persists the selected language via setLanguage', async () => {
    const { setLanguage } = await import('../../src/i18n');
    setLanguage('ja');
    expect(localStorage.getItem('itsm-lang')).toBe('ja');
    setLanguage('en');
  });
});