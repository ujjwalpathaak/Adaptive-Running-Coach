import assert from 'node:assert/strict';
import test from 'node:test';
import type { GoalFeasibilityInput } from './goalFeasibility.js';
import {
  createEngineAlgorithms,
  type GoalFeasibilityAlgorithm,
} from './strategies.js';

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
