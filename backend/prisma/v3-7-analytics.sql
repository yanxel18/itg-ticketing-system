-- V3-7: analytics DB-side aggregation support.
-- Resolution time was previously derived by scanning audit_logs.action text
-- ("Status changed X -> RESOLVED"). A real column lets the database compute
-- resolution trends, durations and medians directly.
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS "resolvedAt" TIMESTAMP;

-- Analytics mix-by queries (status / priority / category).
CREATE INDEX IF NOT EXISTS tickets_status_priority_category_idx
  ON tickets ("status", "priority", "category");

-- Resolved-trend buckets and resolution-duration aggregation.
CREATE INDEX IF NOT EXISTS tickets_resolvedAt_idx ON tickets ("resolvedAt" DESC);

-- No index is needed for the created-trend buckets: the existing
-- tickets_status_createdAt_idx already leads with createdAt, and btree
-- indexes are usable for a leading-column range scan.