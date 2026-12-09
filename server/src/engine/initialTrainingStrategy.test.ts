import assert from 'node:assert/strict';
import test from 'node:test';
import { generateInitialTrainingStrategy } from './initialTrainingStrategy.js';

function input(trainingDaysPerWeek = 3) {
  return {
    startDate: '2026-01-05',
    targetDate: '2026-02-15',
    raceDistanceKm: 10,
    raceGoalTimeSec: 3300,
    trainingDaysPerWeek,
    currentComfortableDistanceKm: 5,
    currentPaceSecPerKm: 360,
    typicalSessionKm: 4.5,
  };
}

test('race-date roadmap divides distance and pace gaps across their focus weeks', () => {
  const strategy = generateInitialTrainingStrategy(input());

  assert.equal(strategy.weeksAvailable, 6);
  assert.equal(strategy.distanceFocusWeeks, 2);
  assert.equal(strategy.paceFocusWeeks, 2);
  assert.equal(strategy.deloadWeeks, 1);
  assert.equal(strategy.taperWeeks, 1);
  assert.equal(strategy.distancePerFocusWeekKm, 2.5);
  assert.equal(strategy.paceImprovementPerFocusWeekSecPerKm, 15);
  assert.deepEqual(
    strategy.roadmap.map((week) => week.focus),
    ['distance', 'pace', 'deload', 'distance', 'pace', 'taper'],
  );
  assert.equal(strategy.roadmap[0]?.targetPaceSecPerKm, 360);
  assert.equal(strategy.roadmap[1]?.targetComfortableDistanceKm, 7.5);
  assert.equal(strategy.roadmap[3]?.targetComfortableDistanceKm, 10);
  assert.equal(strategy.roadmap[4]?.targetPaceSecPerKm, 330);
  assert.ok(
    strategy.sessions
      .filter((session) => session.date >= '2026-01-19' && session.date <= '2026-01-25')
      .every((session) => session.type !== 'quality'),
  );
  assert.equal(
    strategy.sessions.find((session) => session.date === '2026-02-14')?.type,
    'rest',
  );
  assert.ok(
    (strategy.roadmap[2]?.weeklyMileageKm ?? 0) <
      (strategy.roadmap[1]?.weeklyMileageKm ?? 0),
  );
  assert.ok(strategy.sessions.every((session) => session.date < strategy.targetDate));
});

test('when only one goal is unmet, only that dimension receives focus weeks', () => {
  const paceOnly = generateInitialTrainingStrategy({
    ...input(),
    raceDistanceKm: 5,
    raceGoalTimeSec: 1650,
    currentComfortableDistanceKm: 8,
  });
  const distanceOnly = generateInitialTrainingStrategy({
    ...input(),
    raceGoalTimeSec: 3600,
  });

  assert.deepEqual(
    paceOnly.roadmap.map((week) => week.focus),
    ['pace', 'pace', 'deload', 'pace', 'pace', 'taper'],
  );
  assert.equal(paceOnly.distanceFocusWeeks, 0);
  assert.deepEqual(
    distanceOnly.roadmap.map((week) => week.focus),
    ['distance', 'distance', 'deload', 'distance', 'distance', 'taper'],
  );
  assert.equal(distanceOnly.paceFocusWeeks, 0);
});

test('initial schedules support one through five run days with a single weekly quality run', () => {
  for (let trainingDays = 1; trainingDays <= 5; trainingDays += 1) {
    const strategy = generateInitialTrainingStrategy(input(trainingDays));
    const firstWeekSessions = strategy.sessions.filter(
      (session) => session.date >= '2026-01-05' && session.date <= '2026-01-11',
    );
    const runSessions = firstWeekSessions.filter((session) => session.type !== 'rest');
    assert.equal(runSessions.length, trainingDays);
    assert.equal(
      runSessions.filter((session) => session.type === 'quality').length,
      trainingDays === 1 ? 0 : 1,
    );
    assert.equal(
      runSessions.find((session) => session.type === 'quality')?.prescription.structure,
      trainingDays === 1 ? undefined : 'intervals',
    );
    assert.equal(
      runSessions.filter((session) => session.type === 'long').length,
      trainingDays >= 4 ? 2 : 1,
    );
    assert.equal(
      firstWeekSessions.filter((session) => session.type === 'rest').length,
      7 - trainingDays,
    );
    const secondWeekQuality = strategy.sessions.find(
      (session) => session.date >= '2026-01-12' && session.date <= '2026-01-18' && session.type === 'quality',
    );
    assert.equal(secondWeekQuality?.prescription.structure, trainingDays === 1 ? undefined : 'tempo');
  }
});

test('already-met goals remain at current ability and do not allocate focus weeks', () => {
  const strategy = generateInitialTrainingStrategy({
    ...input(2),
    raceDistanceKm: 5,
    raceGoalTimeSec: 1800,
    currentComfortableDistanceKm: 8,
    currentPaceSecPerKm: 330,
  });

  assert.equal(strategy.distanceGapKm, 0);
  assert.equal(strategy.paceGapSecPerKm, 0);
  assert.equal(strategy.distanceFocusWeeks, 0);
  assert.equal(strategy.paceFocusWeeks, 0);
  assert.equal(strategy.roadmap[0]?.focus, 'maintenance');
  assert.equal(strategy.roadmap.at(-1)?.focus, 'taper');
  assert.equal(strategy.roadmap[0]?.targetComfortableDistanceKm, 8);
  assert.equal(strategy.roadmap[0]?.targetPaceSecPerKm, 330);
});

test('race day does not count as an extra training week or scheduled workout', () => {
  const strategy = generateInitialTrainingStrategy({
    ...input(),
    targetDate: '2026-01-12',
  });

  assert.equal(strategy.weeksAvailable, 1);
  assert.equal(strategy.roadmap.length, 1);
  assert.equal(strategy.roadmap[0]?.focus, 'taper');
  assert.equal(strategy.taperWeeks, 1);
  assert.ok(strategy.sessions.every((session) => session.date < '2026-01-12'));
});

test('one-day schedules move the taper run off race eve and reduce its distance', () => {
  const strategy = generateInitialTrainingStrategy({
    ...input(1),
    targetDate: '2026-01-12',
  });

  assert.equal(strategy.taperVolumeReductionFraction, 0.35);
  assert.equal(strategy.sessions.find((session) => session.date === '2026-01-11')?.type, 'rest');
  assert.equal(strategy.sessions.find((session) => session.date === '2026-01-10')?.type, 'long');
  assert.equal(strategy.sessions.find((session) => session.date === '2026-01-10')?.distanceKm, 3.3);
});

test('race week is reserved for taper even when no training day falls before race day', () => {
  const strategy = generateInitialTrainingStrategy({
    ...input(),
    targetDate: '2026-01-20',
  });

  assert.equal(strategy.weeksAvailable, 3);
  assert.equal(strategy.roadmap.at(-1)?.weekOf, '2026-01-19');
  assert.equal(strategy.roadmap.at(-1)?.focus, 'taper');
  assert.equal(
    strategy.sessions.filter(
      (session) => session.date >= '2026-01-19' && session.date <= '2026-01-19' && session.type !== 'rest',
    ).length,
    0,
  );
});
