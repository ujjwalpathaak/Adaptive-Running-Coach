import { assertFitnessReady, MIN_QUALIFYING_RUNS } from '../engine/fitness.js';
import {
  getFitnessWidgetCache,
  setFitnessWidgetCache,
} from '../helpers/fitnessWidgetCache.js';
import type { FitnessDistanceSummaryRow } from '../engine/distanceSummary.js';
import { getAthleteByGoogleSubject } from '../models/athlete.js';
import {
  ensureFitnessProfileRows,
  getFitnessActivitySyncState,
  getLatestStoredGarminActivity,
  listUnlockedFitnessProfileRows,
  listStoredGarminActivities,
  rebuildFitnessProfiles,
  saveFitnessActivitySyncState,
} from '../models/fitnessWidget.js';
import { getRuns, isGarminServiceConfigured } from './garminService.js';

const INITIAL_HISTORY_START_DATE = '1970-01-01';
const FITNESS_READINESS_DAYS = 90;

export interface FitnessWidgetResponse {
  garminConnected: boolean;
  ready: boolean;
  blocker: string | null;
  qualifyingRunCount: number;
  requiredRunCount: number;
  rows: FitnessDistanceSummaryRow[];
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function syncStartDate(
  state: Awaited<ReturnType<typeof getFitnessActivitySyncState>>,
): string {
  if (!state?.initialSyncCompleted) return INITIAL_HISTORY_START_DATE;

  const cursor = state.lastActivityStartTime ?? state.lastSyncedAt;
  const start = new Date(Date.parse(cursor) - 24 * 60 * 60 * 1000);
  return isoDate(start);
}

function buildWidgetResponse(
  runs: Awaited<ReturnType<typeof listStoredGarminActivities>>,
  rows: FitnessDistanceSummaryRow[],
): FitnessWidgetResponse {
  const recentCutoff = Date.now() - FITNESS_READINESS_DAYS * 24 * 60 * 60 * 1000;
  const recentRuns = runs.filter((run) => Date.parse(run.startTime) >= recentCutoff);
  const readiness = assertFitnessReady(recentRuns);

  return {
    garminConnected: true,
    ready: readiness.ok,
    blocker: readiness.ok ? null : readiness.message,
    qualifyingRunCount: readiness.qualifyingRuns.length,
    requiredRunCount: MIN_QUALIFYING_RUNS,
    rows,
  };
}

export async function getFitnessWidget(
  googleSubject: string,
  refresh = false,
): Promise<FitnessWidgetResponse> {
  if (!refresh) {
    const cached = await getFitnessWidgetCache<FitnessWidgetResponse>(googleSubject);
    if (cached) return cached;
  }

  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) throw Object.assign(new Error('Athlete profile was not found.'), { status: 404 });

  const garminConnected = await isGarminServiceConfigured(googleSubject);
  if (!garminConnected) {
    const response: FitnessWidgetResponse = {
      garminConnected: false,
      ready: false,
      blocker: 'Connect your Garmin Personal API key to build your fitness profile.',
      qualifyingRunCount: 0,
      requiredRunCount: 3,
      rows: [],
    };
    await setFitnessWidgetCache(googleSubject, response);
    return response;
  }

  const state = await getFitnessActivitySyncState(athlete.id);
  await getRuns(googleSubject, {
    startDate: syncStartDate(state),
    endDate: isoDate(new Date()),
    limit: 50,
    allPages: true,
    refresh,
  });
  const latest = await getLatestStoredGarminActivity(athlete.id);
  await saveFitnessActivitySyncState(athlete.id, {
    initialSyncCompleted: true,
    lastActivityId: latest?.id ?? null,
    lastActivityStartTime: latest?.startTime ?? null,
  });

  const rowsCreated = await ensureFitnessProfileRows(athlete.id);
  if (rowsCreated || refresh) await rebuildFitnessProfiles(athlete.id);
  const runs = await listStoredGarminActivities(athlete.id);
  const profileRows = await listUnlockedFitnessProfileRows(athlete.id);
  const response = buildWidgetResponse(runs, profileRows);
  await setFitnessWidgetCache(googleSubject, response);
  return response;
}
