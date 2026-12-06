export interface GarminRunRow {
  id: string;
  name: string;
  startTime: string;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm: number | null;
  avgHr: number | null;
  activityType: string;
}

export interface GarminLap {
  index: number;
  distanceKm: number;
  durationSec: number;
  movingDurationSec: number | null;
  avgPaceSecPerKm: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  elevationGainM: number | null;
  elevationLossM: number | null;
  calories: number | null;
  startTime: string | null;
  intensity: string | null;
  trigger: string | null;
}

export interface GarminKmSplit {
  index: number;
  label: string;
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm: number | null;
  avgHr: number | null;
  avgCadence: number | null;
}

export interface GarminRunDetail {
  id: string;
  name: string;
  activityType: string;
  eventType: string | null;
  locationName: string | null;
  startTimeLocal: string | null;
  startTimeGmt: string | null;
  overview: Record<string, string | number | boolean | null>;
  performance: Record<string, string | number | null>;
  heartRate: Record<string, string | number | null>;
  elevation: Record<string, string | number | null>;
  training: Record<string, string | number | null>;
  laps: GarminLap[];
  lapsSource: 'fit' | 'metrics' | 'none';
  kmSplits: GarminKmSplit[];
  splitSummaries: Array<Record<string, string | number | null>>;
  workout: {
    name: string | null;
    phrase: string | null;
    sport: string | null;
    steps: Array<Record<string, string | number | boolean | null>>;
  } | null;
  metadata: Record<string, string | number | boolean | null>;
  series: {
    descriptors: Array<{ key: string; unit: string | null }>;
    sampleCount: number;
    heartRate: number[];
    speedMps: number[];
    cadence: number[];
  };
  availableEndpoints: Record<string, 'ok' | 'missing' | 'error'>;
}
