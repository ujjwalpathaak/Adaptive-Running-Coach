export interface Activity {
  id: string;
  name: string;
  sport: 'running';
  distanceKm: number;
  durationSec: number;
  avgPaceSecPerKm: number;
  avgHr: number;
  startTime: string;
}

export const activities: Activity[] = [
  {
    id: 'act-1',
    name: 'Easy Morning Loop',
    sport: 'running',
    distanceKm: 8.2,
    durationSec: 2760,
    avgPaceSecPerKm: 337,
    avgHr: 138,
    startTime: '2026-11-06T06:15:00+05:30',
  },
  {
    id: 'act-2',
    name: 'Tempo Intervals',
    sport: 'running',
    distanceKm: 10.5,
    durationSec: 3180,
    avgPaceSecPerKm: 303,
    avgHr: 162,
    startTime: '2026-11-04T17:40:00+05:30',
  },
  {
    id: 'act-3',
    name: 'Long Run — Ridge Trail',
    sport: 'running',
    distanceKm: 18.4,
    durationSec: 6480,
    avgPaceSecPerKm: 352,
    avgHr: 145,
    startTime: '2026-11-02T06:00:00+05:30',
  },
  {
    id: 'act-4',
    name: 'Recovery Shakeout',
    sport: 'running',
    distanceKm: 5.1,
    durationSec: 1860,
    avgPaceSecPerKm: 365,
    avgHr: 128,
    startTime: '2026-11-01T07:20:00+05:30',
  },
  {
    id: 'act-5',
    name: 'Hill Repeats',
    sport: 'running',
    distanceKm: 9.3,
    durationSec: 3120,
    avgPaceSecPerKm: 335,
    avgHr: 158,
    startTime: '2026-10-30T18:05:00+05:30',
  },
];
