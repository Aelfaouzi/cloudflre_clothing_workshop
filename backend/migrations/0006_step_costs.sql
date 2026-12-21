-- Migration: 0006_step_costs
-- Extra costs (supplies, outside work…) can be added to any step, not only broderie, sfifa and packaging.
-- SQLite can't change a CHECK constraint in place, so order_costs is rebuilt.
CREATE TABLE order_costs_new (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('CUTTING','BRODERIE','SFIFA','SEWING','IRONING','QC','PACKAGING','OTHER')),
  label TEXT NOT NULL,
  worker TEXT,
  price_per_piece REAL NOT NULL DEFAULT 0,
  fixed_amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO order_costs_new (id, order_id, step, label, worker, price_per_piece, fixed_amount, created_at, updated_at)
  SELECT id, order_id, step, label, worker, price_per_piece, fixed_amount, created_at, updated_at FROM order_costs;
DROP TABLE order_costs;
ALTER TABLE order_costs_new RENAME TO order_costs;
CREATE INDEX IF NOT EXISTS idx_order_costs_order ON order_costs(order_id);
