import assert from 'node:assert/strict';
import test from 'node:test';
import type { GarminRunRow } from '../models/garmin.js';
import { summarizeFitnessDistances } from './distanceSummary.js';

function run(
  id: string,
  distanceKm: number,
  durationSec: number,
  avgHr: number | null,
  activityType = 'running',
): GarminRunRow {
  return {
    id,
    name: id,
    startTime: '2025-01-01T10:00:00.000Z',
    distanceKm,
    durationSec,
    avgPaceSecPerKm: null,
    avgHr,
    activityType,
  };
}

test('summarizes only unlocked distances within the tolerance', () => {
  const rows = summarizeFitnessDistances([
    run('short', 4.9, 1800, 150),
    run('inside', 5.1, 2000, 160),
    run('outside', 5.101, 1900, 155),
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].label, '5K');
  assert.equal(rows[0].statistic, 'Median');
  assert.equal(rows[0].timeSec, 1900);
  assert.equal(rows[0].paceSecPerKm, 380);
  assert.equal(rows[0].avgHr, 155);
  assert.equal(rows[1].statistic, 'Best');
  assert.equal(rows[1].timeSec, 1800);
  assert.equal(rows[1].avgHr, 150);
});

test('creates both rows for a half-marathon bucket and tolerates missing heart rate', () => {
  const rows = summarizeFitnessDistances([
    run('half', 21.15, 7200, null),
  ]);

  assert.deepEqual(rows.map((row) => row.statistic), ['Median', 'Best']);
  assert.equal(rows[0].label, '21K');
  assert.equal(rows[0].avgHr, null);
});

test('includes treadmill runs in distance profiles and excludes non-running activities', () => {
  const rows = summarizeFitnessDistances([
    run('treadmill-best', 5, 2008, null, 'treadmill_running'),
    run('road-run', 5, 2307, null),
    run('cycle', 5, 1500, null, 'cycling'),
  ]);

  assert.equal(rows.find((row) => row.statistic === 'Best')?.timeSec, 2008);
});
