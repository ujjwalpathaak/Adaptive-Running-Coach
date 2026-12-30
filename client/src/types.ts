export interface FitnessProfile {
  currentPaceSecPerKm: number
  longestRunKm: number
  typicalSessionKm: number
  raceTimings: {
    label: string
    distanceKm: number
    statistic: 'MEDIAN' | 'BEST'
    timeSec: number
    paceSecPerKm: number
    avgHr: number | null
  }[]
  sourceRunIds: string[]
}

export interface FitnessRefreshResponse {
  profile: FitnessProfile | null
  error: string | null
  syncError: string | null
}

export interface GoalInput {
  title: string
  raceDistanceKm: number
  targetTimeSec: number
  raceDate: string
  runningDaysPerWeek: number
}

export interface PlanSchedule {
  weeks: {
    number: number
    startDate: string
    focus: string
    sessions: {
      date: string
      type: string
      title: string
      description: string
      distanceKm: number | null
      targetPaceSecPerKm: number | null
    }[]
  }[]
}

export interface CompletionReport {
  startingProfile: FitnessProfile
  currentProfile: FitnessProfile | null
  assessment: {
    summary: string
    improvements: {
      label: string
      distanceKm: number
      statistic: 'MEDIAN' | 'BEST'
      startTimeSec: number
      currentTimeSec: number
    }[]
  }
}

export interface SavedPlan {
  id: string
  goal: GoalInput
  targets: {
    targetPaceSecPerKm: number
    distanceGapKm: number
    paceGapSecPerKm: number
    weeksAvailable: number
  }
  startingProfile: FitnessProfile
  schedule: PlanSchedule
  createdAt: string
  completion: CompletionReport | null
}

export interface PlanSyncResponse {
  plan: SavedPlan | null
  resyncError: string | null
  completionError: string | null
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
