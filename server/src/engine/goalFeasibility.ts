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

export interface GoalFeasibilitySnapshot {
  algorithmId: string;
  evaluatedAt: string;
  input: GoalFeasibilityInput;
  result: GoalFeasibilityResult;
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

function formatPace(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${s.toString().padStart(2, '0')}/km`;
}

function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}`;
  return `${m} min`;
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

/**
 * Check whether the race goal looks achievable from stored median fitness profiles
 * given days remaining. Unrealistic goals fail create with a clear error.
 *
 * Rules (bare V1):
 * - Pace: allow ~1% of current pace improvement per available week (+5% slack).
 * - Distance: if race ≫ furthest unlocked median profile, require enough weeks to build up.
 * - Goal already slower/easier than the selected median profile → always OK on pace.
 */
export function assertGoalFeasible(input: GoalFeasibilityInput): GoalFeasibilityResult {
  const goalSecPerKm = input.raceGoalTimeSec / input.raceDistanceKm;
  const weeksAvailable = Math.max(0, input.daysToRace / 7);
  const effectiveTrainingDays = Math.min(Math.max(input.trainingDaysPerWeek, 2), 4);
  // Three days/week is the baseline; cap extra frequency so gains do not scale linearly.
  const paceImprovementPerWeekFraction = (effectiveTrainingDays / 3) * 0.015;
  const maxPaceGainFraction = weeksAvailable * paceImprovementPerWeekFraction + 0.05;

  const current = input.currentPaceSecPerKm;
  const paceGapFraction =
    current > goalSecPerKm ? (current - goalSecPerKm) / current : 0;

  const reasons: string[] = [];
  const longest = input.furthestUnlockedDistanceKm;
  const distanceRatio = longest > 0 ? input.raceDistanceKm / longest : null;
  let minWeeksForPace: number | null = null;
  let minWeeksForDistance: number | null = null;

  if (input.daysToRace < 1) {
    reasons.push('Race date is in the past or today — pick a future race date.');
  }

  if (paceGapFraction > maxPaceGainFraction) {
    const neededWeeks = Math.ceil(
      Math.max(0, paceGapFraction - 0.05) / paceImprovementPerWeekFraction,
    );
    minWeeksForPace = neededWeeks;
    reasons.push(
      `Goal pace ${formatPace(goalSecPerKm)} (${formatDuration(input.raceGoalTimeSec)} for ${round1(input.raceDistanceKm)} km) needs ~${Math.round(paceGapFraction * 100)}% faster running than your ${round1(input.currentPaceDistanceKm)} km Best/Median average profile pace of ${formatPace(current)}. With ${round1(weeksAvailable)} weeks left and ${input.trainingDaysPerWeek} training days per week, a realistic ceiling is ~${Math.round(maxPaceGainFraction * 100)}% improvement (~${neededWeeks}+ weeks would be safer). Soften the goal time or pick a later race.`,
    );
  }

  // Distance build: race much longer than the furthest unlocked profile
  if (longest > 0 && input.raceDistanceKm > longest * 2.2) {
    const ratio = input.raceDistanceKm / longest;
    // Rough: ~0.15–0.2× longest per week of long-run growth toward race
    minWeeksForDistance = Math.ceil((ratio - 1) * 5);
    if (weeksAvailable < minWeeksForDistance) {
      reasons.push(
        `Race distance ${round1(input.raceDistanceKm)} km is ~${round1(ratio)}× your furthest unlocked fitness profile (${round1(longest)} km). Building that safely usually needs ~${minWeeksForDistance}+ weeks; you have ~${round1(weeksAvailable)}. Extend the timeline or choose a shorter race.`,
      );
    }
  }

  if (reasons.length > 0) {
    return {
      ok: false,
      message: `Goal looks unrealistic from your median fitness profiles. ${reasons.join(' ')}`,
      metrics: {
        paceGapFraction,
        weeksAvailable,
        trainingDaysPerWeek: input.trainingDaysPerWeek,
        paceImprovementPerWeekFraction,
        maxPaceGainFraction,
        minWeeksForPace,
        distanceRatio,
        minWeeksForDistance,
      },
    };
  }

  return {
    ok: true,
    message: `Goal is within a realistic path from your ${round1(input.currentPaceDistanceKm)} km Best/Median average profile (${formatPace(current)} → ${formatPace(goalSecPerKm)} over ~${round1(weeksAvailable)} weeks at ${input.trainingDaysPerWeek} training days per week).`,
    metrics: {
      paceGapFraction,
      weeksAvailable,
      trainingDaysPerWeek: input.trainingDaysPerWeek,
      paceImprovementPerWeekFraction,
      maxPaceGainFraction,
      minWeeksForPace,
      distanceRatio,
      minWeeksForDistance,
    },
  };
}
