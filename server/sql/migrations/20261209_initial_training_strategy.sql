BEGIN;

ALTER TABLE training_plans
  DROP CONSTRAINT IF EXISTS training_plans_training_days_per_week_check;

ALTER TABLE training_plans
  DROP CONSTRAINT IF EXISTS training_plans_adaptation_style_check;

ALTER TABLE training_plans
  ADD CONSTRAINT training_plans_adaptation_style_check
  CHECK (adaptation_style IN ('progressive', 'static'));

ALTER TABLE training_plans
  ADD CONSTRAINT training_plans_training_days_per_week_check
  CHECK (
    training_days_per_week BETWEEN 1 AND 5
    OR (adaptation_style = 'progressive' AND training_days_per_week BETWEEN 6 AND 7)
  );

COMMIT;
