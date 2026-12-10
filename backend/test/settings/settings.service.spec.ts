import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { SettingsService } from '../../src/settings/settings.service';
import { formatMessage } from '../../src/common/api-messages';
import { createPrismaMock, type PrismaMock } from '../helpers';

describe('SettingsService', () => {
  let prisma: PrismaMock;
  let notifySettingsChanged: ReturnType<typeof vi.fn>;
  let service: SettingsService;

  beforeEach(() => {
    prisma = createPrismaMock();
    notifySettingsChanged = vi.fn();
    service = new SettingsService(
      prisma as any,
      { notifySettingsChanged } as any,
    );
  });

  it('creates the singleton row on first read and returns the default horizon', async () => {
    prisma.systemSettings.upsert.mockImplementation(async ({ create }: any) => ({
      id: 1,
      slaAtRiskThresholdMinutes: create.slaAtRiskThresholdMinutes ?? 30,
    }));

    await expect(service.get()).resolves.toEqual({ slaAtRiskThresholdMinutes: 30 });
    expect(prisma.systemSettings.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
  });

  it('returns the stored horizon on later reads', async () => {
    prisma.systemSettings.upsert.mockResolvedValue({
      id: 1,
      slaAtRiskThresholdMinutes: 2880,
    });

    await expect(service.get()).resolves.toEqual({ slaAtRiskThresholdMinutes: 2880 });
  });

  // The service upserts twice per update (write, then read-back), so the mock
  // has to behave like the row: later writes move the stored value, reads
  // return whatever is stored.
  const mockStoredRow = (initial = 30) => {
    let stored = initial;
    prisma.systemSettings.upsert.mockImplementation(async ({ update, create }: any) => {
      if (create?.slaAtRiskThresholdMinutes !== undefined) {
        stored = create.slaAtRiskThresholdMinutes;
      }
      if (update?.slaAtRiskThresholdMinutes !== undefined) {
        stored = update.slaAtRiskThresholdMinutes;
      }
      return { id: 1, slaAtRiskThresholdMinutes: stored };
    });
  };

  it('updates the horizon and returns the stored value', async () => {
    mockStoredRow();

    await expect(service.updateSlaAtRiskThreshold(45)).resolves.toEqual({
      slaAtRiskThresholdMinutes: 45,
    });
    expect(prisma.systemSettings.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      update: { slaAtRiskThresholdMinutes: 45 },
      create: { id: 1, slaAtRiskThresholdMinutes: 45 },
    });
  });

  it('accepts the range boundaries 0 and 10080', async () => {
    mockStoredRow();

    await expect(service.updateSlaAtRiskThreshold(0)).resolves.toEqual({
      slaAtRiskThresholdMinutes: 0,
    });
    await expect(service.updateSlaAtRiskThreshold(10080)).resolves.toEqual({
      slaAtRiskThresholdMinutes: 10080,
    });
  });

  it.each([
    ['negative', -1],
    ['fractional', 45.5],
    ['above the maximum', 10081],
    ['not a number', '60'],
  ])('rejects a %s horizon with the localized SLA_HORIZON_INVALID message', async (_label, bad) => {
    await expect(service.updateSlaAtRiskThreshold(bad)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.updateSlaAtRiskThreshold(bad)).rejects.toThrow(
      formatMessage('SLA_HORIZON_INVALID', 'en'),
    );
  });

  it('does not touch the database when the horizon is invalid', async () => {
    await expect(service.updateSlaAtRiskThreshold(-1)).rejects.toThrow(BadRequestException);
    expect(prisma.systemSettings.upsert).not.toHaveBeenCalled();
  });

  // V6-3: an org-wide policy change must be visible to the other admins in
  // real time, but only when the value actually moved.
  describe('admin notifications (V6-3)', () => {
    it('notifies the other admins when the horizon changes, naming the old and new value', async () => {
      mockStoredRow(30);

      await service.updateSlaAtRiskThreshold(45, 'admin-1');

      expect(notifySettingsChanged).toHaveBeenCalledWith(
        'admin-1',
        'SLA at-risk horizon: 30 → 45 min',
      );
    });

    it('passes a null actor when the caller id is unknown', async () => {
      mockStoredRow(30);

      await service.updateSlaAtRiskThreshold(45);

      expect(notifySettingsChanged).toHaveBeenCalledWith(
        null,
        'SLA at-risk horizon: 30 → 45 min',
      );
    });

    it('does not notify when the stored horizon already equals the new value', async () => {
      mockStoredRow(45);

      await service.updateSlaAtRiskThreshold(45, 'admin-1');

      expect(notifySettingsChanged).not.toHaveBeenCalled();
    });

    it('does not notify when the horizon is invalid', async () => {
      await expect(
        service.updateSlaAtRiskThreshold(-1, 'admin-1'),
      ).rejects.toThrow(BadRequestException);

      expect(notifySettingsChanged).not.toHaveBeenCalled();
    });
  });
});
