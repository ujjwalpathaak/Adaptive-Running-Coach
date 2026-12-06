import type { GarminRunRow } from '../models/garmin.js';
import {
  assertFitnessReady,
  lastCalibrationRuns,
  qualifyingRuns,
} from './fitness.js';

export interface ProjectedRaceTime {
  label: string;
  distanceKm: number;
  timeSec: number;
}

export interface RaceTimeProjectionAlgorithm {
  readonly id: string;
  project(medianPaceSecPerKm: number): ProjectedRaceTime[];
}

export interface FitnessRunSummary {
  id: string;
  startTime: string;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
}

export interface FitnessProfile {
  algorithmId: string;
  projectionAlgorithmId: string;
  assessedAt: string;
  currentPaceSecPerKm: number;
  longestRunKm: number;
  typicalSessionKm: number;
  qualifyingRunIds: string[];
  projections: ProjectedRaceTime[];
  confidence: 'low';
  projectionNote: string;
}

export interface FitnessProfileResult {
  ready: boolean;
  blocker: string | null;
  qualifyingRunCount: number;
  requiredRunCount: number;
  qualifyingRuns: FitnessRunSummary[];
  profile: FitnessProfile | null;
}

const REQUIRED_RUN_COUNT = 3;

const TARGET_DISTANCES = [
  { label: '5 km', distanceKm: 5 },
  { label: '10 km', distanceKm: 10 },
  { label: '15 km', distanceKm: 15 },
  { label: 'Half marathon', distanceKm: 21.0975 },
  { label: 'Marathon', distanceKm: 42.195 },
] as const;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1]! + sorted[middle]!) / 2
    : sorted[middle]!;
}

function paceForRun(run: GarminRunRow): number | null {
  if (run.avgPaceSecPerKm != null && run.avgPaceSecPerKm > 0) {
    return Math.round(run.avgPaceSecPerKm);
  }
  if (run.distanceKm > 0 && run.durationSec > 0) {
    return Math.round(run.durationSec / run.distanceKm);
  }
  return null;
}

function summarizeRun(run: GarminRunRow): FitnessRunSummary | null {
  const paceSecPerKm = paceForRun(run);
  if (paceSecPerKm == null) return null;
  return {
    id: String(run.id),
    startTime: run.startTime,
    distanceKm: run.distanceKm,
    durationSec: run.durationSec,
    paceSecPerKm,
  };
}

export class PaceExtrapolationAlgorithm implements RaceTimeProjectionAlgorithm {
  readonly id = 'median-pace-times-distance-v1';

  project(medianPaceSecPerKm: number): ProjectedRaceTime[] {
    return TARGET_DISTANCES.map(({ label, distanceKm }) => ({
      label,
      distanceKm,
      timeSec: Math.round(medianPaceSecPerKm * distanceKm),
    }));
  }
}

export function buildFitnessProfile(
  runs: GarminRunRow[],
  projectionAlgorithm: RaceTimeProjectionAlgorithm,
  algorithmId: string,
): FitnessProfileResult {
  const gate = assertFitnessReady(runs);
  const calibrationRuns = lastCalibrationRuns(runs);
  const qualifyingRunSummaries = calibrationRuns
    .map(summarizeRun)
    .filter((run): run is FitnessRunSummary => run != null);

  if (!gate.ok) {
    return {
      ready: false,
      blocker: gate.message,
      qualifyingRunCount: qualifyingRuns(runs).length,
      requiredRunCount: REQUIRED_RUN_COUNT,
      qualifyingRuns: qualifyingRunSummaries,
      profile: null,
    };
  }

  const medianPace = median(
    qualifyingRunSummaries.map((run) => run.paceSecPerKm),
  );
  if (medianPace == null) {
    return {
      ready: false,
      blocker: 'Could not calculate pace from the three qualifying Garmin runs.',
      qualifyingRunCount: qualifyingRuns(runs).length,
      requiredRunCount: REQUIRED_RUN_COUNT,
      qualifyingRuns: qualifyingRunSummaries,
      profile: null,
    };
  }

  const distances = qualifyingRunSummaries.map((run) => run.distanceKm);
  const longestRunKm = round1(Math.max(...distances));
  const typicalSessionKm = round1(
    Math.max(
      4,
      median(
        distances
          .slice()
          .sort((a, b) => a - b)
          .slice(0, -1),
      ) ?? median(distances) ?? 4,
    ),
  );

  return {
    ready: true,
    blocker: null,
    qualifyingRunCount: qualifyingRuns(runs).length,
    requiredRunCount: REQUIRED_RUN_COUNT,
    qualifyingRuns: qualifyingRunSummaries,
    profile: {
      algorithmId,
      projectionAlgorithmId: projectionAlgorithm.id,
      assessedAt: new Date().toISOString(),
      currentPaceSecPerKm: Math.round(medianPace),
      longestRunKm,
      typicalSessionKm,
      qualifyingRunIds: qualifyingRunSummaries.map((run) => run.id),
      projections: projectionAlgorithm.project(Math.round(medianPace)),
      confidence: 'low',
      projectionNote:
        'Pace extrapolation assumes your median pace from the three most recent 30+ minute runs can be held at every distance. These are rough estimates, not race predictions.',
    },
  };
}
