import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SettingsResolver } from '../../src/settings/settings.resolver';
import { PERMISSIONS_KEY } from '../../src/permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../../src/permissions/permission-keys';

/**
 * The resolver is a thin pass-through, but the guard metadata is the whole
 * authorization contract for the horizon (V5-18): read is open to any
 * signed-in session, write is admin-only. Pinned here so a refactor cannot
 * silently drop the guard.
 */
describe('SettingsResolver', () => {
  let settings: {
    get: ReturnType<typeof vi.fn>;
    updateSlaAtRiskThreshold: ReturnType<typeof vi.fn>;
  };
  let resolver: SettingsResolver;

  beforeEach(() => {
    vi.clearAllMocks();
    settings = {
      get: vi.fn().mockResolvedValue({ slaAtRiskThresholdMinutes: 30 }),
      updateSlaAtRiskThreshold: vi.fn().mockResolvedValue({
        slaAtRiskThresholdMinutes: 45,
      }),
    };
    resolver = new SettingsResolver(settings as any);
  });

  it('delegates the systemSettings query to the service', async () => {
    await expect(resolver.systemSettings()).resolves.toEqual({
      slaAtRiskThresholdMinutes: 30,
    });
    expect(settings.get).toHaveBeenCalledOnce();
  });

  it('delegates updateSystemSettings to the service with the raw value and the caller id', async () => {
    // The actor id feeds the V6-3 "notify the other admins" path, so the
    // resolver must pass it through instead of swallowing it.
    await expect(
      resolver.updateSystemSettings(45, { user: { sub: 'u1' } }),
    ).resolves.toEqual({
      slaAtRiskThresholdMinutes: 45,
    });
    expect(settings.updateSlaAtRiskThreshold).toHaveBeenCalledWith(45, 'u1');
  });

  it('guards the mutation with system.settingsManage and leaves the query unguarded', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, SettingsResolver.prototype.updateSystemSettings),
    ).toEqual([PERMISSIONS.SYSTEM_SETTINGS_MANAGE]);
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, SettingsResolver.prototype.systemSettings),
    ).toBeUndefined();
  });
});
