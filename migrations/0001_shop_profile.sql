ALTER TABLE shops
  ADD COLUMN IF NOT EXISTS app_username TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS shops_app_username_lower_unique
  ON shops (LOWER(app_username))
  WHERE app_username IS NOT NULL AND app_username <> '';
