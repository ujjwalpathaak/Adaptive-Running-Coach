export interface Athlete {
  id: string
  name: string
}

export interface Activity {
  id: string
  name: string
  sport: 'running'
  distanceKm: number
  durationSec: number
  avgPaceSecPerKm: number
  avgHr: number
  startTime: string
}

export type SessionType = 'easy' | 'quality' | 'long' | 'rest'

export interface PaceBand {
  minSecPerKm: number
  maxSecPerKm: number
}

export interface PaceBands {
  goalSecPerKm: number
  easy: PaceBand
  long: PaceBand
  quality: PaceBand
}

export interface SessionPrescription {
  structure: string
  warmUpKm: number
  coolDownKm: number
  workDistanceKm: number | null
  reps: number | null
  repWorkSec?: number | null
  repRecoverySec?: number | null
  paceBand: PaceBand | null
}

export type FitnessReadiness = 'progress' | 'hold' | 'ease'

export type InitialStrategyFocus = 'distance' | 'pace' | 'deload' | 'maintenance' | 'taper'

export interface InitialStrategyWeek {
  weekNumber: number
  weekOf: string
  weekEnds: string
  focus: InitialStrategyFocus
  targetComfortableDistanceKm: number
  targetPaceSecPerKm: number
  distanceProgressKm: number
  paceImprovementSecPerKm: number
  weeklyMileageKm: number
}

export interface InitialTrainingStrategy {
  algorithmId: string
  startDate: string
  targetDate: string
  currentComfortableDistanceKm: number
  targetDistanceKm: number
  currentPaceSecPerKm: number
  targetPaceSecPerKm: number
  distanceGapKm: number
  paceGapSecPerKm: number
  weeksAvailable: number
  distanceFocusWeeks: number
  paceFocusWeeks: number
  deloadWeeks: number
  taperWeeks: number
  distancePerFocusWeekKm: number
  paceImprovementPerFocusWeekSecPerKm: number
  deloadVolumeReductionFraction: number
  taperVolumeReductionFraction: number
  roadmap: InitialStrategyWeek[]
}

export interface PlanFitness {
  assessedAt: string
  qualifyingRunCount: number
  recentWeeklyKm: number
  longestRunKm: number
  typicalSessionKm: number
  avgPaceSecPerKm: number | null
  readiness: FitnessReadiness
  initialStrategy: InitialTrainingStrategy
}

export interface PlanSession {
  id: string
  date: string
  type: SessionType
  title: string
  purpose: string
  distanceKm: number | null
  prescription: SessionPrescription
}

export interface TrainingPlan {
  id: string
  createdAt: string
  title: string
  raceDistanceKm: number
  raceGoalTimeSec: number
  targetDate: string
  trainingDaysPerWeek: number
  sessions: PlanSession[]
  paceBands: PaceBands
  fitness: PlanFitness
}

export interface CreatePlanInput {
  title: string
  raceDistanceKm: number
  raceGoalTimeSec: number
  targetDate: string
  trainingDaysPerWeek: number
}

export interface FitnessRunSummary {
  id: string
  startTime: string
  distanceKm: number
  durationSec: number
  paceSecPerKm: number
}

export interface ProjectedRaceTime {
  label: string
  distanceKm: number
  timeSec: number
}

export interface FitnessProfile {
  algorithmId: string
  assessedAt: string
  currentPaceSecPerKm: number
  longestRunKm: number
  typicalSessionKm: number
  qualifyingRunIds: string[]
  projections: ProjectedRaceTime[]
  confidence: 'low'
  projectionNote: string
}

export interface FitnessCheckResponse {
  garminConnected: boolean
  ready: boolean
  blocker: string | null
  qualifyingRunCount: number
  requiredRunCount: number
  qualifyingRuns: FitnessRunSummary[]
  profile: FitnessProfile | null
}

export interface FitnessDistanceSummaryRow {
  label: string
  distanceKm: number
  statistic: 'Median' | 'Best'
  timeSec: number
  paceSecPerKm: number | null
  avgHr: number | null
}

export interface FitnessWidgetResponse {
  garminConnected: boolean
  ready: boolean
  blocker: string | null
  qualifyingRunCount: number
  requiredRunCount: number
  rows: FitnessDistanceSummaryRow[]
}

export interface GarminRunRow {
  id: string
  name: string
  startTime: string
  distanceKm: number
  durationSec: number
  avgPaceSecPerKm: number | null
  avgHr: number | null
  activityType: string
}

export interface StrategySettingsResponse {
  stages: {
    id: string
    name: string
    selected: string
    options: { id: string; name: string; implemented: boolean }[]
  }[]
}

export interface GarminRunsResponse {
  configured: boolean
  source?: string
  runs?: GarminRunRow[]
  error?: string
  syncError?: string
  setupUrl?: string
}

export interface GarminConnectionStatus {
  connected: boolean
}

export interface GarminLap {
  index: number
  distanceKm: number
  durationSec: number
  movingDurationSec: number | null
  avgPaceSecPerKm: number | null
  avgHr: number | null
  maxHr: number | null
  avgCadence: number | null
  elevationGainM: number | null
  elevationLossM: number | null
  calories: number | null
  startTime: string | null
  intensity: string | null
  trigger: string | null
}

export interface GarminKmSplit {
  index: number
  label: string
  distanceKm: number
  durationSec: number
  avgPaceSecPerKm: number | null
  avgHr: number | null
  avgCadence: number | null
}

export interface GarminRunDetail {
  id: string
  name: string
  activityType: string
  eventType: string | null
  locationName: string | null
  startTimeLocal: string | null
  startTimeGmt: string | null
  overview: Record<string, string | number | boolean | null>
  performance: Record<string, string | number | null>
  heartRate: Record<string, string | number | null>
  elevation: Record<string, string | number | null>
  training: Record<string, string | number | null>
  laps: GarminLap[]
  lapsSource: 'fit' | 'metrics' | 'none'
  kmSplits: GarminKmSplit[]
  splitSummaries: Array<Record<string, string | number | null>>
  workout: {
    name: string | null
    phrase: string | null
    sport: string | null
    steps: Array<Record<string, string | number | boolean | null>>
  } | null
  metadata: Record<string, string | number | boolean | null>
  series: {
    descriptors: Array<{ key: string; unit: string | null }>
    sampleCount: number
    heartRate: number[]
    speedMps: number[]
    cadence: number[]
  }
  availableEndpoints: Record<string, 'ok' | 'missing' | 'error'>
}
