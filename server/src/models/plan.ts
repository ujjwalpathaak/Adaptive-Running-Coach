import type {
  AdaptationAuditEntry,
  EngineSession,
  ExtraRunEntry,
  PaceBands,
  PerformanceSignal,
  PlanFitness,
  ProgressionFocus,
  SyncCursor,
  TrainingPhase,
} from '../engine/types.js';

export type {
  AdaptationAuditEntry,
  EngineSession,
  ExtraRunEntry,
  PaceBands,
  PerformanceSignal,
  PlanFitness,
  ProgressionFocus,
  SyncCursor,
  TrainingPhase,
};

export type SessionType = 'easy' | 'quality' | 'long' | 'rest';
export type PlanSession = EngineSession;

export interface TrainingPlan {
  id: string;
  status: 'active';
  createdAt: string;
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
  weeklyMileageTargetKm: number;
  currentWeeklyMileageKm: number;
  focus: string;
  weekOf: string;
  sessions: EngineSession[];
  phase: TrainingPhase;
  daysToRace: number;
  paceBands: PaceBands;
  volumeBaselineKm: number;
  progressiveStreak: number;
  fatigueStreak: number;
  audits: AdaptationAuditEntry[];
  adaptationStyle: 'progressive';
  goalModel: 'race_pace';
  syncCursor: SyncCursor;
  fitness: PlanFitness;
  startingPaceSecPerKm: number | null;
  startingDaysToRace: number;
  weeksSinceStart: number;
  lastPaceBlend: number;
  progressionFocus: ProgressionFocus;
}

export interface CreatePlanInput {
  title: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  targetDate: string;
  trainingDaysPerWeek: number;
}

export interface EvaluateRunInput {
  activityId: string;
  startTime: string;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm?: number | null;
  avgHr?: number | null;
  lateFadeRatio?: number | null;
}

export type EvaluateRunRequest = Partial<EvaluateRunInput> & {
  activityId?: string;
};
