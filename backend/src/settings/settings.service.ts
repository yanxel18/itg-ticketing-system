import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { parseField } from '../common/schemas';
import { PrismaService } from '../prisma/prisma.service';
import { InAppNotificationsService } from '../in-app-notifications/in-app-notifications.service';
import { GqlSystemSettings } from './settings.types';

/** Upper bound for the SLA at-risk horizon: 7 days in minutes. */
const SLA_HORIZON_MAX = 10080;

/**
 * The horizon is a policy number stored as minutes, so the only valid values
 * are whole numbers in a sane range. GraphQL's `Int` already rejects
 * fractions/non-numbers at coercion time; the range is enforced here so a
 * negative or absurd horizon cannot be persisted through any path.
 */
const slaHorizonSchema = z
  .number({ message: 'SLA_HORIZON_INVALID' })
  .int({ message: 'SLA_HORIZON_INVALID' })
  .min(0, { message: 'SLA_HORIZON_INVALID' })
  .max(SLA_HORIZON_MAX, { message: 'SLA_HORIZON_INVALID' });

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inAppNotifications: InAppNotificationsService,
  ) {}

  /**
   * The singleton row is created on first read, so a fresh database needs no
   * seed or migration data — and a restart can never leave the row missing.
   */
  async get(): Promise<GqlSystemSettings> {
    const row = await this.prisma.systemSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
    return { slaAtRiskThresholdMinutes: row.slaAtRiskThresholdMinutes };
  }

  async updateSlaAtRiskThreshold(
    minutes: unknown,
    actorId?: string,
  ): Promise<GqlSystemSettings> {
    const value = parseField(slaHorizonSchema, minutes);
    // Read the stored value before the write so the notification can name the
    // change ("30 → 45") instead of just announcing that something changed.
    const before = await this.get();
    await this.prisma.systemSettings.upsert({
      where: { id: 1 },
      update: { slaAtRiskThresholdMinutes: value },
      create: { id: 1, slaAtRiskThresholdMinutes: value },
    });
    if (before.slaAtRiskThresholdMinutes !== value) {
      // Fire-and-forget: a notification failure must never fail the settings
      // write (same rule as the ticket event bus). The actor is excluded by
      // the service, so an admin changing their own org's horizon is not pinged.
      void this.inAppNotifications.notifySettingsChanged(
        actorId ?? null,
        `SLA at-risk horizon: ${before.slaAtRiskThresholdMinutes} → ${value} min`,
      );
    }
    return this.get();
  }
}
