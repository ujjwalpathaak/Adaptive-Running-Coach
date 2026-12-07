import assert from 'node:assert/strict';
import test from 'node:test';
import { buildExpectation, buildPrescription } from './templates.js';
import type { GoalFeasibilityInput } from './goalFeasibility.js';
import {
  createEngineAlgorithms,
  type GoalFeasibilityAlgorithm,
  type WorkoutTypeAlgorithm,
} from './strategies.js';
import { buildWeeklyPlan, type WeeklyBuildInput } from './weeklyBuilder.js';

const weekInput: WeeklyBuildInput = {
  weekOf: '2025-01-06',
  weeklyKm: 30,
  trainingDays: 3,
  phase: 'build',
  paces: {
    goalSecPerKm: 300,
    easy: { minSecPerKm: 360, maxSecPerKm: 390 },
    long: { minSecPerKm: 345, maxSecPerKm: 375 },
    quality: { minSecPerKm: 285, maxSecPerKm: 315 },
  },
};

test('default strategy registry preserves the current weekly builder output', () => {
  const algorithms = createEngineAlgorithms();
  assert.deepEqual(algorithms.weeklyStructure.build(weekInput), buildWeeklyPlan(weekInput));
});

test('weekly quality session receives its allocated share for two through seven training days', () => {
  for (let trainingDays = 2; trainingDays <= 7; trainingDays += 1) {
    const week = buildWeeklyPlan({ ...weekInput, trainingDays });
    const qualitySessions = week.sessions.filter((session) => session.type === 'quality');

    if (trainingDays === 2) {
      assert.equal(qualitySessions.length, 0);
    } else {
      assert.equal(qualitySessions.length, 1, `${trainingDays} training days`);
      assert.equal(qualitySessions[0]?.distanceKm, 6.6, `${trainingDays} training days`);
    }
  }
});

test('weekly structure delegates prescriptions and expectations to the selected workout strategy', () => {
  const workoutTypes: WorkoutTypeAlgorithm = {
    id: 'test-workout-strategy',
    buildPrescription(type, distanceKm, phase, paces) {
      const current = buildPrescription(type, distanceKm, phase, paces);
      return { ...current, notes: `Custom ${type}: ${current.notes}` };
    },
    buildExpectation(type, prescription) {
      const current = buildExpectation(type, prescription);
      return { ...current, minDistancePct: type === 'rest' ? 0 : 0.75 };
    },
  };
  const algorithms = createEngineAlgorithms({ workoutTypes });
  const week = algorithms.weeklyStructure.build(weekInput);
  const easy = week.sessions.find((session) => session.type === 'easy');

  assert.ok(easy);
  assert.match(easy.prescription.notes, /^Custom easy:/);
  assert.equal(easy.expectation.minDistancePct, 0.75);
});

test('goal feasibility policy can be replaced without changing its shared inputs', () => {
  let receivedInput: GoalFeasibilityInput | null = null;
  const goalFeasibility: GoalFeasibilityAlgorithm = {
    id: 'alternate-test-policy',
    evaluate(input) {
      receivedInput = input;
      return { ok: true, message: 'accepted', metrics: { confidence: 'test' } };
    },
  };
  const algorithms = createEngineAlgorithms({ goalFeasibility });
  const input: GoalFeasibilityInput = {
    raceDistanceKm: 10,
    raceGoalTimeSec: 3600,
    daysToRace: 70,
    trainingDaysPerWeek: 3,
    currentPaceSecPerKm: 360,
    currentPaceDistanceKm: 10,
    currentProfileTimeSec: 3600,
    currentProfileMedianPaceSecPerKm: 360,
    currentProfileBestPaceSecPerKm: 360,
    recentRunsMedianPaceSecPerKm: 355,
    calibrationRunIds: ['run-1', 'run-2', 'run-3'],
    furthestUnlockedDistanceKm: 10,
  };

  const result = algorithms.goalFeasibility.evaluate(input);

  assert.equal(algorithms.goalFeasibility.id, 'alternate-test-policy');
  assert.deepEqual(receivedInput, input);
  assert.equal(result.metrics.confidence, 'test');
});
