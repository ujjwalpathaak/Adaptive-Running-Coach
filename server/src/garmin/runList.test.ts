import assert from 'node:assert/strict';
import test from 'node:test';
import type { GarminRunRow } from './client.js';
import { getGarminSyncStartDate, mergeGarminRunLists } from './runList.js';

function run(id: string, startTime: string): GarminRunRow {
  return {
    id,
    name: id,
    startTime,
    distanceKm: 5,
    durationSec: 1800,
    avgPaceSecPerKm: 360,
    avgHr: 140,
    activityType: 'running',
  };
}

test('incremental Garmin sync starts one day before the newest stored activity', () => {
  assert.equal(
    getGarminSyncStartDate([run('newest', '2026-12-07T10:00:00.000Z')]),
    '2026-12-06',
  );
});

test('initial Garmin sync looks back 90 days when no activities are stored', () => {
  assert.equal(
    getGarminSyncStartDate([], new Date('2026-12-08T00:00:00.000Z')),
    '2026-09-09',
  );
});

test('merge keeps stored duplicates once and sorts newest first', () => {
  const stored = run('existing', '2026-12-06T10:00:00.000Z');
  const merged = mergeGarminRunLists(
    [stored],
    [
      run('existing', '2026-12-06T10:00:00.000Z'),
      run('newest', '2026-12-07T10:00:00.000Z'),
    ],
  );

  assert.deepEqual(merged.map(({ id }) => id), ['newest', 'existing']);
});
