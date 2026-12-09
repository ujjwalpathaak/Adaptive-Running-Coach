import { getCacheMode } from '../helpers/redisCache.js';
import { invalidateFitnessWidgetCache } from '../helpers/fitnessWidgetCache.js';
import { decryptSecret, encryptSecret } from '../helpers/secretEncryption.js';
import { httpError } from '../helpers/httpErrors.js';
import { lateFadeFromLaps } from '../engine/fade.js';
import type { EvaluateRunInput } from '../models/plan.js';
import {
  listStoredGarminActivities,
  persistGarminActivities,
} from '../models/fitnessWidget.js';
import { getAthleteByGoogleSubject } from '../models/athlete.js';
import {
  deleteGarminConnection,
  getGarminConnection,
  getGarminConnectionMetadata,
  saveGarminConnection,
} from '../models/garminConnection.js';
import {
  clearGarminCache as clearCachedGarminData,
  getCachedStoredGarminRuns,
  getCachedGarminRunDetail,
  getCachedGarminRuns,
  invalidateStoredGarminRunsCache,
  setCachedStoredGarminRuns,
} from '../garmin/cache.js';
import { clearGarminTokenCache, verifyGarminApiKey } from '../garmin/client.js';
import { getGarminSyncStartDate, mergeGarminRunLists } from '../garmin/runList.js';

const GARMIN_PERSONAL_API_DOCS =
  'https://connect.garmin.com/app/settings/personalApiToken';

async function getAthlete(googleSubject: string) {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) throw httpError(404, 'Athlete profile was not found.');
  return athlete;
}

async function getConnectedGarmin(googleSubject: string) {
  const athlete = await getAthlete(googleSubject);
  const connection = await getGarminConnection(athlete.id);
  if (!connection) {
    throw httpError(503, 'Connect your Garmin Personal API key to access your runs.');
  }
  return {
    athleteId: athlete.id,
    apiKey: decryptSecret(connection.encryptedApiKey),
  };
}

export async function getGarminServiceStatus(googleSubject: string) {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  const connection = athlete ? await getGarminConnectionMetadata(athlete.id) : null;
  return {
    configured: Boolean(connection),
    connectedAt: connection?.connectedAt ?? null,
    program: 'personal',
    cache: getCacheMode(),
    docs: GARMIN_PERSONAL_API_DOCS,
  };
}

export async function connectGarmin(googleSubject: string, apiKey: string) {
  const athlete = await getAthlete(googleSubject);
  const encryptedApiKey = encryptSecret(apiKey);
  try {
    await verifyGarminApiKey(apiKey);
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      (err as { status: number }).status === 401
    ) {
      throw httpError(400, 'Garmin rejected this Personal API key.');
    }
    throw err;
  }
  const connection = await saveGarminConnection(athlete.id, encryptedApiKey);
  clearGarminTokenCache(athlete.id);
  await clearCachedGarminData(athlete.id);
  await invalidateFitnessWidgetCache(googleSubject);
  return { connected: true, connectedAt: connection.connectedAt };
}

export async function disconnectGarmin(googleSubject: string) {
  const athlete = await getAthlete(googleSubject);
  const disconnected = await deleteGarminConnection(athlete.id);
  clearGarminTokenCache(athlete.id);
  await clearCachedGarminData(athlete.id);
  await invalidateFitnessWidgetCache(googleSubject);
  return { disconnected };
}

export async function isGarminServiceConfigured(googleSubject: string): Promise<boolean> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) return false;
  return Boolean(await getGarminConnectionMetadata(athlete.id));
}

export async function getRuns(
  googleSubject: string,
  options?: {
    startDate?: string;
    endDate?: string;
    limit?: number;
    allPages?: boolean;
    refresh?: boolean;
  },
) {
  const { athleteId, apiKey } = await getConnectedGarmin(googleSubject);
  const result = await getCachedGarminRuns({
    ...options,
    athleteId,
    apiKey,
  });
  const cachedStoredRuns = await getCachedStoredGarminRuns(athleteId);
  const cachedRunIds = new Set(cachedStoredRuns?.map((run) => run.id) ?? []);
  const mayInsertRuns = result.runs.some((run) => !cachedRunIds.has(run.id));
  if (mayInsertRuns) await invalidateStoredGarminRunsCache(athleteId);

  const insertedRuns = await persistGarminActivities(athleteId, result.runs);
  if (insertedRuns.length > 0) await invalidateFitnessWidgetCache(googleSubject);
  return { ...result, newRunsCount: insertedRuns.length };
}

async function loadStoredGarminRuns(athleteId: string) {
  const cached = await getCachedStoredGarminRuns(athleteId);
  if (cached != null) return cached;

  const runs = await listStoredGarminActivities(athleteId);
  await setCachedStoredGarminRuns(athleteId, runs);
  return runs;
}

export async function getGarminRunsPage(googleSubject: string) {
  const athlete = await getAthlete(googleSubject);
  const [connection, storedRuns] = await Promise.all([
    getGarminConnectionMetadata(athlete.id),
    loadStoredGarminRuns(athlete.id),
  ]);
  const setupUrl = GARMIN_PERSONAL_API_DOCS;

  if (!connection) {
    return { configured: false, setupUrl, runs: storedRuns };
  }

  try {
    const now = new Date();
    const endDate = now.toISOString().slice(0, 10);
    const result = await getRuns(googleSubject, {
      startDate: getGarminSyncStartDate(storedRuns, now),
      endDate,
      limit: 50,
      allPages: true,
      refresh: true,
    });
    const runs = mergeGarminRunLists(storedRuns, result.runs);
    if (result.runs.length > 0) {
      await setCachedStoredGarminRuns(athlete.id, runs);
    }
    return { configured: true, setupUrl, runs };
  } catch (error) {
    return {
      configured: true,
      setupUrl,
      runs: storedRuns,
      syncError: error instanceof Error ? error.message : 'Could not sync Garmin activities.',
    };
  }
}

export async function getRunDetail(
  googleSubject: string,
  id: string,
  options?: { refresh?: boolean },
) {
  const { athleteId, apiKey } = await getConnectedGarmin(googleSubject);
  return getCachedGarminRunDetail(athleteId, apiKey, id, options);
}

export async function clearCache(googleSubject: string) {
  const athlete = await getAthlete(googleSubject);
  const result = await clearCachedGarminData(athlete.id);
  return { ...result, store: getCacheMode() };
}

export async function getEvaluateInputFromRun(
  googleSubject: string,
  activityId: string,
): Promise<EvaluateRunInput> {
  const { run } = await getRunDetail(googleSubject, activityId);
  const distanceKm = Number(run.performance.distanceKm ?? 0);
  const durationSec = Number(run.performance.durationSec ?? 0);
  const avgPaceSecPerKm =
    run.performance.avgPaceSecPerKm == null
      ? null
      : Number(run.performance.avgPaceSecPerKm);
  const avgHr = run.heartRate.average == null ? null : Number(run.heartRate.average);
  const lateFadeRatio = lateFadeFromLaps(
    (run.laps ?? []).map((lap) => ({
      durationSec: lap.durationSec,
      distanceKm: lap.distanceKm,
    })),
  );

  return {
    activityId: String(run.id),
    startTime: String(run.startTimeLocal ?? run.startTimeGmt ?? new Date().toISOString()),
    distanceKm,
    durationSec,
    avgPaceSecPerKm,
    avgHr,
    lateFadeRatio,
  };
}
