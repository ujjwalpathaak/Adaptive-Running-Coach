import { getDatabasePool } from '../helpers/database.js';
import {
  FITNESS_DISTANCE_BUCKETS,
  FITNESS_DISTANCE_TOLERANCE_KM,
  summarizeFitnessDistances,
  type FitnessDistanceSummaryRow,
} from '../engine/distanceSummary.js';
import type { GarminRunRow } from './garmin.js';

const FITNESS_PROFILE_STATISTICS = ['Median', 'Best'] as const;

export interface FitnessActivitySyncState {
  initialSyncCompleted: boolean;
  lastActivityId: string | null;
  lastActivityStartTime: string | null;
  lastSyncedAt: string;
}

interface FitnessActivitySyncStateRow {
  initialSyncCompleted: boolean;
  lastActivityId: string | null;
  lastActivityStartTime: Date | null;
  lastSyncedAt: Date;
}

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

interface FitnessProfileSummaryRow extends Omit<FitnessDistanceSummaryRow, 'distanceKm' | 'paceSecPerKm'> {
  distanceKm: string;
  paceSecPerKm: string | null;
}

export async function ensureFitnessProfileRows(athleteId: string): Promise<boolean> {
  const values: unknown[] = [];
  const placeholders: string[] = [];

  for (const bucket of FITNESS_DISTANCE_BUCKETS) {
    for (const statistic of FITNESS_PROFILE_STATISTICS) {
      const base = values.length;
      values.push(athleteId, bucket.label, bucket.distanceKm, statistic);
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
    }
  }

  const result = await getDatabasePool().query(
    `INSERT INTO fitness_profiles (athlete_id, distance_label, distance_km, statistic)
     VALUES ${placeholders.join(', ')}
     ON CONFLICT (athlete_id, distance_km, statistic) DO NOTHING
     RETURNING athlete_id`,
    values,
  );
  return result.rowCount !== 0;
}

export async function listUnlockedFitnessProfileRows(
  athleteId: string,
): Promise<FitnessDistanceSummaryRow[]> {
  const result = await getDatabasePool().query<FitnessProfileSummaryRow>(
    `SELECT distance_label AS label,
            distance_km AS "distanceKm",
            statistic,
            time_sec AS "timeSec",
            pace_sec_per_km AS "paceSecPerKm",
            avg_hr AS "avgHr"
     FROM fitness_profiles
     WHERE athlete_id = $1 AND unlocked = TRUE
     ORDER BY distance_km,
              CASE statistic WHEN 'Median' THEN 0 ELSE 1 END`,
    [athleteId],
  );
  return result.rows.map((row) => ({
    ...row,
    distanceKm: Number(row.distanceKm),
    paceSecPerKm: row.paceSecPerKm == null ? null : Number(row.paceSecPerKm),
  }));
}

export async function listUnlockedFitnessMedianRows(
  athleteId: string,
): Promise<FitnessDistanceSummaryRow[]> {
  const rows = await listUnlockedFitnessProfileRows(athleteId);
  return rows.filter((row) => row.statistic === 'Median');
}

async function refreshFitnessProfileBuckets(
  athleteId: string,
  buckets: ReadonlyArray<(typeof FITNESS_DISTANCE_BUCKETS)[number]>,
): Promise<void> {
  const pool = getDatabasePool();
  for (const bucket of buckets) {
    const result = await pool.query<StoredFitnessRunRow>(
      `SELECT external_activity_id AS id,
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
         AND (activity_type ILIKE '%run%' OR activity_type ILIKE '%trail%')
         AND external_activity_id IS NOT NULL
         AND ABS(distance_km - $2) <= $3
       ORDER BY start_time DESC`,
      [athleteId, bucket.distanceKm, FITNESS_DISTANCE_TOLERANCE_KM],
    );
    const runs: GarminRunRow[] = result.rows.map((row) => ({
      ...row,
      startTime: row.startTime.toISOString(),
      distanceKm: Number(row.distanceKm),
      avgPaceSecPerKm:
        row.avgPaceSecPerKm == null ? null : Number(row.avgPaceSecPerKm),
    }));
    const summaries = summarizeFitnessDistances(runs).filter(
      (row) => row.distanceKm === bucket.distanceKm,
    );

    for (const statistic of FITNESS_PROFILE_STATISTICS) {
      const summary = summaries.find((row) => row.statistic === statistic);
      await pool.query(
        `UPDATE fitness_profiles
         SET unlocked = $4,
             time_sec = $5,
             pace_sec_per_km = $6,
             avg_hr = $7,
             updated_at = NOW()
         WHERE athlete_id = $1 AND distance_km = $2 AND statistic = $3`,
        [
          athleteId,
          bucket.distanceKm,
          statistic,
          summary != null,
          summary?.timeSec ?? null,
          summary?.paceSecPerKm ?? null,
          summary?.avgHr ?? null,
        ],
      );
    }
  }
}

export async function refreshFitnessProfilesForRuns(
  athleteId: string,
  runs: GarminRunRow[],
): Promise<void> {
  const buckets = FITNESS_DISTANCE_BUCKETS.filter((bucket) =>
    runs.some(
      (run) =>
        run.distanceKm > 0 &&
        Math.abs(run.distanceKm - bucket.distanceKm) <= FITNESS_DISTANCE_TOLERANCE_KM,
    ),
  );
  if (buckets.length === 0) return;

  const rowsCreated = await ensureFitnessProfileRows(athleteId);
  await refreshFitnessProfileBuckets(
    athleteId,
    rowsCreated ? FITNESS_DISTANCE_BUCKETS : buckets,
  );
}

export async function rebuildFitnessProfiles(athleteId: string): Promise<void> {
  await ensureFitnessProfileRows(athleteId);
  await refreshFitnessProfileBuckets(athleteId, FITNESS_DISTANCE_BUCKETS);
}

export async function getFitnessActivitySyncState(
  athleteId: string,
): Promise<FitnessActivitySyncState | null> {
  const result = await getDatabasePool().query<FitnessActivitySyncStateRow>(
    `SELECT initial_sync_completed AS "initialSyncCompleted",
            last_activity_id AS "lastActivityId",
            last_activity_start_time AS "lastActivityStartTime",
            last_synced_at AS "lastSyncedAt"
     FROM fitness_activity_sync_state
     WHERE athlete_id = $1`,
    [athleteId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    initialSyncCompleted: row.initialSyncCompleted,
    lastActivityId: row.lastActivityId,
    lastActivityStartTime: row.lastActivityStartTime?.toISOString() ?? null,
    lastSyncedAt: row.lastSyncedAt.toISOString(),
  };
}

export async function saveFitnessActivitySyncState(
  athleteId: string,
  state: Omit<FitnessActivitySyncState, 'lastSyncedAt'>,
): Promise<void> {
  await getDatabasePool().query(
    `INSERT INTO fitness_activity_sync_state (
       athlete_id, initial_sync_completed, last_activity_id, last_activity_start_time, last_synced_at
     )
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (athlete_id) DO UPDATE
     SET initial_sync_completed = EXCLUDED.initial_sync_completed,
         last_activity_id = EXCLUDED.last_activity_id,
         last_activity_start_time = EXCLUDED.last_activity_start_time,
         last_synced_at = NOW()`,
    [
      athleteId,
      state.initialSyncCompleted,
      state.lastActivityId,
      state.lastActivityStartTime,
    ],
  );
}

export async function persistGarminActivities(
  athleteId: string,
  runs: GarminRunRow[],
): Promise<GarminRunRow[]> {
  const validRuns = runs.filter((run) => {
    const valid =
      run.id.length > 0 &&
      Number.isFinite(Date.parse(run.startTime)) &&
      Number.isFinite(run.distanceKm) &&
      run.distanceKm > 0 &&
      Number.isFinite(run.durationSec) &&
      run.durationSec > 0;
    return valid;
  });
  const skippedCount = runs.length - validRuns.length;
  if (skippedCount > 0) {
    console.warn(`Skipped ${skippedCount} Garmin activities with invalid run data for athlete ${athleteId}.`);
  }

  const insertedIds: string[] = [];
  const chunkSize = 200;
  for (let offset = 0; offset < validRuns.length; offset += chunkSize) {
    const chunk = validRuns.slice(offset, offset + chunkSize);
    const values: unknown[] = [];
    const placeholders = chunk.map((run, index) => {
      const base = index * 9;
      values.push(
        athleteId,
        run.id,
        run.name,
        run.activityType,
        run.startTime,
        run.distanceKm,
        Math.round(run.durationSec),
        run.avgPaceSecPerKm,
        run.avgHr == null || !Number.isFinite(run.avgHr) ? null : Math.round(run.avgHr),
      );
      return `($${base + 1}, NULL, 'garmin', $${base + 2}, $${base + 3}, $${base + 4},
               $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9})`;
    });
    const result = await getDatabasePool().query<{ externalActivityId: string }>(
      `INSERT INTO run_activities (
         athlete_id, plan_session_id, source, external_activity_id, name, activity_type,
         start_time, distance_km, duration_sec, avg_pace_sec_per_km, avg_hr
       )
       VALUES ${placeholders.join(', ')}
       ON CONFLICT (athlete_id, source, external_activity_id) DO NOTHING
       RETURNING external_activity_id AS "externalActivityId"`,
      values,
    );
    insertedIds.push(...result.rows.map((row) => row.externalActivityId));
  }

  const insertedSet = new Set(insertedIds);
  const insertedRuns = validRuns.filter((run) => insertedSet.has(run.id));
  if (insertedRuns.length > 0) {
    await persistFitnessDistanceCursors(athleteId, insertedRuns);
  }
  await refreshFitnessProfilesForRuns(athleteId, validRuns);
  return insertedRuns;
}

async function persistFitnessDistanceCursors(
  athleteId: string,
  runs: GarminRunRow[],
): Promise<void> {
  const values: unknown[] = [];
  const placeholders: string[] = [];

  for (const run of runs) {
    for (const bucket of FITNESS_DISTANCE_BUCKETS) {
      if (Math.abs(run.distanceKm - bucket.distanceKm) > FITNESS_DISTANCE_TOLERANCE_KM) continue;
      const base = values.length;
      values.push(athleteId, bucket.label, bucket.distanceKm, run.id, run.startTime);
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`,
      );
    }
  }

  if (placeholders.length === 0) return;
  await getDatabasePool().query(
    `INSERT INTO fitness_distance_cursors (
       athlete_id, distance_label, distance_km, last_activity_id, last_activity_start_time
     )
     VALUES ${placeholders.join(', ')}
     ON CONFLICT (athlete_id, distance_km) DO UPDATE
     SET distance_label = EXCLUDED.distance_label,
         last_activity_id = EXCLUDED.last_activity_id,
         last_activity_start_time = EXCLUDED.last_activity_start_time,
         updated_at = NOW()
     WHERE (fitness_distance_cursors.last_activity_start_time, fitness_distance_cursors.last_activity_id)
         < (EXCLUDED.last_activity_start_time, EXCLUDED.last_activity_id)`,
    values,
  );
}

export async function getLatestStoredGarminActivity(
  athleteId: string,
): Promise<{ id: string; startTime: string } | null> {
  const result = await getDatabasePool().query<{ id: string; startTime: Date }>(
    `SELECT external_activity_id AS id, start_time AS "startTime"
     FROM run_activities
     WHERE athlete_id = $1 AND source = 'garmin' AND external_activity_id IS NOT NULL
     ORDER BY start_time DESC, external_activity_id DESC
     LIMIT 1`,
    [athleteId],
  );
  const row = result.rows[0];
  return row ? { id: row.id, startTime: row.startTime.toISOString() } : null;
}

export async function listStoredGarminActivities(athleteId: string): Promise<GarminRunRow[]> {
  const result = await getDatabasePool().query<StoredFitnessRunRow>(
    `SELECT external_activity_id AS id,
            name,
            start_time AS "startTime",
            distance_km AS "distanceKm",
            duration_sec AS "durationSec",
            avg_pace_sec_per_km AS "avgPaceSecPerKm",
            avg_hr AS "avgHr",
            activity_type AS "activityType"
     FROM run_activities
     WHERE athlete_id = $1 AND source = 'garmin' AND external_activity_id IS NOT NULL
     ORDER BY start_time DESC`,
    [athleteId],
  );
  return result.rows.map((row) => ({
    ...row,
    startTime: row.startTime.toISOString(),
    distanceKm: Number(row.distanceKm),
    avgPaceSecPerKm:
      row.avgPaceSecPerKm == null ? null : Number(row.avgPaceSecPerKm),
  }));
}
