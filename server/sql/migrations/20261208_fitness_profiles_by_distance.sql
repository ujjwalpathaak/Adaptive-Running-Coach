BEGIN;

DROP TABLE IF EXISTS fitness_profile_runs;
DROP TABLE IF EXISTS fitness_profile_projections;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'fitness_profiles'
      AND column_name IN ('algorithm_id', 'result')
  ) THEN
    DROP TABLE fitness_profiles;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS fitness_profiles (
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  distance_label TEXT NOT NULL,
  distance_km NUMERIC(8, 4) NOT NULL CHECK (distance_km > 0),
  statistic TEXT NOT NULL CHECK (statistic IN ('Median', 'Best')),
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  time_sec INTEGER CHECK (time_sec > 0),
  pace_sec_per_km NUMERIC(8, 2) CHECK (pace_sec_per_km > 0),
  avg_hr SMALLINT CHECK (avg_hr > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (athlete_id, distance_km, statistic)
);

COMMIT;
