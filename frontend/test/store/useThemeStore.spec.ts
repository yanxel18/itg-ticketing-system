import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('useThemeStore', () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('defaults to the system preference and applies the resolved theme', async () => {
    const { useThemeStore } = await import('../../src/store/useThemeStore');
    const state = useThemeStore.getState();
    expect(state.preference).toBe('system');
    // jsdom matchMedia does not report dark by default.
    expect(state.resolved).toBe('light');
  });

  it('persists the chosen preference and toggles the dark class', async () => {
    const { useThemeStore } = await import('../../src/store/useThemeStore');
    useThemeStore.getState().setPreference('dark');
    expect(window.localStorage.getItem('itsm-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(useThemeStore.getState().resolved).toBe('dark');

    useThemeStore.getState().setPreference('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(useThemeStore.getState().resolved).toBe('light');
  });

  it('restores a stored preference on load', async () => {
    window.localStorage.setItem('itsm-theme', 'dark');
    const { useThemeStore } = await import('../../src/store/useThemeStore');
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('ignores invalid stored values', async () => {
    window.localStorage.setItem('itsm-theme', 'neon');
    const { useThemeStore } = await import('../../src/store/useThemeStore');
    expect(useThemeStore.getState().preference).toBe('system');
  });

  it('cycleTheme walks light → dark → system → light', async () => {
    window.localStorage.setItem('itsm-theme', 'light');
    const { useThemeStore } = await import('../../src/store/useThemeStore');
    const { cycleTheme } = useThemeStore.getState();
    cycleTheme();
    expect(useThemeStore.getState().preference).toBe('dark');
    cycleTheme();
    expect(useThemeStore.getState().preference).toBe('system');
    cycleTheme();
    expect(useThemeStore.getState().preference).toBe('light');
  });
});