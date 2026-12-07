ALTER TABLE training_plans
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE training_plans
  DROP CONSTRAINT IF EXISTS training_plans_athlete_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS training_plans_one_active_per_athlete_idx
  ON training_plans (athlete_id)
  WHERE deleted_at IS NULL;
