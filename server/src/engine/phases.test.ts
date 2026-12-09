import assert from 'node:assert/strict';
import test from 'node:test';
import { daysBetween, daysToRace } from './phases.js';

test('race horizon uses calendar days, including across daylight-saving boundaries', () => {
  assert.equal(daysBetween('2026-03-08', '2026-03-09'), 1);
  assert.equal(daysToRace('2026-03-09', new Date(2026, 2, 8, 12)), 1);
});
