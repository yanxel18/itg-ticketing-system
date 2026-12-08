/**
 * Seed timestamps are relative, so the demo data always looks recent
 * regardless of when the app is started. Captured once at module load so
 * every row shares one clock reading.
 */
const now = Date.now();

export const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString();