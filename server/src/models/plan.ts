import { getDatabasePool } from '../helpers/database.js';
import type {
  EngineSession,
  PaceBands,
  PlanFitness,
} from '../engine/types.js';

export interface TrainingPlan {
  id: string;
  createdAt: string;
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
  paceBands: PaceBands;
  fitness: PlanFitness;
  sessions: EngineSession[];
}

export interface CreatePlanInput {
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
}

export type TrainingPlanRecord = Omit<TrainingPlan, 'sessions'>;

export type CreateTrainingPlanInput = Omit<
  TrainingPlanRecord,
  'id' | 'createdAt'
> & { athleteId: string };

interface TrainingPlanRow {
  id: string;
  createdAt: Date;
  title: string;
  raceDistanceKm: string;
  raceGoalTimeSec: number;
  targetDate: Date;
  trainingDaysPerWeek: number;
  paceBands: PaceBands;
  fitness: PlanFitness;
}

const PLAN_COLUMNS = `
  id,
  created_at AS "createdAt",
  title,
  race_distance_km AS "raceDistanceKm",
  race_goal_time_sec AS "raceGoalTimeSec",
  target_date AS "targetDate",
  training_days_per_week AS "trainingDaysPerWeek",
  pace_bands AS "paceBands",
  fitness
`;

function mapTrainingPlan(row: TrainingPlanRow): TrainingPlanRecord {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    title: row.title,
    raceDistanceKm: Number(row.raceDistanceKm),
    raceGoalTimeSec: row.raceGoalTimeSec,
    targetDate: row.targetDate.toISOString().slice(0, 10),
    trainingDaysPerWeek: row.trainingDaysPerWeek,
    paceBands: row.paceBands,
    fitness: row.fitness,
  };
}

interface PlanSessionRow extends Omit<EngineSession, 'date' | 'distanceKm'> {
  date: Date;
  distanceKm: string | null;
}

const SESSION_COLUMNS = `
  id,
  session_date AS date,
  type,
  title,
  purpose,
  distance_km AS "distanceKm",
  prescription
`;

function mapPlanSession(row: PlanSessionRow): EngineSession {
  return {
    ...row,
    date: row.date.toISOString().slice(0, 10),
    distanceKm: row.distanceKm == null ? null : Number(row.distanceKm),
  };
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
         training_days_per_week, pace_bands, fitness
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
       RETURNING ${PLAN_COLUMNS}`,
      [
        input.athleteId,
        input.title,
        input.raceDistanceKm,
        input.raceGoalTimeSec,
        input.targetDate,
        input.trainingDaysPerWeek,
        JSON.stringify(input.paceBands),
        JSON.stringify(input.fitness),
      ],
    );
    const plan = result.rows[0];
    const persistedSessions: EngineSession[] = [];

    for (const session of sessions) {
      const sessionResult = await client.query<{ id: string }>(
        `INSERT INTO plan_sessions (
           plan_id, session_date, type, title, purpose, distance_km, prescription
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id`,
        [
          plan.id,
          session.date,
          session.type,
          session.title,
          session.purpose,
          session.distanceKm,
          JSON.stringify(session.prescription),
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

export async function getTrainingPlanByAthleteId(
  athleteId: string,
): Promise<TrainingPlanRecord | null> {
  const result = await getDatabasePool().query<TrainingPlanRow>(
    `SELECT ${PLAN_COLUMNS}
     FROM training_plans
     WHERE athlete_id = $1 AND deleted_at IS NULL`,
    [athleteId],
  );
  return result.rows[0] ? mapTrainingPlan(result.rows[0]) : null;
}

export async function listPlanSessions(planId: string): Promise<EngineSession[]> {
  const result = await getDatabasePool().query<PlanSessionRow>(
    `SELECT ${SESSION_COLUMNS}
     FROM plan_sessions
     WHERE plan_id = $1
     ORDER BY session_date`,
    [planId],
  );
  return result.rows.map(mapPlanSession);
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
