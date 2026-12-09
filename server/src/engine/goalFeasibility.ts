import type { FitnessDistanceSummaryRow } from './distanceSummary.js';

export interface GoalFeasibilityInput {
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  daysToRace: number;
  trainingDaysPerWeek: number;
  currentPaceSecPerKm: number;
  currentPaceDistanceKm: number;
  currentProfileTimeSec: number;
  currentProfileMedianPaceSecPerKm: number;
  currentProfileBestPaceSecPerKm: number | null;
  recentRunsMedianPaceSecPerKm: number | null;
  calibrationRunIds: string[];
  furthestUnlockedDistanceKm: number;
}

export type GoalFeasibilityMetric = number | string | boolean | null;

export interface GoalFeasibilityResult {
  ok: boolean;
  message: string;
  metrics: Record<string, GoalFeasibilityMetric>;
}

export interface GoalFitnessBaseline {
  medianProfile: FitnessDistanceSummaryRow;
  bestProfile: FitnessDistanceSummaryRow | null;
  medianPaceSecPerKm: number;
  bestPaceSecPerKm: number | null;
  currentPaceSecPerKm: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function nearestMedianFitnessProfile(
  profiles: FitnessDistanceSummaryRow[],
  targetDistanceKm: number,
): FitnessDistanceSummaryRow | null {
  const medians = profiles.filter(
    (profile) =>
      profile.statistic === 'Median' &&
      profile.distanceKm > 0 &&
      profile.timeSec > 0,
  );
  medians.sort((a, b) => {
    const distanceDifference =
      Math.abs(a.distanceKm - targetDistanceKm) - Math.abs(b.distanceKm - targetDistanceKm);
    return distanceDifference || b.distanceKm - a.distanceKm;
  });
  return medians[0] ?? null;
}

export function selectGoalFitnessBaseline(
  profiles: FitnessDistanceSummaryRow[],
  targetDistanceKm: number,
): GoalFitnessBaseline | null {
  const medianProfile = nearestMedianFitnessProfile(profiles, targetDistanceKm);
  if (!medianProfile) return null;

  const pace = (profile: FitnessDistanceSummaryRow) =>
    Math.round(profile.paceSecPerKm ?? profile.timeSec / profile.distanceKm);
  const medianPaceSecPerKm = pace(medianProfile);
  const bestProfile =
    profiles.find(
      (profile) =>
        profile.statistic === 'Best' &&
        profile.distanceKm === medianProfile.distanceKm &&
        profile.timeSec > 0,
    ) ?? null;
  const bestPaceSecPerKm = bestProfile ? pace(bestProfile) : null;

  return {
    medianProfile,
    bestProfile,
    medianPaceSecPerKm,
    bestPaceSecPerKm,
    currentPaceSecPerKm: Math.round(
      (medianPaceSecPerKm + (bestPaceSecPerKm ?? medianPaceSecPerKm)) / 2,
    ),
  };
}

/** Validate goal inputs and expose the gaps without inventing universal progression limits. */
export function assertGoalFeasible(input: GoalFeasibilityInput): GoalFeasibilityResult {
  const invalidInputs =
    [
      input.raceDistanceKm,
      input.raceGoalTimeSec,
      input.daysToRace,
      input.trainingDaysPerWeek,
      input.currentPaceSecPerKm,
      input.currentPaceDistanceKm,
      input.furthestUnlockedDistanceKm,
    ].some((value) => !Number.isFinite(value)) ||
    !(input.raceDistanceKm > 0) ||
    !(input.raceGoalTimeSec > 0) ||
    !(input.currentPaceSecPerKm > 0) ||
    !(input.currentPaceDistanceKm > 0) ||
    !Number.isInteger(input.trainingDaysPerWeek) ||
    input.trainingDaysPerWeek < 1 ||
    input.trainingDaysPerWeek > 5 ||
    input.daysToRace < 1;
  if (invalidInputs) {
    return {
      ok: false,
      message: 'Goal inputs are incomplete or outside the supported plan range.',
      metrics: {
        trainingDaysPerWeek: Number.isFinite(input.trainingDaysPerWeek)
          ? input.trainingDaysPerWeek
          : null,
      },
    };
  }

  const goalSecPerKm = input.raceGoalTimeSec / input.raceDistanceKm;
  const weeksAvailable = Math.max(0, input.daysToRace / 7);
  const current = input.currentPaceSecPerKm;
  const paceGapFraction =
    current > goalSecPerKm ? (current - goalSecPerKm) / current : 0;
  const longest = input.furthestUnlockedDistanceKm;
  const distanceRatio = longest > 0 ? input.raceDistanceKm / longest : null;

  return {
    ok: true,
    message: `Planning gaps: ${round1(Math.max(0, input.raceDistanceKm - longest))} km and ${Math.max(0, Math.round(current - goalSecPerKm))} sec/km over ~${round1(weeksAvailable)} weeks. These are required targets, not guaranteed physiological gains; no universal progression ceiling is applied.`,
    metrics: {
      paceGapFraction,
      paceGapSecPerKm: Math.max(0, current - goalSecPerKm),
      distanceGapKm: round1(Math.max(0, input.raceDistanceKm - longest)),
      weeksAvailable,
      trainingDaysPerWeek: input.trainingDaysPerWeek,
      distanceRatio,
    },
  };
}
