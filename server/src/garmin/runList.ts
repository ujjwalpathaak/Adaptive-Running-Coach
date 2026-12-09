import type { GarminRunRow } from './client.js';

const INITIAL_LOOKBACK_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const CURSOR_OVERLAP_DAYS = 1;

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getGarminSyncStartDate(runs: GarminRunRow[], now = new Date()): string {
  if (runs.length === 0) {
    return isoDate(new Date(now.getTime() - INITIAL_LOOKBACK_DAYS * DAY_MS));
  }

  const latestStartTime = runs.reduce((latest, run) => {
    const startTime = Date.parse(run.startTime);
    if (!Number.isFinite(startTime)) {
      throw new Error('Stored Garmin activities contain an invalid start time.');
    }
    return Math.max(latest, startTime);
  }, Number.NEGATIVE_INFINITY);
  if (!Number.isFinite(latestStartTime)) {
    throw new Error('Stored Garmin activities contain an invalid start time.');
  }

  return isoDate(new Date(latestStartTime - CURSOR_OVERLAP_DAYS * DAY_MS));
}

export function mergeGarminRunLists(
  storedRuns: GarminRunRow[],
  fetchedRuns: GarminRunRow[],
): GarminRunRow[] {
  const runsById = new Map(storedRuns.map((run) => [run.id, run]));
  for (const run of fetchedRuns) {
    if (!runsById.has(run.id)) runsById.set(run.id, run);
  }

  return [...runsById.values()].sort(
    (a, b) =>
      Date.parse(b.startTime) - Date.parse(a.startTime) ||
      b.id.localeCompare(a.id),
  );
}
