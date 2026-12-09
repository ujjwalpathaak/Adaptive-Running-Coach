BEGIN;

DELETE FROM training_plans
WHERE adaptation_style <> 'static'
   OR NOT (fitness ? 'initialStrategy');

UPDATE training_plans
SET fitness = fitness - 'note' - 'goalValidation'
WHERE fitness ? 'note' OR fitness ? 'goalValidation';

UPDATE plan_sessions
SET prescription = prescription - 'notes'
WHERE prescription ? 'notes';

ALTER TABLE training_plans
  DROP CONSTRAINT IF EXISTS training_plans_training_days_per_week_check,
  DROP CONSTRAINT IF EXISTS training_plans_adaptation_style_check,
  DROP CONSTRAINT IF EXISTS training_plans_goal_model_check,
  DROP CONSTRAINT IF EXISTS training_plans_progression_focus_check;

ALTER TABLE run_activities
  DROP COLUMN IF EXISTS plan_session_id;

ALTER TABLE plan_sessions
  DROP COLUMN IF EXISTS day,
  DROP COLUMN IF EXISTS duration_sec,
  DROP COLUMN IF EXISTS completed,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS expectation,
  DROP COLUMN IF EXISTS linked_activity_id,
  DROP COLUMN IF EXISTS last_signal,
  DROP COLUMN IF EXISTS last_score_summary,
  DROP COLUMN IF EXISTS last_actual_pace_sec_per_km,
  DROP COLUMN IF EXISTS extras;

ALTER TABLE training_plans
  DROP COLUMN IF EXISTS weekly_mileage_target_km,
  DROP COLUMN IF EXISTS current_weekly_mileage_km,
  DROP COLUMN IF EXISTS focus,
  DROP COLUMN IF EXISTS week_of,
  DROP COLUMN IF EXISTS phase,
  DROP COLUMN IF EXISTS days_to_race,
  DROP COLUMN IF EXISTS volume_baseline_km,
  DROP COLUMN IF EXISTS progressive_streak,
  DROP COLUMN IF EXISTS fatigue_streak,
  DROP COLUMN IF EXISTS adaptation_style,
  DROP COLUMN IF EXISTS goal_model,
  DROP COLUMN IF EXISTS sync_cursor_activity_id,
  DROP COLUMN IF EXISTS sync_cursor_start_time,
  DROP COLUMN IF EXISTS starting_pace_sec_per_km,
  DROP COLUMN IF EXISTS starting_days_to_race,
  DROP COLUMN IF EXISTS weeks_since_start,
  DROP COLUMN IF EXISTS last_pace_blend,
  DROP COLUMN IF EXISTS progression_focus;

ALTER TABLE training_plans
  ADD CONSTRAINT training_plans_training_days_per_week_check
  CHECK (training_days_per_week BETWEEN 1 AND 5);

DROP TABLE IF EXISTS adaptation_audits;

COMMIT;
