export type TrainingPhase = 'base' | 'build' | 'peak' | 'taper';
export type SessionType = 'easy' | 'quality' | 'long' | 'rest';
export type QualityStructure = 'fartlek' | 'intervals' | 'threshold' | 'vo2' | 'steady' | 'tempo';
export type FitnessReadiness = 'progress' | 'hold' | 'ease';
export type InitialStrategyFocus = 'distance' | 'pace' | 'deload' | 'maintenance' | 'taper';

export interface PaceBand {
  minSecPerKm: number;
  maxSecPerKm: number;
}

export interface PaceBands {
  goalSecPerKm: number;
  easy: PaceBand;
  long: PaceBand;
  quality: PaceBand;
}

export interface SessionPrescription {
  structure: QualityStructure | 'continuous' | 'rest';
  warmUpKm: number;
  coolDownKm: number;
  workDistanceKm: number | null;
  reps: number | null;
  repWorkSec: number | null;
  repRecoverySec: number | null;
  paceBand: PaceBand | null;
}

export interface PrescribedSession extends SessionPrescription {
  notes: string;
}

export interface InitialStrategyWeek {
  weekNumber: number;
  weekOf: string;
  weekEnds: string;
  focus: InitialStrategyFocus;
  targetComfortableDistanceKm: number;
  targetPaceSecPerKm: number;
  distanceProgressKm: number;
  paceImprovementSecPerKm: number;
  weeklyMileageKm: number;
}

export interface InitialTrainingStrategyResult {
  algorithmId: string;
  startDate: string;
  targetDate: string;
  currentComfortableDistanceKm: number;
  targetDistanceKm: number;
  currentPaceSecPerKm: number;
  targetPaceSecPerKm: number;
  distanceGapKm: number;
  paceGapSecPerKm: number;
  weeksAvailable: number;
  distanceFocusWeeks: number;
  paceFocusWeeks: number;
  deloadWeeks: number;
  taperWeeks: number;
  distancePerFocusWeekKm: number;
  paceImprovementPerFocusWeekSecPerKm: number;
  deloadVolumeReductionFraction: number;
  taperVolumeReductionFraction: number;
  roadmap: InitialStrategyWeek[];
  sessions: EngineSession[];
}

export type InitialTrainingStrategySnapshot = Omit<InitialTrainingStrategyResult, 'sessions'>;

export interface PlanFitness {
  assessedAt: string;
  qualifyingRunCount: number;
  recentWeeklyKm: number;
  longestRunKm: number;
  typicalSessionKm: number;
  avgPaceSecPerKm: number | null;
  readiness: FitnessReadiness;
  initialStrategy: InitialTrainingStrategySnapshot;
}

export interface EngineSession {
  id: string;
  date: string;
  type: SessionType;
  title: string;
  purpose: string;
  distanceKm: number | null;
  prescription: SessionPrescription;
}
