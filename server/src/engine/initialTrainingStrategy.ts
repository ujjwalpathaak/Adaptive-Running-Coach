import { resolvePhase } from './phases.js';
import { buildPaceBands, formatPaceBand } from './paces.js';
import { buildPrescription } from './templates.js';
import { addDays, mondayOf } from './dates.js';
import type {
  EngineSession,
  InitialStrategyFocus,
  InitialStrategyWeek,
  InitialTrainingStrategyResult,
  PaceBands,
  PrescribedSession,
  SessionPrescription,
  SessionType,
  TrainingPhase,
} from './types.js';

const DELOAD_VOLUME_REDUCTION = 0.2;
const TAPER_VOLUME_REDUCTION = 0.35;

export interface InitialTrainingStrategyInput {
  startDate: string;
  targetDate: string;
  raceDistanceKm: number;
  raceGoalTimeSec: number;
  trainingDaysPerWeek: number;
  currentComfortableDistanceKm: number;
  currentPaceSecPerKm: number;
  typicalSessionKm: number;
}

interface ScheduledRun {
  dayIndex: number;
  type: Exclude<SessionType, 'rest'>;
  longRole?: 'secondary' | 'primary';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isoDayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

function trainingSchedule(trainingDays: number): ScheduledRun[] {
  const schedules: Record<number, ScheduledRun[]> = {
    1: [{ dayIndex: 6, type: 'long' }],
    2: [
      { dayIndex: 1, type: 'quality' },
      { dayIndex: 6, type: 'long' },
    ],
    3: [
      { dayIndex: 1, type: 'easy' },
      { dayIndex: 3, type: 'quality' },
      { dayIndex: 6, type: 'long' },
    ],
    4: [
      { dayIndex: 1, type: 'long', longRole: 'secondary' },
      { dayIndex: 3, type: 'quality' },
      { dayIndex: 5, type: 'easy' },
      { dayIndex: 6, type: 'long', longRole: 'primary' },
    ],
    5: [
      { dayIndex: 0, type: 'long', longRole: 'secondary' },
      { dayIndex: 1, type: 'easy' },
      { dayIndex: 3, type: 'quality' },
      { dayIndex: 5, type: 'easy' },
      { dayIndex: 6, type: 'long', longRole: 'primary' },
    ],
  };
  return schedules[trainingDays] ?? [];
}

function weekdayIndex(date: string): number {
  const weekday = new Date(`${date}T12:00:00`).getDay();
  return weekday === 0 ? 6 : weekday - 1;
}

function focusForWeek(
  weekIndex: number,
  needsDistance: boolean,
  needsPace: boolean,
): InitialStrategyFocus {
  if ((weekIndex + 1) % 3 === 0) return 'deload';
  if (needsDistance && needsPace) return weekIndex % 3 === 0 ? 'distance' : 'pace';
  if (needsDistance) return 'distance';
  if (needsPace) return 'pace';
  return 'maintenance';
}

function qualityPrescription(
  distanceKm: number,
  structure: 'intervals' | 'tempo',
  paces: PaceBands,
): PrescribedSession {
  const warmUpKm = round1(Math.min(1.2, distanceKm * 0.15));
  const coolDownKm = warmUpKm;
  const workDistanceKm = round1(Math.max(0, distanceKm - warmUpKm - coolDownKm));
  const band = paces.quality;

  if (structure === 'intervals') {
    return {
      structure,
      warmUpKm,
      coolDownKm,
      workDistanceKm,
      reps: 5,
      repWorkSec: 180,
      repRecoverySec: 120,
      paceBand: band,
      notes: `Intervals · 5 x 3 min strong / 2 min easy · RPE 7–9 · ${formatPaceBand(band)}`,
    };
  }

  return {
    structure,
    warmUpKm,
    coolDownKm,
    workDistanceKm,
    reps: null,
    repWorkSec: null,
    repRecoverySec: null,
    paceBand: band,
    notes: `Continuous tempo · RPE 6–8 · ${formatPaceBand(band)}`,
  };
}

function withoutPrescriptionNotes(prescription: PrescribedSession): SessionPrescription {
  const { notes, ...fields } = prescription;
  void notes;
  return fields;
}

function buildSession(
  weekOf: string,
  dayIndex: number,
  run: ScheduledRun | undefined,
  weekNumber: number,
  date: string,
  focus: InitialStrategyFocus,
  targetDistanceKm: number,
  currentDistanceKm: number,
  typicalSessionKm: number,
  qualityStructure: 'intervals' | 'tempo',
  phase: TrainingPhase,
  paces: PaceBands,
): EngineSession {
  const id = `initial-${weekNumber}-${dayIndex + 1}`;
  if (!run) {
    const prescription = buildPrescription('rest', null, phase, paces);
    return {
      id,
      date,
      type: 'rest',
      title: 'Rest',
      purpose: 'Recovery day',
      distanceKm: null,
      prescription: withoutPrescriptionNotes(prescription),
    };
  }

  const deload = focus === 'deload';
  const taper = focus === 'taper';
  const type: Exclude<SessionType, 'rest'> =
    (deload || taper) && run.type === 'quality'
      ? 'easy'
      : taper && run.longRole === 'secondary'
        ? 'easy'
        : run.type;
  let distanceKm =
    type === 'long'
      ? run.longRole === 'secondary'
        ? Math.min(currentDistanceKm, targetDistanceKm)
        : targetDistanceKm
      : typicalSessionKm;
  if (deload) distanceKm *= 1 - DELOAD_VOLUME_REDUCTION;
  if (taper) distanceKm *= 1 - TAPER_VOLUME_REDUCTION;
  distanceKm = Math.max(0.5, round1(distanceKm));

  const prescription =
    run.type === 'quality' && !deload && !taper
      ? qualityPrescription(distanceKm, qualityStructure, paces)
      : buildPrescription(type, distanceKm, phase, paces);
  if (type === 'easy') {
    prescription.notes = `${prescription.notes} · RPE 3–4`;
  } else if (type === 'long') {
    prescription.notes = `${prescription.notes} · RPE 3–4`;
  }

  const label =
    type === 'long' ? 'Long run' : type === 'quality' ? qualityStructure : 'Easy run';

  return {
    id,
    date,
    type,
    title: label,
    purpose: prescription.notes,
    distanceKm,
    prescription: withoutPrescriptionNotes(prescription),
  };
}

export function generateInitialTrainingStrategy(
  input: InitialTrainingStrategyInput,
): InitialTrainingStrategyResult {
  if (
    !isIsoDate(input.startDate) ||
    !isIsoDate(input.targetDate) ||
    isoDayNumber(input.targetDate) <= isoDayNumber(input.startDate)
  ) {
    throw new Error('Initial strategy requires a valid target date after the start date.');
  }
  if (
    [
      input.raceDistanceKm,
      input.raceGoalTimeSec,
      input.currentComfortableDistanceKm,
      input.currentPaceSecPerKm,
      input.typicalSessionKm,
    ].some((value) => !Number.isFinite(value) || !(value > 0)) ||
    !Number.isInteger(input.trainingDaysPerWeek) ||
    input.trainingDaysPerWeek < 1 ||
    input.trainingDaysPerWeek > 5
  ) {
    throw new Error('Initial strategy inputs must contain positive fitness values and 1 to 5 training days.');
  }

  const firstWeek = mondayOf(new Date(`${input.startDate}T12:00:00`));
  const lastTrainingDate = addDays(input.targetDate, -1);
  const scheduledRuns = trainingSchedule(input.trainingDaysPerWeek);
  const weeksAvailable =
    Math.floor((isoDayNumber(lastTrainingDate) - isoDayNumber(firstWeek)) / 7) + 1;
  const raceGoalPace = Math.round(input.raceGoalTimeSec / input.raceDistanceKm);
  const distanceGapKm = round1(
    Math.max(0, input.raceDistanceKm - input.currentComfortableDistanceKm),
  );
  const paceGapSecPerKm = Math.max(0, input.currentPaceSecPerKm - raceGoalPace);
  const needsDistance = distanceGapKm > 0;
  const needsPace = paceGapSecPerKm > 0;
  const taperWeekIndex = weeksAvailable - 1;
  const focusByWeek = Array.from({ length: weeksAvailable }, (_, index) =>
    index === taperWeekIndex ? 'taper' : focusForWeek(index, needsDistance, needsPace),
  );
  const distanceFocusWeeks = focusByWeek.filter((focus) => focus === 'distance').length;
  const paceFocusWeeks = focusByWeek.filter((focus) => focus === 'pace').length;
  const deloadWeeks = focusByWeek.filter((focus) => focus === 'deload').length;
  const taperWeeks = focusByWeek.filter((focus) => focus === 'taper').length;
  const distancePerFocusWeekKm =
    distanceFocusWeeks > 0 ? distanceGapKm / distanceFocusWeeks : 0;
  const paceImprovementPerFocusWeekSecPerKm =
    paceFocusWeeks > 0 ? paceGapSecPerKm / paceFocusWeeks : 0;
  const roadmap: InitialStrategyWeek[] = [];
  const plannedSessions: EngineSession[] = [];
  let distanceFocusCount = 0;
  let paceFocusCount = 0;
  let qualityCount = 0;
  let currentDistance = round1(input.currentComfortableDistanceKm);
  let currentPace = Math.round(input.currentPaceSecPerKm);

  for (let weekIndex = 0; weekIndex < weeksAvailable; weekIndex += 1) {
    const weekNumber = weekIndex + 1;
    const weekOf = addDays(firstWeek, weekIndex * 7);
    const focus = focusByWeek[weekIndex] ?? 'maintenance';
    const previousDistance = currentDistance;
    const previousPace = currentPace;

    if (focus === 'distance') {
      distanceFocusCount += 1;
      currentDistance =
        distanceFocusCount === distanceFocusWeeks
          ? round1(input.currentComfortableDistanceKm + distanceGapKm)
          : round1(
              input.currentComfortableDistanceKm +
                (distanceGapKm * distanceFocusCount) / distanceFocusWeeks,
            );
    }
    if (focus === 'pace') {
      paceFocusCount += 1;
      currentPace =
        paceFocusCount === paceFocusWeeks
          ? raceGoalPace
          : Math.round(
              input.currentPaceSecPerKm -
                (paceGapSecPerKm * paceFocusCount) / paceFocusWeeks,
            );
    }

    const qualityRun = scheduledRuns.find((run) => run.type === 'quality');
    const qualityDate =
      qualityRun == null ? null : addDays(weekOf, qualityRun.dayIndex);
    const quality =
      focus !== 'deload' &&
      focus !== 'taper' &&
      qualityDate != null &&
      qualityDate >= input.startDate &&
      qualityDate < lastTrainingDate;
    const qualityStructure = quality
      ? qualityCount++ % 2 === 0
        ? 'intervals'
        : 'tempo'
      : null;
    const daysRemaining = Math.max(0, isoDayNumber(input.targetDate) - isoDayNumber(weekOf));
    const phase = resolvePhase(daysRemaining);
    const paceBands = buildPaceBands(
      input.raceDistanceKm,
      input.raceGoalTimeSec,
      currentPace,
    );
    const sessions: EngineSession[] = [];
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const date = addDays(weekOf, dayIndex);
      if (isoDayNumber(date) < isoDayNumber(input.startDate) || date >= input.targetDate) continue;
      const run =
        date === lastTrainingDate
          ? undefined
          : scheduledRuns.find((scheduled) => scheduled.dayIndex === dayIndex);
      sessions.push(
        buildSession(
          weekOf,
          dayIndex,
          run,
          weekNumber,
          date,
          focus,
          currentDistance,
          input.currentComfortableDistanceKm,
          input.typicalSessionKm,
          qualityStructure ?? 'intervals',
          phase,
          paceBands,
        ),
      );
    }

    if (focus === 'taper' && sessions.every((session) => session.type === 'rest')) {
      const fallbackDate = addDays(input.targetDate, -2);
      if (fallbackDate >= weekOf && fallbackDate >= input.startDate) {
        const fallbackDay = weekdayIndex(fallbackDate);
        const fallbackRun: ScheduledRun = {
          dayIndex: fallbackDay,
          type: input.trainingDaysPerWeek <= 2 ? 'long' : 'easy',
          longRole: 'primary',
        };
        const fallbackSession = buildSession(
          weekOf,
          fallbackDay,
          fallbackRun,
          weekNumber,
          fallbackDate,
          focus,
          currentDistance,
          input.currentComfortableDistanceKm,
          input.typicalSessionKm,
          'intervals',
          phase,
          paceBands,
        );
        const existingIndex = sessions.findIndex((session) => session.date === fallbackDate);
        if (existingIndex >= 0) sessions[existingIndex] = fallbackSession;
        else sessions.push(fallbackSession);
      }
    }

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    plannedSessions.push(...sessions);

    const weeklyMileageKm = round1(
      sessions.reduce((total, session) => total + (session.distanceKm ?? 0), 0),
    );
    const weekEnds = addDays(weekOf, 6);
    roadmap.push({
      weekNumber,
      weekOf,
      weekEnds:
        weekEnds < lastTrainingDate
          ? weekEnds
          : isoDayNumber(lastTrainingDate) >= isoDayNumber(weekOf)
            ? lastTrainingDate
            : weekOf,
      focus,
      targetComfortableDistanceKm: currentDistance,
      targetPaceSecPerKm: currentPace,
      distanceProgressKm:
        focus === 'distance' ? round1(currentDistance - previousDistance) : 0,
      paceImprovementSecPerKm: focus === 'pace' ? previousPace - currentPace : 0,
      weeklyMileageKm,
    });
  }

  return {
    algorithmId: 'initial-distance-pace-deload-v1',
    startDate: input.startDate,
    targetDate: input.targetDate,
    currentComfortableDistanceKm: round1(input.currentComfortableDistanceKm),
    targetDistanceKm: input.raceDistanceKm,
    currentPaceSecPerKm: Math.round(input.currentPaceSecPerKm),
    targetPaceSecPerKm: raceGoalPace,
    distanceGapKm,
    paceGapSecPerKm,
    weeksAvailable,
    distanceFocusWeeks,
    paceFocusWeeks,
    deloadWeeks,
    taperWeeks,
    distancePerFocusWeekKm: round1(distancePerFocusWeekKm),
    paceImprovementPerFocusWeekSecPerKm: Math.round(paceImprovementPerFocusWeekSecPerKm * 10) / 10,
    deloadVolumeReductionFraction: DELOAD_VOLUME_REDUCTION,
    taperVolumeReductionFraction: TAPER_VOLUME_REDUCTION,
    roadmap,
    sessions: plannedSessions,
  };
}
