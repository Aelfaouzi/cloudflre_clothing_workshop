-- Migration: 0004_team_and_stations
-- 1. Work is logged per team batch: a batch lists who worked on it, with no quantity per person.
-- 3. Every employee (not only tailors) has one or more roles at the workshop's stations.
-- 4. Finishing is split into the real stations: Ironing → Quality control → Packaging.
--
-- SQLite can't change a CHECK constraint in place, so order_progress and order_costs are rebuilt.

-- ── 3. Employee roles (comma list) ─────────────────────────────────────────────
ALTER TABLE tailors ADD COLUMN roles TEXT NOT NULL DEFAULT 'SEWING';

-- ── 1 + 4. Progress batches, without the single tailor column ───────────────────
-- Keep who sewed each existing batch before the old table goes away
CREATE TABLE _progress_workers_tmp AS
  SELECT id AS progress_id, tailor_id AS employee_id FROM order_progress WHERE tailor_id IS NOT NULL;

CREATE TABLE order_progress_new (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('BRODERIE','SFIFA','SEWING','IRONING','QC','PACKAGING')),
  pieces INTEGER NOT NULL,
  note TEXT,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO order_progress_new (id, order_id, step, pieces, note, logged_at, created_at)
  SELECT id, order_id, step, pieces, note, logged_at, created_at FROM order_progress WHERE step <> 'FINISHING';

-- A finished piece had been ironed, checked and packed: copy each finishing batch into the three stations
INSERT INTO order_progress_new (id, order_id, step, pieces, note, logged_at, created_at)
  SELECT id || '-ironing', order_id, 'IRONING', pieces, note, logged_at, created_at FROM order_progress WHERE step = 'FINISHING';
INSERT INTO order_progress_new (id, order_id, step, pieces, note, logged_at, created_at)
  SELECT id || '-qc', order_id, 'QC', pieces, note, logged_at, created_at FROM order_progress WHERE step = 'FINISHING';
INSERT INTO order_progress_new (id, order_id, step, pieces, note, logged_at, created_at)
  SELECT id || '-packaging', order_id, 'PACKAGING', pieces, note, logged_at, created_at FROM order_progress WHERE step = 'FINISHING';

DROP TABLE order_progress;
ALTER TABLE order_progress_new RENAME TO order_progress;
CREATE INDEX IF NOT EXISTS idx_order_progress_order ON order_progress(order_id);
CREATE INDEX IF NOT EXISTS idx_order_progress_logged ON order_progress(logged_at);

-- Who worked on each batch (no quantity per person: the team shares the batch)
CREATE TABLE IF NOT EXISTS order_progress_workers (
  progress_id TEXT NOT NULL REFERENCES order_progress(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL REFERENCES tailors(id),
  PRIMARY KEY (progress_id, employee_id)
);
CREATE INDEX IF NOT EXISTS idx_order_progress_workers_employee ON order_progress_workers(employee_id);

INSERT INTO order_progress_workers (progress_id, employee_id)
  SELECT progress_id, employee_id FROM _progress_workers_tmp;
DROP TABLE _progress_workers_tmp;

-- ── 4. Costs: finishing costs (labels, bags…) belong to packaging now ───────────
CREATE TABLE order_costs_new (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('BRODERIE','SFIFA','PACKAGING','OTHER')),
  label TEXT NOT NULL,
  worker TEXT,
  price_per_piece REAL NOT NULL DEFAULT 0,
  fixed_amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO order_costs_new (id, order_id, step, label, worker, price_per_piece, fixed_amount, created_at, updated_at)
  SELECT id, order_id, CASE step WHEN 'FINISHING' THEN 'PACKAGING' ELSE step END,
         label, worker, price_per_piece, fixed_amount, created_at, updated_at
  FROM order_costs;
DROP TABLE order_costs;
ALTER TABLE order_costs_new RENAME TO order_costs;
CREATE INDEX IF NOT EXISTS idx_order_costs_order ON order_costs(order_id);
