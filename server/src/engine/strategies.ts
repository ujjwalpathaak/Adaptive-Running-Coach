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
  buildWeekTowardGoal,
  resolveProgressionFocus,
  type ProgressionInput,
  type ProgressionWeek,
} from './progression.js';
import { detectFatigue, scoreSession } from './scorer.js';
import { buildExpectation, buildPrescription } from './templates.js';
import {
  buildWeeklyPlan,
  type WeeklyBuildInput,
  type WeeklyBuildResult,
} from './weeklyBuilder.js';
import type { GarminRunRow } from '../models/garmin.js';
import type {
  EngineSession,
  PaceBands,
  PerformanceSignal,
  ProgressionFocus,
  RunActual,
  SessionExpectation,
  SessionPrescription,
  SessionScore,
  SessionType,
  TrainingPhase,
} from './types.js';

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
    raceDistanceKm: number,
    trainingDays: number,
  ): FitnessSnapshot;
}

export interface GoalFeasibilityAlgorithm {
  readonly id: string;
  evaluate(input: GoalFeasibilityInput): GoalFeasibilityResult;
}

export interface PlanProgressionAlgorithm {
  readonly id: string;
  resolveFocus(weeksSinceStart: number): ProgressionFocus;
  buildWeek(input: ProgressionInput): ProgressionWeek;
}

export interface WorkoutTypeAlgorithm {
  readonly id: string;
  buildPrescription(
    type: SessionType,
    distanceKm: number | null,
    phase: TrainingPhase,
    paces: PaceBands,
  ): SessionPrescription;
  buildExpectation(type: SessionType, prescription: SessionPrescription): SessionExpectation;
}

export interface WeeklyStructureAlgorithm {
  readonly id: string;
  build(input: WeeklyBuildInput): WeeklyBuildResult;
}

export interface RunEvaluationAlgorithm {
  readonly id: string;
  score(session: EngineSession, run: RunActual): SessionScore;
  detectFatigue(signals: PerformanceSignal[]): boolean;
}

export interface EngineAlgorithms {
  fitnessProfile: FitnessProfileAlgorithm;
  raceTimeProjection: RaceTimeProjectionAlgorithm;
  goalFeasibility: GoalFeasibilityAlgorithm;
  progression: PlanProgressionAlgorithm;
  workoutTypes: WorkoutTypeAlgorithm;
  weeklyStructure: WeeklyStructureAlgorithm;
  runEvaluation: RunEvaluationAlgorithm;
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
    raceDistanceKm: number,
    trainingDays: number,
  ): FitnessSnapshot {
    return assessFitness(runs, paceBands, raceDistanceKm, trainingDays);
  }
}

export class PaceGapDistanceGoalFeasibilityAlgorithm implements GoalFeasibilityAlgorithm {
  readonly id = 'pace-gap-distance-v1';

  evaluate(input: GoalFeasibilityInput): GoalFeasibilityResult {
    return assertGoalFeasible(input);
  }
}

export class CyclicPlanProgressionAlgorithm implements PlanProgressionAlgorithm {
  readonly id = 'volume-pace-deload-cycle-v1';

  resolveFocus(weeksSinceStart: number): ProgressionFocus {
    return resolveProgressionFocus(weeksSinceStart);
  }

  buildWeek(input: ProgressionInput): ProgressionWeek {
    return buildWeekTowardGoal(input);
  }
}

export class PhaseBasedWorkoutTypeAlgorithm implements WorkoutTypeAlgorithm {
  readonly id = 'phase-based-workouts-v1';

  buildPrescription(
    type: SessionType,
    distanceKm: number | null,
    phase: TrainingPhase,
    paces: PaceBands,
  ): SessionPrescription {
    return buildPrescription(type, distanceKm, phase, paces);
  }

  buildExpectation(type: SessionType, prescription: SessionPrescription): SessionExpectation {
    return buildExpectation(type, prescription);
  }
}

export class BasicWeeklyStructureAlgorithm implements WeeklyStructureAlgorithm {
  readonly id = 'distributed-week-v1';

  constructor(private readonly workouts: WorkoutTypeAlgorithm) {}

  build(input: WeeklyBuildInput): WeeklyBuildResult {
    return buildWeeklyPlan(input, this.workouts);
  }
}

export class PaceAndDistanceRunEvaluationAlgorithm implements RunEvaluationAlgorithm {
  readonly id = 'pace-distance-signals-v1';

  score(session: EngineSession, run: RunActual): SessionScore {
    return scoreSession(session, run);
  }

  detectFatigue(signals: PerformanceSignal[]): boolean {
    return detectFatigue(signals);
  }
}

export function createEngineAlgorithms(
  overrides: Partial<EngineAlgorithms> = {},
): EngineAlgorithms {
  const workoutTypes = overrides.workoutTypes ?? new PhaseBasedWorkoutTypeAlgorithm();

  return {
    fitnessProfile: overrides.fitnessProfile ?? new LastThreeRunFitnessAlgorithm(),
    raceTimeProjection: overrides.raceTimeProjection ?? new PaceExtrapolationAlgorithm(),
    goalFeasibility: overrides.goalFeasibility ?? new PaceGapDistanceGoalFeasibilityAlgorithm(),
    progression: overrides.progression ?? new CyclicPlanProgressionAlgorithm(),
    workoutTypes,
    weeklyStructure:
      overrides.weeklyStructure ?? new BasicWeeklyStructureAlgorithm(workoutTypes),
    runEvaluation: overrides.runEvaluation ?? new PaceAndDistanceRunEvaluationAlgorithm(),
  };
}

export const defaultEngineAlgorithms = createEngineAlgorithms();
