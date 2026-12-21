-- Migration: 0005_order_cutters
-- The cutting step names its workers like every other station (picked from the team, not typed).
-- Cutting is saved as running totals per color, so the cutters are kept on the order itself.
-- cutter_name stays for orders saved before this change.
ALTER TABLE orders ADD COLUMN cutter_ids TEXT NOT NULL DEFAULT '';
