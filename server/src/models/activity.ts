import { getDatabasePool } from '../helpers/database.js';
import type { GarminRunRow } from './garmin.js';

export type ActivitySource = 'garmin' | 'manual';

interface StoredFitnessRunRow {
  id: string;
  name: string;
  startTime: Date;
  distanceKm: string;
  durationSec: number;
  avgPaceSecPerKm: string | null;
  avgHr: number | null;
  activityType: string;
}

export interface Activity {
  id: string;
  athleteId: string;
  planSessionId: string | null;
  source: ActivitySource;
  externalActivityId: string | null;
  name: string;
  activityType: string;
  startTime: string;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm: number | null;
  avgHr: number | null;
  createdAt: string;
  updatedAt: string;
}

export type CreateActivityInput = Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateActivityInput = Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>;

interface ActivityRow extends Omit<
  Activity,
  'startTime' | 'distanceKm' | 'avgPaceSecPerKm' | 'avgHr' | 'createdAt' | 'updatedAt'
> {
  startTime: Date;
  distanceKm: string;
  durationSec: number;
  avgPaceSecPerKm: string | null;
  avgHr: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const ACTIVITY_COLUMNS = `
  id,
  athlete_id AS "athleteId",
  plan_session_id AS "planSessionId",
  source,
  external_activity_id AS "externalActivityId",
  name,
  activity_type AS "activityType",
  start_time AS "startTime",
  distance_km AS "distanceKm",
  duration_sec AS "durationSec",
  avg_pace_sec_per_km AS "avgPaceSecPerKm",
  avg_hr AS "avgHr",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

function mapActivity(row: ActivityRow): Activity {
  return {
    ...row,
    startTime: row.startTime.toISOString(),
    distanceKm: Number(row.distanceKm),
    avgPaceSecPerKm:
      row.avgPaceSecPerKm == null ? null : Number(row.avgPaceSecPerKm),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createActivity(input: CreateActivityInput): Promise<Activity> {
  const result = await getDatabasePool().query<ActivityRow>(
    `INSERT INTO run_activities (
       athlete_id, plan_session_id, source, external_activity_id, name,
       activity_type, start_time, distance_km, duration_sec, avg_pace_sec_per_km, avg_hr
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING ${ACTIVITY_COLUMNS}`,
    [
      input.athleteId,
      input.planSessionId,
      input.source,
      input.externalActivityId,
      input.name,
      input.activityType,
      input.startTime,
      input.distanceKm,
      input.durationSec,
      input.avgPaceSecPerKm,
      input.avgHr,
    ],
  );
  return mapActivity(result.rows[0]);
}

export async function getActivityById(id: string): Promise<Activity | null> {
  const result = await getDatabasePool().query<ActivityRow>(
    `SELECT ${ACTIVITY_COLUMNS} FROM run_activities WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? mapActivity(result.rows[0]) : null;
}

export async function listActivitiesByAthlete(
  athleteId: string,
  limit = 100,
): Promise<Activity[]> {
  const result = await getDatabasePool().query<ActivityRow>(
    `SELECT ${ACTIVITY_COLUMNS}
     FROM run_activities
     WHERE athlete_id = $1
     ORDER BY start_time DESC
     LIMIT $2`,
    [athleteId, limit],
  );
  return result.rows.map(mapActivity);
}

export async function listStoredGarminRunsSince(
  athleteId: string,
  since: string,
): Promise<GarminRunRow[]> {
  const result = await getDatabasePool().query<StoredFitnessRunRow>(
    `SELECT COALESCE(external_activity_id, id) AS id,
            name,
            start_time AS "startTime",
            distance_km AS "distanceKm",
            duration_sec AS "durationSec",
            avg_pace_sec_per_km AS "avgPaceSecPerKm",
            avg_hr AS "avgHr",
            activity_type AS "activityType"
     FROM run_activities
     WHERE athlete_id = $1
       AND source = 'garmin'
       AND start_time >= $2::timestamptz
     ORDER BY start_time DESC`,
    [athleteId, since],
  );
  return result.rows.map((row) => ({
    ...row,
    startTime: row.startTime.toISOString(),
    distanceKm: Number(row.distanceKm),
    avgPaceSecPerKm:
      row.avgPaceSecPerKm == null ? null : Number(row.avgPaceSecPerKm),
  }));
}

export async function updateActivity(
  id: string,
  input: UpdateActivityInput,
): Promise<Activity | null> {
  const result = await getDatabasePool().query<ActivityRow>(
    `UPDATE run_activities
     SET athlete_id = $2,
         plan_session_id = $3,
         source = $4,
         external_activity_id = $5,
         name = $6,
         activity_type = $7,
         start_time = $8,
         distance_km = $9,
         duration_sec = $10,
         avg_pace_sec_per_km = $11,
         avg_hr = $12,
         updated_at = NOW()
     WHERE id = $1
     RETURNING ${ACTIVITY_COLUMNS}`,
    [
      id,
      input.athleteId,
      input.planSessionId,
      input.source,
      input.externalActivityId,
      input.name,
      input.activityType,
      input.startTime,
      input.distanceKm,
      input.durationSec,
      input.avgPaceSecPerKm,
      input.avgHr,
    ],
  );
  return result.rows[0] ? mapActivity(result.rows[0]) : null;
}

export async function deleteActivity(id: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    'DELETE FROM run_activities WHERE id = $1',
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}
