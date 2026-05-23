-- Seed initial inventory to match your current UI defaults
-- Adjust quantities if you want.

INSERT INTO inventory_items (name, qty)
VALUES
  ('Ariel', 100),
  ('Surf', 100),
  ('Tide', 100),
  ('Breeze', 100),
  ('Champion', 100),
  ('Downy', 100),
  ('Surf Fabcon', 100),
  ('Del Fabcon', 100),
  ('Champion Fabcon', 100)
ON DUPLICATE KEY UPDATE
  qty = VALUES(qty);

