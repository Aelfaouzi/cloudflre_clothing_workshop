-- Migration: 0003_orders_workflow
-- Store orders that move through 8 production steps:
--   1 Fabric · 2 Order · 3 Cutting · 4 Broderie · 5 Sfifa & Aâkad · 6 Sewing · 7 Finishing · 8 Ready & delivery
-- Every step's progress is saved as rows, so the whole flow of work is kept and can be audited.
-- The old job_orders tables are left untouched.

-- Tailor experience level (junior / experienced / senior)
ALTER TABLE tailors ADD COLUMN level TEXT NOT NULL DEFAULT 'junior';

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  store_name TEXT NOT NULL,
  model_type TEXT NOT NULL,
  design_name TEXT NOT NULL,
  due_date TEXT,
  meters_per_piece REAL NOT NULL DEFAULT 0,
  -- [{ "color": "Emerald", "sizes": { "SM": 8, "MD": 14, ... } }]
  lines_json TEXT NOT NULL DEFAULT '[]',
  -- comma list of optional steps this model does not need: BRODERIE, SFIFA
  skipped_steps TEXT NOT NULL DEFAULT '',
  cutter_name TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','COMPLETED','CANCELED')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Step 1 (fabric bought / taken from stock) and step 3 (cutting) — one row per color
CREATE TABLE IF NOT EXISTS order_fabrics (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  color TEXT NOT NULL,
  fabric_id TEXT REFERENCES fabrics(id) ON DELETE SET NULL,
  fabric_type TEXT,
  supplier TEXT,
  meters_bought REAL NOT NULL DEFAULT 0,
  cost_per_meter REAL NOT NULL DEFAULT 0,
  pieces_cut INTEGER NOT NULL DEFAULT 0,
  meters_used REAL NOT NULL DEFAULT 0,
  meters_wasted REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Steps 4–7: every batch of pieces logged at a step (sewing batches name the tailor)
CREATE TABLE IF NOT EXISTS order_progress (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('BRODERIE','SFIFA','SEWING','FINISHING')),
  pieces INTEGER NOT NULL,
  tailor_id TEXT REFERENCES tailors(id),
  note TEXT,
  logged_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Outside work and supplies (broderie, sfifa, aâkad, finishing, thread, zips…)
CREATE TABLE IF NOT EXISTS order_costs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (step IN ('BRODERIE','SFIFA','FINISHING','OTHER')),
  label TEXT NOT NULL,
  worker TEXT,
  price_per_piece REAL NOT NULL DEFAULT 0,
  fixed_amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Step 6: tailors sewing on the order and the days they spent on it
CREATE TABLE IF NOT EXISTS order_tailors (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  tailor_id TEXT NOT NULL REFERENCES tailors(id),
  days_worked REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Step 8: deliveries to the store
CREATE TABLE IF NOT EXISTS order_deliveries (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  delivery_number TEXT NOT NULL,
  pieces INTEGER NOT NULL,
  delivered_at TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Weekly pay
CREATE TABLE IF NOT EXISTS tailor_advances (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  tailor_id TEXT NOT NULL REFERENCES tailors(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  given_at TEXT NOT NULL,
  note TEXT,
  payroll_run_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  week_start TEXT NOT NULL,
  week_end TEXT NOT NULL,
  total REAL NOT NULL,
  paid_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Snapshot of what each tailor was paid (kept even if the tailor is later deleted)
CREATE TABLE IF NOT EXISTS payroll_items (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  tailor_id TEXT NOT NULL,
  tailor_name TEXT NOT NULL,
  level TEXT NOT NULL,
  base_pay REAL NOT NULL,
  advances REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_number_tenant ON orders(tenant_id, order_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_order_fabrics_color ON order_fabrics(order_id, color);
CREATE INDEX IF NOT EXISTS idx_order_fabrics_fabric ON order_fabrics(fabric_id);
CREATE INDEX IF NOT EXISTS idx_order_progress_order ON order_progress(order_id);
CREATE INDEX IF NOT EXISTS idx_order_progress_tailor ON order_progress(tailor_id, logged_at);
CREATE INDEX IF NOT EXISTS idx_order_costs_order ON order_costs(order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_order_tailors_unique ON order_tailors(order_id, tailor_id);
CREATE INDEX IF NOT EXISTS idx_order_tailors_tailor ON order_tailors(tailor_id);
CREATE INDEX IF NOT EXISTS idx_order_deliveries_order ON order_deliveries(order_id);
CREATE INDEX IF NOT EXISTS idx_tailor_advances_tenant ON tailor_advances(tenant_id, payroll_run_id);
CREATE INDEX IF NOT EXISTS idx_tailor_advances_tailor ON tailor_advances(tailor_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payroll_runs_week ON payroll_runs(tenant_id, week_start);
CREATE INDEX IF NOT EXISTS idx_payroll_items_run ON payroll_items(run_id);
