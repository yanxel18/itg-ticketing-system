/**
 * TODO_V6 #V6-3 — notification display metadata (`src/store/notificationMeta.ts`).
 *
 * Two jobs:
 *  1. Coverage pin — every wire `NotificationType` must have a title key, a
 *     toast key and an icon/accent, in BOTH locale bundles. A backend type
 *     added without UI would otherwise render a blank row or an untranslated
 *     key, and the compile-time `Record<NotificationKind, …>` only guards the
 *     frontend's own mirror of the enum, not the backend's.
 *  2. `describeNotificationDetail` — the wire format mixes canonical status
 *     keys ("OLD → NEW", escalated-from, resolved terminal status) with free
 *     text. The spec pins the key mapping (including the UPPERCASE wire →
 *     lowercase i18n bridge) with a recording fake `t`, so it asserts which
 *     keys are requested rather than depending on the resolved language.
 */
import { describe, it, expect, vi } from 'vitest';
import type { TFunction } from 'i18next';

// The client module creates an ApolloClient at import time; the metadata
// module only needs types from the API layer, but `NOTIFICATION_TYPES` is a
// runtime value, so stub the client out.
vi.mock('../../src/api/client', async () => {
  const { vi } = await import('vitest');
  return {
    getToken: vi.fn(() => null),
    setToken: vi.fn(),
    apolloClient: {},
  };
});

import { NOTIFICATION_TYPES, type AppNotification } from '../../src/api/modules/notifications';
import {
  TYPE_TITLE_KEYS,
  TOAST_KEYS,
  NOTIFICATION_META,
  describeNotificationDetail,
} from '../../src/store/notificationMeta';
import { en } from '../../src/i18n/locales/en';
import { ja } from '../../src/i18n/locales/ja';

/** Resolve a dotted i18n key against a locale bundle. */
function bundleHasKey(bundle: Record<string, unknown>, key: string): boolean {
  const parts = key.split('.');
  let node: unknown = bundle;
  for (const part of parts) {
    if (node === null || typeof node !== 'object' || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string';
}

function notification(over: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'COMMENT_ADDED',
    ticketId: 'uuid-1',
    ticketNumber: 'INC-1',
    subject: 'Test ticket',
    actorName: 'Kenji',
    detail: null,
    read: false,
    createdAt: '2026-12-10T00:00:00.000Z',
    ...over,
  };
}

/** A fake `t` that records every requested key and echoes it back. */
function recordingT() {
  const calls: Array<{ key: string; options?: Record<string, unknown> }> = [];
  const t = vi.fn((key: string, options?: Record<string, unknown>) => {
    calls.push(options === undefined ? { key } : { key, options });
    return options === undefined ? key : `${key} ${JSON.stringify(options)}`;
  }) as unknown as TFunction;
  return { t, calls };
}

describe('metadata coverage against the wire enum', () => {
  it('every notification type has title, toast and display metadata', () => {
    expect(NOTIFICATION_TYPES.length).toBeGreaterThan(0);
    for (const kind of NOTIFICATION_TYPES) {
      expect(TYPE_TITLE_KEYS[kind], `no title key for ${kind}`).toBeTruthy();
      expect(TOAST_KEYS[kind], `no toast key for ${kind}`).toBeTruthy();
      expect(NOTIFICATION_META[kind], `no display meta for ${kind}`).toBeDefined();
      expect(NOTIFICATION_META[kind].icon, `no icon for ${kind}`).toBeDefined();
      // The -50/-600 accent pair is what index.css restates under `.dark`;
      // anything else ships unreadable in dark mode (the V5-19 lesson).
      expect(NOTIFICATION_META[kind].accent, `bad accent for ${kind}`).toMatch(
        /^bg-\w+-50 text-\w+-600$/,
      );
    }
  });

  it('has no metadata for a type the backend never sends', () => {
    const kinds = [...NOTIFICATION_TYPES].sort();
    expect(Object.keys(TYPE_TITLE_KEYS).sort()).toEqual(kinds);
    expect(Object.keys(TOAST_KEYS).sort()).toEqual(kinds);
    expect(Object.keys(NOTIFICATION_META).sort()).toEqual(kinds);
  });

  it('every title and toast key exists in both locale bundles', () => {
    const keys = [
      ...Object.values(TYPE_TITLE_KEYS),
      ...Object.values(TOAST_KEYS),
      'notifications.title',
      'notifications.bellLabel',
      'notifications.markAllRead',
      'notifications.viewAll',
      'notifications.empty',
      'notifications.emptyHint',
      'notifications.loadMore',
      'notifications.loadingMore',
      'notifications.unreadAria',
      'notifications.escalatedFrom',
    ];
    for (const key of keys) {
      expect(bundleHasKey(en as unknown as Record<string, unknown>, key), `en missing ${key}`).toBe(true);
      expect(bundleHasKey(ja as unknown as Record<string, unknown>, key), `ja missing ${key}`).toBe(true);
    }
  });
});

describe('describeNotificationDetail', () => {
  it('localizes both halves of a STATUS_CHANGED transition', () => {
    const { t, calls } = recordingT();
    const detail = describeNotificationDetail(t, notification({ type: 'STATUS_CHANGED', detail: 'OPEN → IN_PROGRESS' }));
    expect(detail).toBe('status.open → status.in_progress');
    // The UPPERCASE wire status bridges onto the lowercase `status.*` keys.
    expect(calls.map((c) => c.key)).toContain('status.open');
    expect(calls.map((c) => c.key)).toContain('status.in_progress');
  });

  it('handles a STATUS_CHANGED whose old status was null (bare key)', () => {
    const { t } = recordingT();
    expect(describeNotificationDetail(t, notification({ type: 'STATUS_CHANGED', detail: 'RESOLVED' }))).toBe(
      'status.resolved',
    );
  });

  it('wraps an escalation detail in the "from <status>" template', () => {
    const { t, calls } = recordingT();
    const detail = describeNotificationDetail(t, notification({ type: 'TICKET_ESCALATED', detail: 'OPEN' }));
    expect(detail).toBe('notifications.escalatedFrom {"status":"status.open"}');
    // The inner status lookup runs first; the template call wraps its result.
    const escalationCall = calls.find((c) => c.key === 'notifications.escalatedFrom');
    expect(escalationCall).toEqual({
      key: 'notifications.escalatedFrom',
      options: { status: 'status.open' },
    });
  });

  it('suppresses a RESOLVED detail that only repeats the title, keeps CLOSED', () => {
    const { t } = recordingT();
    expect(describeNotificationDetail(t, notification({ type: 'RESOLVED', detail: 'RESOLVED' }))).toBeNull();
    expect(describeNotificationDetail(t, notification({ type: 'RESOLVED', detail: 'CLOSED' }))).toBe(
      'status.closed',
    );
  });

  it('passes free text through untouched', () => {
    const { t } = recordingT();
    const comment = 'Please check the VPN config → it drops every night';
    expect(describeNotificationDetail(t, notification({ type: 'COMMENT_ADDED', detail: comment }))).toBe(
      comment,
    );
    expect(describeNotificationDetail(t, notification({ type: 'SETTINGS_CHANGED', detail: 'Horizon 30 → 45' }))).toBe(
      'Horizon 30 → 45',
    );
    expect(t).not.toHaveBeenCalled();
  });

  it('returns null for a missing detail', () => {
    const { t } = recordingT();
    expect(describeNotificationDetail(t, notification({ detail: null }))).toBeNull();
  });
});
