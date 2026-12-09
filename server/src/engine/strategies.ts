import {
  assertFitnessReady,
  assessFitness,
  estimateCurrentPaceSecPerKm,
  type FitnessGateResult,
  type FitnessSnapshot,
} from './fitness.js';
import {
  buildFitnessProfile,
  PaceExtrapolationAlgorithm,
  type FitnessProfileResult,
  type RaceTimeProjectionAlgorithm,
} from './fitnessProfile.js';
import {
  assertGoalFeasible,
  type GoalFeasibilityInput,
  type GoalFeasibilityResult,
} from './goalFeasibility.js';
import {
  generateInitialTrainingStrategy,
  type InitialTrainingStrategyInput,
} from './initialTrainingStrategy.js';
import type {
  InitialTrainingStrategyResult,
  PaceBands,
} from './types.js';
import type { GarminRunRow } from '../models/garmin.js';

export interface FitnessProfileAlgorithm {
  readonly id: string;
  assertReady(runs: GarminRunRow[]): FitnessGateResult;
  estimateCurrentPace(runs: GarminRunRow[]): number | null;
  buildProfile(
    runs: GarminRunRow[],
    projectionAlgorithm: RaceTimeProjectionAlgorithm,
  ): FitnessProfileResult;
  assess(
    runs: GarminRunRow[],
    paceBands: PaceBands,
    trainingDays: number,
  ): FitnessSnapshot;
}

export interface GoalFeasibilityAlgorithm {
  readonly id: string;
  evaluate(input: GoalFeasibilityInput): GoalFeasibilityResult;
}

export interface InitialTrainingStrategyAlgorithm {
  readonly id: string;
  generate(input: InitialTrainingStrategyInput): InitialTrainingStrategyResult;
}

export interface EngineAlgorithms {
  fitnessProfile: FitnessProfileAlgorithm;
  raceTimeProjection: RaceTimeProjectionAlgorithm;
  goalFeasibility: GoalFeasibilityAlgorithm;
  initialTrainingStrategy: InitialTrainingStrategyAlgorithm;
}

export class LastThreeRunFitnessAlgorithm implements FitnessProfileAlgorithm {
  readonly id = 'last-three-runs-v1';

  assertReady(runs: GarminRunRow[]): FitnessGateResult {
    return assertFitnessReady(runs);
  }

  estimateCurrentPace(runs: GarminRunRow[]): number | null {
    return estimateCurrentPaceSecPerKm(runs);
  }

  buildProfile(
    runs: GarminRunRow[],
    projectionAlgorithm: RaceTimeProjectionAlgorithm,
  ): FitnessProfileResult {
    return buildFitnessProfile(runs, projectionAlgorithm, this.id);
  }

  assess(
    runs: GarminRunRow[],
    paceBands: PaceBands,
    trainingDays: number,
  ): FitnessSnapshot {
    return assessFitness(runs, paceBands, trainingDays);
  }
}

export class PaceGapDistanceGoalFeasibilityAlgorithm implements GoalFeasibilityAlgorithm {
  readonly id = 'informational-gap-validation-v2';

  evaluate(input: GoalFeasibilityInput): GoalFeasibilityResult {
    return assertGoalFeasible(input);
  }
}

export class RaceDateInitialTrainingStrategyAlgorithm implements InitialTrainingStrategyAlgorithm {
  readonly id = 'initial-distance-pace-deload-v1';

  generate(input: InitialTrainingStrategyInput): InitialTrainingStrategyResult {
    return generateInitialTrainingStrategy(input);
  }
}

export function createEngineAlgorithms(
  overrides: Partial<EngineAlgorithms> = {},
): EngineAlgorithms {
  return {
    fitnessProfile: overrides.fitnessProfile ?? new LastThreeRunFitnessAlgorithm(),
    raceTimeProjection: overrides.raceTimeProjection ?? new PaceExtrapolationAlgorithm(),
    goalFeasibility:
      overrides.goalFeasibility ?? new PaceGapDistanceGoalFeasibilityAlgorithm(),
    initialTrainingStrategy:
      overrides.initialTrainingStrategy ?? new RaceDateInitialTrainingStrategyAlgorithm(),
  };
}

export const defaultEngineAlgorithms = createEngineAlgorithms();
