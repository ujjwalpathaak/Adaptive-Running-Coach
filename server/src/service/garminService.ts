import { getCacheMode } from '../helpers/redisCache.js';
import { lateFadeFromLaps } from '../engine/fade.js';
import type { EvaluateRunInput } from '../models/plan.js';
import {
  clearGarminCache as clearCachedGarminData,
  getCachedGarminRunDetail,
  getCachedGarminRuns,
} from '../garmin/cache.js';
import { isGarminConfigured } from '../garmin/client.js';

export function isGarminServiceConfigured(): boolean {
  return isGarminConfigured();
}

export function getGarminServiceStatus() {
  return {
    configured: isGarminConfigured(),
    program: 'personal',
    cache: getCacheMode(),
    docs: 'https://developer.garmin.com/gc-developer-program/overview/',
  };
}

export function getRuns(options?: {
  startDate?: string;
  endDate?: string;
  limit?: number;
  refresh?: boolean;
}) {
  return getCachedGarminRuns(options);
}

export function getRunDetail(id: string, options?: { refresh?: boolean }) {
  return getCachedGarminRunDetail(id, options);
}

export function clearCache() {
  return clearCachedGarminData();
}

export async function getEvaluateInputFromRun(activityId: string): Promise<EvaluateRunInput> {
  const { run } = await getCachedGarminRunDetail(activityId);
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
