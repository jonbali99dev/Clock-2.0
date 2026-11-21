CREATE TABLE IF NOT EXISTS clock_display_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_hash text NOT NULL CHECK (length(owner_hash) = 64),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object'),
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clock_display_instances_owner_idx
  ON clock_display_instances (owner_hash, created_at, id);
