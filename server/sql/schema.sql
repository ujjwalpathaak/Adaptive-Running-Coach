CREATE TABLE IF NOT EXISTS athletes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_subject TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_sessions_athlete_expires_at_idx
  ON auth_sessions (athlete_id, expires_at);

CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx
  ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS garmin_connections (
  athlete_id UUID PRIMARY KEY REFERENCES athletes(id) ON DELETE CASCADE,
  encrypted_api_key TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS training_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  race_distance_km NUMERIC(8, 2) NOT NULL CHECK (race_distance_km > 0),
  race_goal_time_sec INTEGER NOT NULL CHECK (race_goal_time_sec > 0),
  target_date DATE NOT NULL,
  training_days_per_week SMALLINT NOT NULL CHECK (training_days_per_week BETWEEN 1 AND 5),
  pace_bands JSONB NOT NULL DEFAULT '{}'::jsonb,
  fitness JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS training_plans_one_active_per_athlete_idx
  ON training_plans (athlete_id)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS plan_sessions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  plan_id UUID NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('easy', 'quality', 'long', 'rest')),
  title TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  distance_km NUMERIC(8, 2),
  prescription JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, session_date)
);

CREATE TABLE IF NOT EXISTS run_activities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('garmin', 'manual')),
  external_activity_id TEXT,
  name TEXT NOT NULL,
  activity_type TEXT NOT NULL DEFAULT 'running',
  start_time TIMESTAMPTZ NOT NULL,
  distance_km NUMERIC(8, 3) NOT NULL CHECK (distance_km > 0),
  duration_sec INTEGER NOT NULL CHECK (duration_sec > 0),
  avg_pace_sec_per_km NUMERIC(8, 2),
  avg_hr SMALLINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (athlete_id, source, external_activity_id),
  CHECK (source <> 'garmin' OR external_activity_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS fitness_activity_sync_state (
  athlete_id UUID PRIMARY KEY REFERENCES athletes(id) ON DELETE CASCADE,
  initial_sync_completed BOOLEAN NOT NULL DEFAULT FALSE,
  last_activity_id TEXT,
  last_activity_start_time TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fitness_distance_cursors (
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  distance_label TEXT NOT NULL,
  distance_km NUMERIC(8, 4) NOT NULL,
  last_activity_id TEXT NOT NULL,
  last_activity_start_time TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (athlete_id, distance_km)
);

CREATE INDEX IF NOT EXISTS run_activities_athlete_start_time_idx
  ON run_activities (athlete_id, start_time DESC);

CREATE INDEX IF NOT EXISTS plan_sessions_plan_date_idx
  ON plan_sessions (plan_id, session_date);
