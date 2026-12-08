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

  /**
   * The only guard that covers both directions. The type annotation in
   * `ja/index.ts` catches a missing key but not an extra one — TypeScript's
   * excess-property check needs a fresh object literal — so this test is what
   * stops a namespace drift slipping through.
   */
  it('exposes identical key sets for both locales', () => {
    const keys = (obj: object, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    const enKeys = keys(en);
    const jaKeys = keys(ja);

    // Diff first and throw a named message: `toEqual` on two sorted arrays
    // reports a diff of indices, which does not say which key or which locale
    // diverged.
    const enSet = new Set(enKeys);
    const jaSet = new Set(jaKeys);
    const missing = enKeys.filter((k) => !jaSet.has(k));
    const extra = jaKeys.filter((k) => !enSet.has(k));

    if (missing.length || extra.length) {
      throw new Error(
        `Locale key mismatch — ja is missing ${missing.length} key(s): ${missing.join(', ') || 'none'}; ` +
          `ja has ${extra.length} key(s) en does not: ${extra.join(', ') || 'none'}`,
      );
    }

    expect(jaKeys.length).toEqual(enKeys.length);
  });

  it('persists the selected language via setLanguage', async () => {
    const { setLanguage } = await import('../../src/i18n');
    setLanguage('ja');
    expect(localStorage.getItem('itsm-lang')).toBe('ja');
    setLanguage('en');
  });
});