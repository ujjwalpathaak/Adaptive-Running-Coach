import { FITNESS_WINDOW_DAYS } from '../engine/fitness.js';
import type { FitnessDistanceSummaryRow } from '../engine/distanceSummary.js';
import { defaultEngineAlgorithms } from '../engine/strategies.js';
import type { FitnessProfileResult } from '../engine/fitnessProfile.js';
import { getAthleteByGoogleSubject } from '../models/athlete.js';
import { listStoredGarminRunsSince } from '../models/activity.js';
import type { GarminRunRow } from '../models/garmin.js';
import {
  ensureFitnessProfileRows,
  listUnlockedFitnessProfileRows,
  rebuildFitnessProfiles,
} from '../models/fitnessWidget.js';
import { getRuns, isGarminServiceConfigured } from './garminService.js';

const FITNESS_LOOKBACK_DAYS = Math.max(90, FITNESS_WINDOW_DAYS + 2);

function isoDateDaysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function loadFitnessRuns(
  googleSubject: string,
  refresh = false,
): Promise<GarminRunRow[]> {
  const { runs } = await getRuns(googleSubject, {
    startDate: isoDateDaysAgo(FITNESS_LOOKBACK_DAYS),
    limit: 80,
    refresh,
  });
  return runs;
}

export async function loadStoredPlanFitnessData(googleSubject: string): Promise<{
  athleteId: string;
  runs: GarminRunRow[];
  fitnessProfiles: FitnessDistanceSummaryRow[];
}> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) throw Object.assign(new Error('Athlete profile was not found.'), { status: 404 });

  const since = new Date(Date.now() - FITNESS_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const rowsCreated = await ensureFitnessProfileRows(athlete.id);
  if (rowsCreated) await rebuildFitnessProfiles(athlete.id);

  const [runs, fitnessProfiles] = await Promise.all([
    listStoredGarminRunsSince(athlete.id, since),
    listUnlockedFitnessProfileRows(athlete.id),
  ]);
  return { athleteId: athlete.id, runs, fitnessProfiles };
}

export interface FitnessCheckResponse extends FitnessProfileResult {
  garminConnected: boolean;
}

export async function getFitnessCheck(
  googleSubject: string,
  refresh = false,
): Promise<FitnessCheckResponse> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) throw Object.assign(new Error('Athlete profile was not found.'), { status: 404 });

  const garminConnected = await isGarminServiceConfigured(googleSubject);
  if (!garminConnected) {
    return {
      garminConnected: false,
      ready: false,
      blocker: 'Connect your Garmin Personal API key to start the fitness check.',
      qualifyingRunCount: 0,
      requiredRunCount: 3,
      qualifyingRuns: [],
      profile: null,
    };
  }

  const runs = await loadFitnessRuns(googleSubject, refresh);
  const result: FitnessProfileResult = defaultEngineAlgorithms.fitnessProfile.buildProfile(
    runs,
    defaultEngineAlgorithms.raceTimeProjection,
  );
  return { garminConnected: true, ...result };
}
