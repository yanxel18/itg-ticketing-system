import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma, ReferenceKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { localizedBadRequest, localizedConflict, localizedNotFound } from '../common/localized-errors';

const KEY_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

@Injectable()
export class ReferenceService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Bootstrap built-in reference values on first boot so an existing
   * database (created before V3-4) gets the seeded rows without rerunning
   * the full seed.
   */
  async onModuleInit() {
    const defaults: { kind: ReferenceKind; key: string; sortOrder: number }[] = [
      ...(['OPEN', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'] as const).map(
        (key, i) => ({ kind: ReferenceKind.TICKET_STATUS, key, sortOrder: i }),
      ),
      ...(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((key, i) => ({
        kind: ReferenceKind.TICKET_PRIORITY,
        key,
        sortOrder: i,
      })),
      ...(
        ['INFRASTRUCTURE_CLOUD', 'IDENTITY_IAM', 'NETWORK_VPN', 'ENDPOINT_HARDWARE', 'ENTERPRISE_SAAS', 'SECURITY_INCIDENT'] as const
      ).map((key, i) => ({ kind: ReferenceKind.CATEGORY, key, sortOrder: i })),
      ...(['PRODUCTION', 'STAGING', 'CORPORATE_HQ', 'REMOTE'] as const).map((key, i) => ({
        kind: ReferenceKind.ENVIRONMENT,
        key,
        sortOrder: i,
      })),
    ];
    for (const rv of defaults) {
      await this.prisma.referenceValue.upsert({
        where: { kind_key: { kind: rv.kind, key: rv.key } },
        update: {},
        create: rv,
      });
    }
  }

  findAll(kind?: ReferenceKind) {
    return this.prisma.referenceValue.findMany({
      where: kind ? { kind } : undefined,
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { key: 'asc' }],
    });
  }

  async create(input: {
    kind: ReferenceKind;
    key: string;
    label?: string;
    sortOrder?: number;
  }) {
    const key = input.key.trim().toUpperCase();
    if (!KEY_PATTERN.test(key)) localizedBadRequest('REF_KEY_INVALID');
    const existing = await this.prisma.referenceValue.findUnique({
      where: { kind_key: { kind: input.kind, key } },
    });
    if (existing) localizedConflict('REF_KEY_EXISTS', { key });
    return this.prisma.referenceValue.create({
      data: {
        kind: input.kind,
        key,
        label: input.label?.trim() ?? '',
        sortOrder: input.sortOrder ?? 999,
      },
    });
  }

  async update(
    id: string,
    data: { label?: string; sortOrder?: number; active?: boolean },
  ) {
    const existing = await this.prisma.referenceValue.findUnique({ where: { id } });
    if (!existing) localizedNotFound('REF_VALUE_NOT_FOUND', { id });
    return this.prisma.referenceValue.update({
      where: { id },
      data: {
        ...(data.label !== undefined ? { label: data.label.trim() } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });
  }

  /**
   * Soft-delete: archive instead of removing. Active tickets may still
   * reference the value, and built-in enum members must stay resolvable
   * for existing rows.
   */
  async archive(id: string) {
    const existing = await this.prisma.referenceValue.findUnique({ where: { id } });
    if (!existing) localizedNotFound('REF_VALUE_NOT_FOUND', { id });
    return this.prisma.referenceValue.update({ where: { id }, data: { active: false } });
  }

  async restore(id: string) {
    const existing = await this.prisma.referenceValue.findUnique({ where: { id } });
    if (!existing) localizedNotFound('REF_VALUE_NOT_FOUND', { id });
    return this.prisma.referenceValue.update({ where: { id }, data: { active: true } });
  }
}