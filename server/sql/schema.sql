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
  training_days_per_week SMALLINT NOT NULL CHECK (training_days_per_week BETWEEN 2 AND 7),
  weekly_mileage_target_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  current_weekly_mileage_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  focus TEXT NOT NULL DEFAULT '',
  week_of DATE NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('base', 'build', 'peak', 'taper')),
  adaptation_style TEXT NOT NULL DEFAULT 'progressive' CHECK (adaptation_style = 'progressive'),
  goal_model TEXT NOT NULL DEFAULT 'race_pace' CHECK (goal_model = 'race_pace'),
  days_to_race INTEGER NOT NULL DEFAULT 0,
  pace_bands JSONB NOT NULL DEFAULT '{}'::jsonb,
  volume_baseline_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  progressive_streak INTEGER NOT NULL DEFAULT 0,
  fatigue_streak INTEGER NOT NULL DEFAULT 0,
  fitness JSONB NOT NULL DEFAULT '{}'::jsonb,
  sync_cursor_activity_id TEXT,
  sync_cursor_start_time TIMESTAMPTZ,
  starting_pace_sec_per_km NUMERIC(8, 2),
  starting_days_to_race INTEGER NOT NULL DEFAULT 0,
  weeks_since_start INTEGER NOT NULL DEFAULT 0,
  last_pace_blend NUMERIC(5, 4) NOT NULL DEFAULT 0,
  progression_focus TEXT NOT NULL CHECK (progression_focus IN ('volume', 'pace', 'deload')),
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
  day TEXT NOT NULL,
  session_date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('easy', 'quality', 'long', 'rest')),
  title TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT '',
  distance_km NUMERIC(8, 2),
  duration_sec INTEGER,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'completed', 'skipped')),
  prescription JSONB NOT NULL DEFAULT '{}'::jsonb,
  expectation JSONB NOT NULL DEFAULT '{}'::jsonb,
  linked_activity_id TEXT,
  last_signal TEXT CHECK (last_signal IN ('on_track', 'too_hard', 'too_easy', 'missed', 'partial', 'fatigue')),
  last_score_summary TEXT,
  last_actual_pace_sec_per_km NUMERIC(8, 2),
  extras JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, session_date)
);

CREATE TABLE IF NOT EXISTS run_activities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  athlete_id UUID NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  plan_session_id TEXT REFERENCES plan_sessions(id) ON DELETE SET NULL,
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

CREATE TABLE IF NOT EXISTS adaptation_audits (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  plan_id UUID NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES plan_sessions(id) ON DELETE SET NULL,
  activity_id TEXT REFERENCES run_activities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  signal TEXT NOT NULL CHECK (signal IN ('on_track', 'too_hard', 'too_easy', 'missed', 'partial', 'fatigue')),
  rule TEXT NOT NULL,
  summary TEXT NOT NULL,
  mutations JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS run_activities_athlete_start_time_idx
  ON run_activities (athlete_id, start_time DESC);

CREATE INDEX IF NOT EXISTS plan_sessions_plan_date_idx
  ON plan_sessions (plan_id, session_date);

CREATE INDEX IF NOT EXISTS adaptation_audits_plan_created_at_idx
  ON adaptation_audits (plan_id, created_at DESC);
