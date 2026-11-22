ALTER TABLE clock_display_instances
  ADD COLUMN account_id text,
  ADD COLUMN slug text UNIQUE,
  ADD COLUMN account_slot smallint,
  ADD CONSTRAINT clock_account_slot_unique UNIQUE (account_id, account_slot),
  ADD CONSTRAINT clock_account_fields CHECK (
    (account_id IS NULL AND slug IS NULL AND account_slot IS NULL)
    OR (account_id IS NOT NULL AND slug IS NOT NULL AND account_slot BETWEEN 1 AND 10 AND account_slot IS NOT NULL)
  );

CREATE UNIQUE INDEX clock_account_name_unique
  ON clock_display_instances (account_id, lower(name)) WHERE account_id IS NOT NULL;

CREATE TABLE clock_photos (
  id uuid PRIMARY KEY,
  clock_id uuid NOT NULL REFERENCES clock_display_instances(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  caption text NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 12),
  UNIQUE (clock_id, position)
);
