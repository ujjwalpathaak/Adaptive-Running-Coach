import { getDatabasePool } from '../helpers/database.js';
import type {
  AdaptationAuditEntry,
  EngineSession,
  ExtraRunEntry,
  PaceBands,
  PerformanceSignal,
  PlanFitness,
  ProgressionFocus,
  SyncCursor,
  TrainingPhase,
} from '../engine/types.js';

export type {
  AdaptationAuditEntry,
  EngineSession,
  ExtraRunEntry,
  PaceBands,
  PerformanceSignal,
  PlanFitness,
  ProgressionFocus,
  SyncCursor,
  TrainingPhase,
};

export type SessionType = 'easy' | 'quality' | 'long' | 'rest';
export type PlanSession = EngineSession;

export interface TrainingPlan {
  id: string;
  status: 'active';
  createdAt: string;
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
  weeklyMileageTargetKm: number;
  currentWeeklyMileageKm: number;
  focus: string;
  weekOf: string;
  phase: TrainingPhase;
  daysToRace: number;
  paceBands: PaceBands;
  volumeBaselineKm: number;
  progressiveStreak: number;
  fatigueStreak: number;
  audits: AdaptationAuditEntry[];
  adaptationStyle: 'progressive';
  goalModel: 'race_pace';
  syncCursor: SyncCursor;
  fitness: PlanFitness;
  startingPaceSecPerKm: number | null;
  startingDaysToRace: number;
  weeksSinceStart: number;
  lastPaceBlend: number;
  progressionFocus: ProgressionFocus;
  sessions: EngineSession[];
}

export type TrainingPlanRecord = Omit<TrainingPlan, 'audits' | 'sessions'> & {
  athleteId: string;
  updatedAt: string;
};
export type CreateTrainingPlanInput = Omit<
  TrainingPlanRecord,
  'id' | 'createdAt' | 'updatedAt' | 'status'
>;
export type UpdateTrainingPlanInput = Omit<
  TrainingPlanRecord,
  'id' | 'createdAt' | 'updatedAt' | 'status'
>;

interface TrainingPlanRow {
  id: string;
  athleteId: string;
  createdAt: Date;
  updatedAt: Date;
  title: string;
  raceDistanceKm: string;
  raceGoalTimeSec: number;
  targetDate: Date;
  trainingDaysPerWeek: number;
  weeklyMileageTargetKm: string;
  currentWeeklyMileageKm: string;
  focus: string;
  weekOf: Date;
  phase: TrainingPhase;
  daysToRace: number;
  paceBands: PaceBands;
  volumeBaselineKm: string;
  progressiveStreak: number;
  fatigueStreak: number;
  adaptationStyle: 'progressive';
  goalModel: 'race_pace';
  syncCursorActivityId: string | null;
  syncCursorStartTime: Date | null;
  fitness: PlanFitness;
  startingPaceSecPerKm: string | null;
  startingDaysToRace: number;
  weeksSinceStart: number;
  lastPaceBlend: string;
  progressionFocus: ProgressionFocus;
}

const PLAN_COLUMNS = `
  id,
  athlete_id AS "athleteId",
  created_at AS "createdAt",
  updated_at AS "updatedAt",
  title,
  race_distance_km AS "raceDistanceKm",
  race_goal_time_sec AS "raceGoalTimeSec",
  target_date AS "targetDate",
  training_days_per_week AS "trainingDaysPerWeek",
  weekly_mileage_target_km AS "weeklyMileageTargetKm",
  current_weekly_mileage_km AS "currentWeeklyMileageKm",
  focus,
  week_of AS "weekOf",
  phase,
  days_to_race AS "daysToRace",
  pace_bands AS "paceBands",
  volume_baseline_km AS "volumeBaselineKm",
  progressive_streak AS "progressiveStreak",
  fatigue_streak AS "fatigueStreak",
  adaptation_style AS "adaptationStyle",
  goal_model AS "goalModel",
  sync_cursor_activity_id AS "syncCursorActivityId",
  sync_cursor_start_time AS "syncCursorStartTime",
  fitness,
  starting_pace_sec_per_km AS "startingPaceSecPerKm",
  starting_days_to_race AS "startingDaysToRace",
  weeks_since_start AS "weeksSinceStart",
  last_pace_blend AS "lastPaceBlend",
  progression_focus AS "progressionFocus"
`;

function mapTrainingPlan(row: TrainingPlanRow): TrainingPlanRecord {
  return {
    id: row.id,
    athleteId: row.athleteId,
    status: 'active',
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    title: row.title,
    raceDistanceKm: Number(row.raceDistanceKm),
    raceGoalTimeSec: row.raceGoalTimeSec,
    targetDate: row.targetDate.toISOString().slice(0, 10),
    trainingDaysPerWeek: row.trainingDaysPerWeek,
    weeklyMileageTargetKm: Number(row.weeklyMileageTargetKm),
    currentWeeklyMileageKm: Number(row.currentWeeklyMileageKm),
    focus: row.focus,
    weekOf: row.weekOf.toISOString().slice(0, 10),
    phase: row.phase,
    daysToRace: row.daysToRace,
    paceBands: row.paceBands,
    volumeBaselineKm: Number(row.volumeBaselineKm),
    progressiveStreak: row.progressiveStreak,
    fatigueStreak: row.fatigueStreak,
    adaptationStyle: row.adaptationStyle,
    goalModel: row.goalModel,
    syncCursor: {
      activityId: row.syncCursorActivityId,
      startTime: row.syncCursorStartTime?.toISOString() ?? null,
    },
    fitness: row.fitness,
    startingPaceSecPerKm:
      row.startingPaceSecPerKm == null ? null : Number(row.startingPaceSecPerKm),
    startingDaysToRace: row.startingDaysToRace,
    weeksSinceStart: row.weeksSinceStart,
    lastPaceBlend: Number(row.lastPaceBlend),
    progressionFocus: row.progressionFocus,
  };
}

function planValues(input: CreateTrainingPlanInput | UpdateTrainingPlanInput) {
  return [
    input.athleteId,
    input.title,
    input.raceDistanceKm,
    input.raceGoalTimeSec,
    input.targetDate,
    input.trainingDaysPerWeek,
    input.weeklyMileageTargetKm,
    input.currentWeeklyMileageKm,
    input.focus,
    input.weekOf,
    input.phase,
    input.daysToRace,
    JSON.stringify(input.paceBands),
    input.volumeBaselineKm,
    input.progressiveStreak,
    input.fatigueStreak,
    JSON.stringify(input.fitness),
    input.syncCursor.activityId,
    input.syncCursor.startTime,
    input.startingPaceSecPerKm,
    input.startingDaysToRace,
    input.weeksSinceStart,
    input.lastPaceBlend,
    input.progressionFocus,
  ];
}

export async function createTrainingPlan(
  input: CreateTrainingPlanInput,
): Promise<TrainingPlanRecord> {
  const result = await getDatabasePool().query<TrainingPlanRow>(
    `INSERT INTO training_plans (
       athlete_id, title, race_distance_km, race_goal_time_sec, target_date,
       training_days_per_week, weekly_mileage_target_km, current_weekly_mileage_km,
       focus, week_of, phase, days_to_race, pace_bands, volume_baseline_km,
       progressive_streak, fatigue_streak, fitness, sync_cursor_activity_id,
       sync_cursor_start_time, starting_pace_sec_per_km, starting_days_to_race,
       weeks_since_start, last_pace_blend, progression_focus
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
       $13::jsonb, $14, $15, $16, $17::jsonb, $18, $19, $20,
       $21, $22, $23, $24
     )
     RETURNING ${PLAN_COLUMNS}`,
    planValues(input),
  );
  return mapTrainingPlan(result.rows[0]);
}

export async function createTrainingPlanWithSessions(
  input: CreateTrainingPlanInput,
  sessions: EngineSession[],
): Promise<{ plan: TrainingPlanRecord; sessions: EngineSession[] }> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<TrainingPlanRow>(
      `INSERT INTO training_plans (
         athlete_id, title, race_distance_km, race_goal_time_sec, target_date,
         training_days_per_week, weekly_mileage_target_km, current_weekly_mileage_km,
         focus, week_of, phase, days_to_race, pace_bands, volume_baseline_km,
         progressive_streak, fatigue_streak, fitness, sync_cursor_activity_id,
         sync_cursor_start_time, starting_pace_sec_per_km, starting_days_to_race,
         weeks_since_start, last_pace_blend, progression_focus
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
         $13::jsonb, $14, $15, $16, $17::jsonb, $18, $19, $20,
         $21, $22, $23, $24
       )
       RETURNING ${PLAN_COLUMNS}`,
      planValues(input),
    );
    const plan = result.rows[0];
    const persistedSessions: EngineSession[] = [];

    for (const session of sessions) {
      const sessionResult = await client.query<{ id: string }>(
        `INSERT INTO plan_sessions (
           plan_id, day, session_date, type, title, purpose, distance_km, duration_sec,
           completed, status, prescription, expectation, linked_activity_id, last_signal,
           last_score_summary, last_actual_pace_sec_per_km, extras
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb,
           $13, $14, $15, $16, $17::jsonb
         )
         RETURNING id`,
        [
          plan.id,
          session.day,
          session.date,
          session.type,
          session.title,
          session.purpose,
          session.distanceKm,
          session.durationSec,
          session.completed,
          session.status,
          JSON.stringify(session.prescription),
          JSON.stringify(session.expectation),
          session.linkedActivityId,
          session.lastSignal,
          session.lastScoreSummary,
          session.lastActualPaceSecPerKm,
          JSON.stringify(session.extras ?? []),
        ],
      );
      persistedSessions.push({ ...session, id: sessionResult.rows[0].id });
    }

    await client.query('COMMIT');
    return { plan: mapTrainingPlan(plan), sessions: persistedSessions };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        'Failed to persist the plan and roll back the database transaction.',
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function getTrainingPlanById(id: string): Promise<TrainingPlanRecord | null> {
  const result = await getDatabasePool().query<TrainingPlanRow>(
    `SELECT ${PLAN_COLUMNS} FROM training_plans WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  return result.rows[0] ? mapTrainingPlan(result.rows[0]) : null;
}

export async function getTrainingPlanByAthleteId(
  athleteId: string,
): Promise<TrainingPlanRecord | null> {
  const result = await getDatabasePool().query<TrainingPlanRow>(
    `SELECT ${PLAN_COLUMNS} FROM training_plans WHERE athlete_id = $1 AND deleted_at IS NULL`,
    [athleteId],
  );
  return result.rows[0] ? mapTrainingPlan(result.rows[0]) : null;
}

export async function updateTrainingPlan(
  id: string,
  input: UpdateTrainingPlanInput,
): Promise<TrainingPlanRecord | null> {
  const result = await getDatabasePool().query<TrainingPlanRow>(
    `UPDATE training_plans SET
       athlete_id = $2,
       title = $3,
       race_distance_km = $4,
       race_goal_time_sec = $5,
       target_date = $6,
       training_days_per_week = $7,
       weekly_mileage_target_km = $8,
       current_weekly_mileage_km = $9,
       focus = $10,
       week_of = $11,
       phase = $12,
       days_to_race = $13,
       pace_bands = $14::jsonb,
       volume_baseline_km = $15,
       progressive_streak = $16,
       fatigue_streak = $17,
       fitness = $18::jsonb,
       sync_cursor_activity_id = $19,
       sync_cursor_start_time = $20,
       starting_pace_sec_per_km = $21,
       starting_days_to_race = $22,
       weeks_since_start = $23,
       last_pace_blend = $24,
       progression_focus = $25,
       updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING ${PLAN_COLUMNS}`,
    [id, ...planValues(input)],
  );
  return result.rows[0] ? mapTrainingPlan(result.rows[0]) : null;
}

export async function softDeleteTrainingPlan(id: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    `UPDATE training_plans
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL`,
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

export interface PlanSessionRecord extends EngineSession {
  planId: string;
}

interface PlanSessionRow extends Omit<
  PlanSessionRecord,
  'date' | 'distanceKm' | 'durationSec' | 'lastActualPaceSecPerKm'
> {
  date: Date;
  distanceKm: string | null;
  durationSec: number | null;
  lastActualPaceSecPerKm: string | null;
}

const SESSION_COLUMNS = `
  id,
  plan_id AS "planId",
  day,
  session_date AS date,
  type,
  title,
  purpose,
  distance_km AS "distanceKm",
  duration_sec AS "durationSec",
  completed,
  status,
  prescription,
  expectation,
  linked_activity_id AS "linkedActivityId",
  last_signal AS "lastSignal",
  last_score_summary AS "lastScoreSummary",
  last_actual_pace_sec_per_km AS "lastActualPaceSecPerKm",
  extras
`;

function mapPlanSession(row: PlanSessionRow): PlanSessionRecord {
  return {
    ...row,
    date: row.date.toISOString().slice(0, 10),
    distanceKm: row.distanceKm == null ? null : Number(row.distanceKm),
    durationSec: row.durationSec,
    lastActualPaceSecPerKm:
      row.lastActualPaceSecPerKm == null ? null : Number(row.lastActualPaceSecPerKm),
  };
}

export async function createPlanSession(
  planId: string,
  session: EngineSession,
): Promise<PlanSessionRecord> {
  const result = await getDatabasePool().query<PlanSessionRow>(
    `INSERT INTO plan_sessions (
       plan_id, day, session_date, type, title, purpose, distance_km, duration_sec,
       completed, status, prescription, expectation, linked_activity_id, last_signal,
       last_score_summary, last_actual_pace_sec_per_km, extras
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb,
             $13, $14, $15, $16, $17::jsonb)
     RETURNING ${SESSION_COLUMNS}`,
    [
      planId,
      session.day,
      session.date,
      session.type,
      session.title,
      session.purpose,
      session.distanceKm,
      session.durationSec,
      session.completed,
      session.status,
      JSON.stringify(session.prescription),
      JSON.stringify(session.expectation),
      session.linkedActivityId,
      session.lastSignal,
      session.lastScoreSummary,
      session.lastActualPaceSecPerKm,
      JSON.stringify(session.extras),
    ],
  );
  return mapPlanSession(result.rows[0]);
}

export async function getPlanSessionById(id: string): Promise<PlanSessionRecord | null> {
  const result = await getDatabasePool().query<PlanSessionRow>(
    `SELECT ${SESSION_COLUMNS} FROM plan_sessions WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? mapPlanSession(result.rows[0]) : null;
}

export async function listPlanSessions(planId: string): Promise<PlanSessionRecord[]> {
  const result = await getDatabasePool().query<PlanSessionRow>(
    `SELECT ${SESSION_COLUMNS}
     FROM plan_sessions
     WHERE plan_id = $1
     ORDER BY session_date`,
    [planId],
  );
  return result.rows.map(mapPlanSession);
}

export async function updatePlanSession(
  id: string,
  planId: string,
  session: EngineSession,
): Promise<PlanSessionRecord | null> {
  const result = await getDatabasePool().query<PlanSessionRow>(
    `UPDATE plan_sessions SET
       plan_id = $2, day = $3, session_date = $4, type = $5, title = $6,
       purpose = $7, distance_km = $8, duration_sec = $9, completed = $10,
       status = $11, prescription = $12::jsonb, expectation = $13::jsonb,
       linked_activity_id = $14, last_signal = $15, last_score_summary = $16,
       last_actual_pace_sec_per_km = $17, extras = $18::jsonb, updated_at = NOW()
     WHERE id = $1
     RETURNING ${SESSION_COLUMNS}`,
    [
      id,
      planId,
      session.day,
      session.date,
      session.type,
      session.title,
      session.purpose,
      session.distanceKm,
      session.durationSec,
      session.completed,
      session.status,
      JSON.stringify(session.prescription),
      JSON.stringify(session.expectation),
      session.linkedActivityId,
      session.lastSignal,
      session.lastScoreSummary,
      session.lastActualPaceSecPerKm,
      JSON.stringify(session.extras),
    ],
  );
  return result.rows[0] ? mapPlanSession(result.rows[0]) : null;
}

export async function deletePlanSession(id: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    'DELETE FROM plan_sessions WHERE id = $1',
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

export interface PlanAuditRecord extends AdaptationAuditEntry {
  planId: string;
}

interface PlanAuditRow extends Omit<PlanAuditRecord, 'at'> {
  at: Date;
}

const AUDIT_COLUMNS = `
  id,
  plan_id AS "planId",
  session_id AS "sessionId",
  activity_id AS "activityId",
  created_at AS at,
  signal,
  rule,
  summary,
  mutations
`;

function mapPlanAudit(row: PlanAuditRow): PlanAuditRecord {
  return { ...row, at: row.at.toISOString() };
}

export async function createPlanAudit(
  audit: Omit<AdaptationAuditEntry, 'id'>,
  planId: string,
): Promise<PlanAuditRecord> {
  const result = await getDatabasePool().query<PlanAuditRow>(
    `INSERT INTO adaptation_audits (
       plan_id, session_id, activity_id, created_at, signal, rule, summary, mutations
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     RETURNING ${AUDIT_COLUMNS}`,
    [
      planId,
      audit.sessionId,
      audit.activityId,
      audit.at,
      audit.signal,
      audit.rule,
      audit.summary,
      JSON.stringify(audit.mutations),
    ],
  );
  return mapPlanAudit(result.rows[0]);
}

export async function getPlanAuditById(id: string): Promise<PlanAuditRecord | null> {
  const result = await getDatabasePool().query<PlanAuditRow>(
    `SELECT ${AUDIT_COLUMNS} FROM adaptation_audits WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? mapPlanAudit(result.rows[0]) : null;
}

export async function listPlanAudits(planId: string): Promise<PlanAuditRecord[]> {
  const result = await getDatabasePool().query<PlanAuditRow>(
    `SELECT ${AUDIT_COLUMNS}
     FROM adaptation_audits
     WHERE plan_id = $1
     ORDER BY created_at DESC`,
    [planId],
  );
  return result.rows.map(mapPlanAudit);
}

export async function deletePlanAudit(id: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    'DELETE FROM adaptation_audits WHERE id = $1',
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

export interface CreatePlanInput {
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
}

export interface EvaluateRunInput {
  activityId: string;
  startTime: string;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm?: number | null;
  avgHr?: number | null;
  lateFadeRatio?: number | null;
}

export type EvaluateRunRequest = Partial<EvaluateRunInput> & {
  activityId?: string;
};
