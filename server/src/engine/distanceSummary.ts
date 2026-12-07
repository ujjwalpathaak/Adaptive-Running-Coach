import type { GarminRunRow } from '../models/garmin.js';

export const FITNESS_DISTANCE_BUCKETS = [
  { label: '5K', distanceKm: 5 },
  { label: '10K', distanceKm: 10 },
  { label: '15K', distanceKm: 15 },
  { label: '21K', distanceKm: 21.0975 },
  { label: '42K', distanceKm: 42.195 },
] as const;

export const FITNESS_DISTANCE_TOLERANCE_KM = 0.1;

export interface FitnessDistanceSummaryRow {
  label: string;
  distanceKm: number;
  statistic: 'Median' | 'Best';
  timeSec: number;
  paceSecPerKm: number | null;
  avgHr: number | null;
}

export function isRunActivityType(activityType: string): boolean {
  const key = activityType.toLowerCase();
  return key.includes('run') || key.includes('trail');
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[middle];
  return Math.round(value);
}

function medianNullable(values: Array<number | null>): number | null {
  return median(values.filter((value): value is number => value != null && Number.isFinite(value)));
}

function paceFor(run: GarminRunRow): number | null {
  if (run.avgPaceSecPerKm != null && run.avgPaceSecPerKm > 0) {
    return Math.round(run.avgPaceSecPerKm);
  }
  if (run.distanceKm > 0 && run.durationSec > 0) {
    return Math.round(run.durationSec / run.distanceKm);
  }
  return null;
}

export function summarizeFitnessDistances(
  runs: GarminRunRow[],
  toleranceKm = FITNESS_DISTANCE_TOLERANCE_KM,
): FitnessDistanceSummaryRow[] {
  const rows: FitnessDistanceSummaryRow[] = [];

  for (const bucket of FITNESS_DISTANCE_BUCKETS) {
    const matches = runs.filter(
      (run) =>
        isRunActivityType(run.activityType) &&
        run.distanceKm > 0 &&
        run.durationSec > 0 &&
        Math.abs(run.distanceKm - bucket.distanceKm) <= toleranceKm,
    );
    if (matches.length === 0) continue;

    const best = matches.reduce((current, run) =>
      run.durationSec < current.durationSec ? run : current,
    );
    rows.push({
      label: bucket.label,
      distanceKm: bucket.distanceKm,
      statistic: 'Median',
      timeSec: median(matches.map((run) => run.durationSec))!,
      paceSecPerKm: medianNullable(matches.map(paceFor)),
      avgHr: medianNullable(matches.map((run) => run.avgHr)),
    });
    rows.push({
      label: bucket.label,
      distanceKm: bucket.distanceKm,
      statistic: 'Best',
      timeSec: best.durationSec,
      paceSecPerKm: paceFor(best),
      avgHr: best.avgHr,
    });
  }

  return rows;
}
