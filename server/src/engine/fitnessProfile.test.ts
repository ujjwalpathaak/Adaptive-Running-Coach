import assert from 'node:assert/strict';
import test from 'node:test';
import { estimateCurrentPaceSecPerKm } from './fitness.js';
import { buildFitnessProfile, PaceExtrapolationAlgorithm } from './fitnessProfile.js';
import {
  assertGoalFeasible,
  nearestMedianFitnessProfile,
  selectGoalFitnessBaseline,
  type GoalFeasibilityInput,
} from './goalFeasibility.js';
import type { FitnessDistanceSummaryRow } from './distanceSummary.js';
import type { GarminRunRow } from '../models/garmin.js';

function run(id: string, startTime: string, distanceKm: number, pace: number): GarminRunRow {
  return {
    id,
    name: `Run ${id}`,
    startTime,
    distanceKm,
    durationSec: 30 * 60,
    avgPaceSecPerKm: pace,
    avgHr: null,
    activityType: 'running',
  };
}

const projection = new PaceExtrapolationAlgorithm();

test('fitness profile stays blocked until three qualifying runs exist', () => {
  const underThirtyMinutes = {
    ...run('short', '2026-01-01T07:00:00Z', 5, 300),
    durationSec: 1799,
  };
  const result = buildFitnessProfile(
    [
      run('1', '2026-01-03T08:00:00Z', 5, 300),
      run('2', '2026-01-02T08:00:00Z', 6, 330),
      underThirtyMinutes,
    ],
    projection,
    'test-profile',
  );

  assert.equal(result.ready, false);
  assert.equal(result.qualifyingRunCount, 2);
  assert.equal(result.requiredRunCount, 3);
  assert.match(result.blocker ?? '', /add 1 more/i);
  assert.equal(result.profile, null);
});

test('fitness profile uses median pace and produces pace-based estimates for all target distances', () => {
  const result = buildFitnessProfile(
    [
      run('newest', '2026-01-03T08:00:00Z', 10, 360),
      run('middle', '2026-01-02T08:00:00Z', 8, 330),
      run('oldest', '2026-01-01T08:00:00Z', 5, 300),
    ],
    projection,
    'test-profile',
  );

  assert.equal(result.ready, true);
  assert.equal(result.blocker, null);
  assert.equal(result.profile?.currentPaceSecPerKm, 330);
  assert.equal(result.profile?.longestRunKm, 10);
  assert.equal(result.profile?.typicalSessionKm, 6.5);
  assert.deepEqual(
    result.profile?.projections.map(({ label, timeSec }) => [label, timeSec]),
    [
      ['5 km', 1650],
      ['10 km', 3300],
      ['15 km', 4950],
      ['Half marathon', 6962],
      ['Marathon', 13924],
    ],
  );
  assert.equal(result.profile?.confidence, 'low');
});

test('fitness profile derives pace from duration and distance when Garmin pace is missing', () => {
  const runs = [
    { ...run('newest', '2026-01-03T08:00:00Z', 8, 300), durationSec: 2640, avgPaceSecPerKm: null },
    { ...run('middle', '2026-01-02T08:00:00Z', 7, 300), durationSec: 2310, avgPaceSecPerKm: null },
    { ...run('oldest', '2026-01-01T08:00:00Z', 6, 300), durationSec: 1980, avgPaceSecPerKm: null },
  ];

  const result = buildFitnessProfile(runs, projection, 'test-profile');

  assert.equal(result.ready, true);
  assert.equal(result.profile?.currentPaceSecPerKm, 330);
  assert.equal(estimateCurrentPaceSecPerKm(runs), 330);
  assert.deepEqual(result.qualifyingRuns.map((activity) => activity.paceSecPerKm), [330, 330, 330]);
});

test('plan validation selects the nearest unlocked median profile, not a best result', () => {
  const profiles: FitnessDistanceSummaryRow[] = [
    { label: '5K', distanceKm: 5, statistic: 'Best', timeSec: 1500, paceSecPerKm: 300, avgHr: null },
    { label: '10K', distanceKm: 10, statistic: 'Median', timeSec: 3300, paceSecPerKm: 330, avgHr: null },
    { label: '10K', distanceKm: 10, statistic: 'Best', timeSec: 3000, paceSecPerKm: 300, avgHr: null },
    { label: '15K', distanceKm: 15, statistic: 'Median', timeSec: 5400, paceSecPerKm: 360, avgHr: null },
  ];

  assert.equal(nearestMedianFitnessProfile(profiles, 9)?.label, '10K');
  assert.equal(selectGoalFitnessBaseline(profiles, 9)?.currentPaceSecPerKm, 315);
});

test('current goal feasibility policy returns its calculations as generic metrics', () => {
  const input: GoalFeasibilityInput = {
    raceDistanceKm: 10,
    raceGoalTimeSec: 3420,
    daysToRace: 70,
    trainingDaysPerWeek: 3,
    currentPaceSecPerKm: 360,
    currentPaceDistanceKm: 10,
    currentProfileTimeSec: 3600,
    currentProfileMedianPaceSecPerKm: 360,
    currentProfileBestPaceSecPerKm: 360,
    recentRunsMedianPaceSecPerKm: 345,
    calibrationRunIds: ['run-1', 'run-2', 'run-3'],
    furthestUnlockedDistanceKm: 10,
  };

  const result = assertGoalFeasible(input);

  assert.equal(result.ok, true);
  assert.equal(result.metrics.paceGapFraction, 0.05);
  assert.equal(result.metrics.weeksAvailable, 10);
  assert.ok(
    Math.abs(Number(result.metrics.maxPaceGainFraction) - 0.2) < Number.EPSILON,
  );
});

test('more weekly training days increase pace allowance conservatively, capped at four days', () => {
  const base: GoalFeasibilityInput = {
    raceDistanceKm: 10,
    raceGoalTimeSec: 3420,
    daysToRace: 70,
    trainingDaysPerWeek: 2,
    currentPaceSecPerKm: 360,
    currentPaceDistanceKm: 10,
    currentProfileTimeSec: 3600,
    currentProfileMedianPaceSecPerKm: 360,
    currentProfileBestPaceSecPerKm: 360,
    recentRunsMedianPaceSecPerKm: 345,
    calibrationRunIds: ['run-1', 'run-2', 'run-3'],
    furthestUnlockedDistanceKm: 10,
  };

  const twoDayResult = assertGoalFeasible(base);
  const fourDayResult = assertGoalFeasible({ ...base, trainingDaysPerWeek: 4 });
  const sevenDayResult = assertGoalFeasible({ ...base, trainingDaysPerWeek: 7 });

  assert.ok(Number(fourDayResult.metrics.maxPaceGainFraction) > Number(twoDayResult.metrics.maxPaceGainFraction));
  assert.equal(fourDayResult.metrics.maxPaceGainFraction, sevenDayResult.metrics.maxPaceGainFraction);
  assert.ok(Math.abs(Number(twoDayResult.metrics.maxPaceGainFraction) - 0.15) < Number.EPSILON);
  assert.ok(Math.abs(Number(fourDayResult.metrics.maxPaceGainFraction) - 0.25) < Number.EPSILON);
});
