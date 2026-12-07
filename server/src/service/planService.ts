import { applyProgressiveAdaptation } from '../engine/adapter.js';
import {
  MAX_TRAINING_DAYS_PER_WEEK,
  MIN_LEAD_DAYS_TO_RACE,
  MIN_RACE_DISTANCE_KM,
  MIN_TRAINING_DAYS_PER_WEEK,
  estimateCurrentPaceSecPerKm,
  lastCalibrationRuns,
  newestRun,
  runsInWindow,
} from '../engine/fitness.js';
import {
  selectGoalFitnessBaseline,
  type GoalFeasibilityInput,
} from '../engine/goalFeasibility.js';
import { dayStamp, matchRunToSession, sessionForDate } from '../engine/matcher.js';
import { buildPaceBands } from '../engine/paces.js';
import { daysToRace } from '../engine/phases.js';
import { defaultEngineAlgorithms } from '../engine/strategies.js';
import {
  addDays,
  mondayOf,
} from '../engine/weeklyBuilder.js';
import type {
  ExtraRunEntry,
  FitnessReadiness,
  PerformanceSignal,
  RunActual,
  SessionScore,
} from '../engine/types.js';
import type { GarminRunRow } from '../models/garmin.js';
import { getAthleteByGoogleSubject } from '../models/athlete.js';
import {
  createTrainingPlanWithSessions,
  getTrainingPlanByAthleteId,
  listPlanSessions,
  softDeleteTrainingPlan,
} from '../models/plan.js';
import {
  getEvaluateInputFromRun,
} from './garminService.js';
import { loadFitnessRuns, loadStoredPlanFitnessData } from './fitnessProfileService.js';
import type {
  CreatePlanInput,
  EvaluateRunInput,
  EvaluateRunRequest,
  TrainingPlan,
} from '../models/plan.js';

interface PlanState {
  activePlan: TrainingPlan | null;
  recentSignals: PerformanceSignal[];
}

const planStates = new Map<string, PlanState>();

function getPlanState(googleSubject: string): PlanState {
  let state = planStates.get(googleSubject);
  if (!state) {
    state = { activePlan: null, recentSignals: [] };
    planStates.set(googleSubject, state);
  }
  return state;
}

async function loadPersistedPlan(googleSubject: string): Promise<TrainingPlan | null> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) return null;

  const record = await getTrainingPlanByAthleteId(athlete.id);
  if (!record) return null;

  const sessions = await listPlanSessions(record.id);
  return {
    ...record,
    sessions: sessions.map(({ planId: _planId, ...session }) => session),
    audits: [],
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function goalOptimizationNote(
  raceDistanceKm: number,
  raceGoalTimeSec: number,
  currentEquivalentTimeSec: number,
  furthestUnlockedDistanceKm: number,
): string {
  const timeOptimization = raceGoalTimeSec < currentEquivalentTimeSec;
  const distanceOptimization = raceDistanceKm > furthestUnlockedDistanceKm;
  const focus =
    timeOptimization && distanceOptimization
      ? 'time and distance'
      : timeOptimization
        ? 'time'
        : distanceOptimization
          ? 'distance'
          : 'no additional time or distance';
  const notes = [`Goal focus: ${focus}.`];

  if (raceDistanceKm < furthestUnlockedDistanceKm) {
    notes.push(
      `Your planned ${round1(raceDistanceKm)} km is shorter than your furthest unlocked fitness profile (${round1(furthestUnlockedDistanceKm)} km).`,
    );
  }
  if (!timeOptimization) {
    notes.push('Your goal time is at or slower than the current Best/Median average estimate for this distance.');
  }
  return notes.join(' ');
}

/**
 * Live pace recalibration (practical stand-in for SVGN's periodic retest):
 * median pace from this week's *completed* easy/long runs, blended 50/50 with
 * the previously known pace so a single noisy run doesn't swing training bands.
 */
function recalibratePace(plan: TrainingPlan): number {
  const previous = plan.fitness.avgPaceSecPerKm ?? plan.startingPaceSecPerKm ?? plan.paceBands.goalSecPerKm * 1.2;
  const samples = plan.sessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        (s.type === 'easy' || s.type === 'long') &&
        s.lastActualPaceSecPerKm != null,
    )
    .map((s) => s.lastActualPaceSecPerKm as number);
  const fresh = median(samples);
  if (fresh == null) return Math.round(previous);
  return Math.round(previous * 0.5 + fresh * 0.5);
}

function runToActual(run: GarminRunRow): RunActual {
  return {
    activityId: String(run.id),
    startTime: run.startTime,
    distanceKm: run.distanceKm,
    durationSec: run.durationSec,
    avgPaceSecPerKm: run.avgPaceSecPerKm,
    avgHr: run.avgHr,
    lateFadeRatio: null,
  };
}

function alreadySeenActivity(plan: TrainingPlan, activityId: string): boolean {
  if (plan.sessions.some((s) => s.linkedActivityId === activityId)) return true;
  if (plan.sessions.some((s) => (s.extras ?? []).some((e) => e.activityId === activityId))) {
    return true;
  }
  return false;
}

function recomputeCompletedKm(plan: TrainingPlan): number {
  const planned = plan.sessions
    .filter((s) => s.completed && s.distanceKm != null)
    .reduce((sum, s) => sum + (s.distanceKm ?? 0), 0);
  const extras = plan.sessions.reduce(
    (sum, s) => sum + (s.extras ?? []).reduce((eSum, e) => eSum + e.distanceKm, 0),
    0,
  );
  return round1(planned + extras);
}

function todayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function weekDateSet(weekOf: string): Set<string> {
  return new Set(Array.from({ length: 7 }, (_, i) => addDays(weekOf, i)));
}

function attachExtra(plan: TrainingPlan, run: GarminRunRow): boolean {
  const stamp = dayStamp(run.startTime);
  // Only attach extras that fall on a day in this plan week
  if (!weekDateSet(plan.weekOf).has(stamp)) return false;

  const day = sessionForDate(plan.sessions, run.startTime);
  if (!day) return false;
  if ((day.extras ?? []).some((e) => e.activityId === String(run.id))) return true;

  const entry: ExtraRunEntry = {
    activityId: String(run.id),
    name: run.name || 'Extra run',
    distanceKm: run.distanceKm,
    durationSec: run.durationSec,
    avgPaceSecPerKm: run.avgPaceSecPerKm,
    avgHr: run.avgHr,
    startTime: run.startTime,
  };
  day.extras = [...(day.extras ?? []), entry];
  return true;
}

/**
 * Map Garmin runs onto this week's days only. Outside the week → ignore (do not add).
 * Matching planned session → score/complete; else → Extra on that day.
 */
function mapRunsOntoThisWeek(
  plan: TrainingPlan,
  runs: GarminRunRow[],
  state: PlanState,
): TrainingPlan {
  const dates = weekDateSet(plan.weekOf);
  const inWeek = runs
    .filter((r) => dates.has(dayStamp(r.startTime)))
    .filter((r) => !alreadySeenActivity(plan, String(r.id)))
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  let current = plan;
  for (const run of inWeek) {
    state.activePlan = current;
    const actual = runToActual(run);
    const matched = matchRunToSession(current.sessions, actual);
    if (matched) {
      evaluateAndAdapt(state, {
        activityId: actual.activityId,
        startTime: actual.startTime,
        distanceKm: actual.distanceKm,
        durationSec: actual.durationSec,
        avgPaceSecPerKm: actual.avgPaceSecPerKm,
        avgHr: actual.avgHr,
      });
      current = state.activePlan!;
    } else {
      attachExtra(current, run);
      current.currentWeeklyMileageKm = recomputeCompletedKm(current);
    }
  }
  return current;
}

/** Past incomplete workouts → skipped; completed stay completed; future stay scheduled. */
function applyDayStatuses(plan: TrainingPlan): void {
  const today = todayStamp();
  for (const s of plan.sessions) {
    if (s.completed || s.linkedActivityId) {
      s.status = 'completed';
      s.completed = true;
      continue;
    }
    if (s.type === 'rest') {
      s.status = 'scheduled';
      continue;
    }
    if (s.date < today) {
      s.status = 'skipped';
      s.lastSignal = s.lastSignal ?? 'missed';
      s.lastScoreSummary = s.lastScoreSummary ?? 'Skipped — no matching run that day';
    } else {
      s.status = 'scheduled';
    }
  }
}

function readinessFromSignals(signals: PerformanceSignal[]): FitnessReadiness {
  const recent = signals.slice(-6);
  if (recent.length === 0) return 'hold';
  const hard = recent.filter((s) => s === 'too_hard' || s === 'fatigue' || s === 'partial').length;
  const good = recent.filter((s) => s === 'on_track' || s === 'too_easy').length;
  if (hard >= 2) return 'ease';
  if (good >= 2 && hard === 0) return 'progress';
  return 'hold';
}

function rollWeekForward(plan: TrainingPlan, state: PlanState): TrainingPlan {
  const thisMonday = mondayOf();
  if (plan.weekOf >= thisMonday) return plan;

  const weekSignals = plan.sessions
    .map((s) => s.lastSignal)
    .filter((s): s is PerformanceSignal => s != null);
  const readiness = readinessFromSignals([...state.recentSignals, ...weekSignals]);

  const daysRemaining = daysToRace(plan.targetDate);
  const startingPace =
    plan.startingPaceSecPerKm ??
    plan.fitness.avgPaceSecPerKm ??
    plan.paceBands.goalSecPerKm * 1.2;
  const startingDays = plan.startingDaysToRace || daysRemaining + 7;

  // Recalibrate from this week's actually-completed easy/long runs before
  // deciding next week's targets — a practical, continuous stand-in for a
  // periodic field retest.
  const recalibratedPace = recalibratePace(plan);
  const weeksSinceStart = (plan.weeksSinceStart ?? 0) + 1;
  const focus = defaultEngineAlgorithms.progression.resolveFocus(weeksSinceStart);

  const progression = defaultEngineAlgorithms.progression.buildWeek({
    currentPaceSecPerKm: recalibratedPace,
    longestRunKm: plan.fitness.longestRunKm,
    typicalSessionKm: plan.fitness.typicalSessionKm ?? 5,
    raceDistanceKm: plan.raceDistanceKm,
    raceGoalTimeSec: plan.raceGoalTimeSec,
    trainingDays: plan.trainingDaysPerWeek,
    daysToRace: daysRemaining,
    startingDaysToRace: startingDays,
    startingPaceSecPerKm: startingPace,
    readiness,
    focus,
    previousVolumeBaselineKm: plan.volumeBaselineKm,
    previousPaceBlend: plan.lastPaceBlend ?? 0,
  });

  const week = defaultEngineAlgorithms.weeklyStructure.build({
    weekOf: thisMonday,
    weeklyKm: progression.weeklyKm,
    trainingDays: plan.trainingDaysPerWeek,
    phase: progression.phase,
    paces: progression.paceBands,
    minLongKm: progression.minLongKm,
    minEasyKm: progression.minEasyKm,
  });

  const note =
    readiness === 'progress'
      ? `Last week solid — stepping toward race goal. ${progression.note}`
      : readiness === 'ease'
        ? `Last week hard — easing while staying on the path. ${progression.note}`
        : progression.note;

  const audit = {
    id: `audit-roll-${Date.now()}`,
    at: new Date().toISOString(),
    signal: (readiness === 'ease' ? 'too_hard' : readiness === 'progress' ? 'on_track' : 'partial') as PerformanceSignal,
    rule: `week_roll_${readiness}`,
    summary: note,
    sessionId: null,
    activityId: null,
    mutations: [
      `Rolled week ${plan.weekOf} → ${thisMonday}`,
      `Cycle focus: ${focus}`,
      `Baseline ${plan.volumeBaselineKm} → ${progression.volumeBaselineKm} km`,
      `Weekly target ${week.weeklyKm} km`,
      `Pace blend ${Math.round(progression.paceBlend * 100)}% toward goal`,
      `Recalibrated pace ${recalibratedPace}s/km`,
    ],
  };

  return {
    ...plan,
    weekOf: thisMonday,
    focus: `${week.focus} · [${focus}] ${note}`,
    sessions: week.sessions,
    weeklyMileageTargetKm: week.weeklyKm,
    volumeBaselineKm: progression.volumeBaselineKm,
    currentWeeklyMileageKm: 0,
    phase: progression.phase,
    daysToRace: daysRemaining,
    paceBands: progression.paceBands,
    progressiveStreak: readiness === 'progress' ? plan.progressiveStreak + 1 : 0,
    fatigueStreak: readiness === 'ease' ? plan.fatigueStreak + 1 : 0,
    weeksSinceStart,
    lastPaceBlend: progression.paceBlend,
    progressionFocus: focus,
    fitness: {
      ...plan.fitness,
      assessedAt: new Date().toISOString(),
      recentWeeklyKm: progression.volumeBaselineKm,
      typicalSessionKm: plan.fitness.typicalSessionKm ?? progression.minEasyKm,
      avgPaceSecPerKm: recalibratedPace,
      readiness,
      note,
    },
    audits: [audit, ...plan.audits].slice(0, 50),
  };
}

export async function getCurrentPlan(googleSubject: string): Promise<TrainingPlan | null> {
  const state = getPlanState(googleSubject);
  if (!state.activePlan) state.activePlan = await loadPersistedPlan(googleSubject);
  if (!state.activePlan) return null;
  return syncPlanWithGarmin(googleSubject);
}

export function getRecentSignals(googleSubject: string): PerformanceSignal[] {
  return [...(planStates.get(googleSubject)?.recentSignals ?? [])];
}

export async function createPlan(
  googleSubject: string,
  input: CreatePlanInput,
): Promise<TrainingPlan> {
  const state = getPlanState(googleSubject);
  if (!state.activePlan) state.activePlan = await loadPersistedPlan(googleSubject);
  if (state.activePlan) {
    throw Object.assign(new Error('An active plan already exists. End it before creating another.'), {
      status: 409,
    });
  }

  const title = input.title.trim();
  if (!title) {
    throw Object.assign(new Error('Plan title is required'), { status: 400 });
  }
  if (!input.targetDate) {
    throw Object.assign(new Error('Target race date is required'), { status: 400 });
  }
  if (!(input.raceDistanceKm >= MIN_RACE_DISTANCE_KM)) {
    throw Object.assign(
      new Error(`Race distance must be at least ${MIN_RACE_DISTANCE_KM} km`),
      { status: 400 },
    );
  }
  if (!(input.raceGoalTimeSec > 0)) {
    throw Object.assign(new Error('Race goal time must be positive'), { status: 400 });
  }

  const trainingDays = Number(input.trainingDaysPerWeek);
  if (
    !Number.isInteger(trainingDays) ||
    trainingDays < MIN_TRAINING_DAYS_PER_WEEK ||
    trainingDays > MAX_TRAINING_DAYS_PER_WEEK
  ) {
    throw Object.assign(
      new Error(
        `Training days must be an integer between ${MIN_TRAINING_DAYS_PER_WEEK} and ${MAX_TRAINING_DAYS_PER_WEEK}`,
      ),
      { status: 400 },
    );
  }

  const daysUntilRace = daysToRace(input.targetDate);
  if (daysUntilRace < MIN_LEAD_DAYS_TO_RACE) {
    throw Object.assign(
      new Error(
        `Race date must be at least ${MIN_LEAD_DAYS_TO_RACE} days from today so there's a real week to build (currently ${daysUntilRace} day${daysUntilRace === 1 ? '' : 's'} out).`,
      ),
      { status: 400 },
    );
  }

  const { athleteId, runs, fitnessProfiles } = await loadStoredPlanFitnessData(googleSubject);
  const gate = defaultEngineAlgorithms.fitnessProfile.assertReady(runs);
  const fitnessBaseline = selectGoalFitnessBaseline(fitnessProfiles, input.raceDistanceKm);
  if (!fitnessBaseline) {
    throw Object.assign(
      new Error('No unlocked median fitness profile is available. Sync a standard-distance run before creating a plan.'),
      { status: 400 },
    );
  }
  const medianProfile = fitnessBaseline.medianProfile;
  const currentPaceSecPerKm = fitnessBaseline.currentPaceSecPerKm;

  const daysRemaining = daysUntilRace;
  const furthestUnlockedDistanceKm = Math.max(
    ...fitnessProfiles
      .filter((profile) => profile.statistic === 'Median')
      .map((profile) => profile.distanceKm),
  );
  const goalFeasibilityInput: GoalFeasibilityInput = {
    raceDistanceKm: input.raceDistanceKm,
    raceGoalTimeSec: input.raceGoalTimeSec,
    daysToRace: daysRemaining,
    trainingDaysPerWeek: trainingDays,
    currentPaceSecPerKm,
    currentPaceDistanceKm: medianProfile.distanceKm,
    currentProfileTimeSec: Math.round(currentPaceSecPerKm * medianProfile.distanceKm),
    currentProfileMedianPaceSecPerKm: fitnessBaseline.medianPaceSecPerKm,
    currentProfileBestPaceSecPerKm: fitnessBaseline.bestPaceSecPerKm,
    recentRunsMedianPaceSecPerKm: estimateCurrentPaceSecPerKm(runs),
    calibrationRunIds: lastCalibrationRuns(runs).map((run) => String(run.id)),
    furthestUnlockedDistanceKm,
  };
  const goalFeasibilityAlgorithm = defaultEngineAlgorithms.goalFeasibility;
  const goalCheck = goalFeasibilityAlgorithm.evaluate(goalFeasibilityInput);
  if (!goalCheck.ok) {
    throw Object.assign(new Error(goalCheck.message), { status: 400 });
  }
  if (!gate.ok) {
    throw Object.assign(new Error(gate.message), { status: 400 });
  }

  const seedBands = buildPaceBands(
    input.raceDistanceKm,
    input.raceGoalTimeSec,
    currentPaceSecPerKm,
  );
  const fitnessAssess = defaultEngineAlgorithms.fitnessProfile.assess(
    runs,
    seedBands,
    input.raceDistanceKm,
    trainingDays,
  );
  const goalValidation = {
    algorithmId: goalFeasibilityAlgorithm.id,
    evaluatedAt: new Date().toISOString(),
    input: goalFeasibilityInput,
    result: goalCheck,
  };

  const progression = defaultEngineAlgorithms.progression.buildWeek({
    currentPaceSecPerKm,
    longestRunKm: fitnessAssess.longestRunKm,
    typicalSessionKm: fitnessAssess.typicalSessionKm,
    raceDistanceKm: input.raceDistanceKm,
    raceGoalTimeSec: input.raceGoalTimeSec,
    trainingDays,
    daysToRace: daysRemaining,
    startingDaysToRace: daysRemaining,
    startingPaceSecPerKm: currentPaceSecPerKm,
    readiness: fitnessAssess.readiness,
    focus: defaultEngineAlgorithms.progression.resolveFocus(0),
    previousVolumeBaselineKm: fitnessAssess.volumeBaselineKm,
    previousPaceBlend: 0,
  });
  const optimizationNote = goalOptimizationNote(
    input.raceDistanceKm,
    input.raceGoalTimeSec,
    currentPaceSecPerKm * input.raceDistanceKm,
    furthestUnlockedDistanceKm,
  );

  const weekOf = mondayOf();
  const week = defaultEngineAlgorithms.weeklyStructure.build({
    weekOf,
    weeklyKm: progression.weeklyKm,
    trainingDays,
    phase: progression.phase,
    paces: progression.paceBands,
    minLongKm: progression.minLongKm,
    minEasyKm: progression.minEasyKm,
  });

  const newest = newestRun(runsInWindow(runs));

  state.activePlan = {
    id: `plan-${Date.now()}`,
    status: 'active',
    createdAt: new Date().toISOString(),
    title,
    raceDistanceKm: input.raceDistanceKm,
    raceGoalTimeSec: Math.round(input.raceGoalTimeSec),
    targetDate: input.targetDate,
    trainingDaysPerWeek: trainingDays,
    weeklyMileageTargetKm: week.weeklyKm,
    currentWeeklyMileageKm: 0,
    focus: `${week.focus} · ${progression.note}`,
    weekOf,
    sessions: week.sessions,
    phase: progression.phase,
    daysToRace: daysRemaining,
    paceBands: progression.paceBands,
    volumeBaselineKm: progression.volumeBaselineKm,
    progressiveStreak: fitnessAssess.readiness === 'progress' ? 1 : 0,
    fatigueStreak: fitnessAssess.readiness === 'ease' ? 1 : 0,
    audits: [],
    adaptationStyle: 'progressive',
    goalModel: 'race_pace',
    syncCursor: {
      activityId: null,
      startTime: null,
    },
    fitness: {
      assessedAt: fitnessAssess.assessedAt,
      qualifyingRunCount: fitnessAssess.qualifyingRunCount,
      recentWeeklyKm: fitnessAssess.recentWeeklyKm,
      typicalSessionKm: fitnessAssess.typicalSessionKm,
      longestRunKm: fitnessAssess.longestRunKm,
      avgPaceSecPerKm: fitnessAssess.avgPaceSecPerKm,
      readiness: fitnessAssess.readiness,
      note: `${fitnessAssess.note} ${progression.note} ${optimizationNote}`,
      goalValidation,
    },
    startingPaceSecPerKm: currentPaceSecPerKm,
    startingDaysToRace: daysRemaining,
    weeksSinceStart: 0,
    lastPaceBlend: progression.paceBlend,
    progressionFocus: progression.focus,
  };

  state.recentSignals.length = 0;
  // Map only runs that fall inside this calendar week onto their days
  state.activePlan = mapRunsOntoThisWeek(state.activePlan, runs, state);
  applyDayStatuses(state.activePlan);
  state.activePlan.currentWeeklyMileageKm = recomputeCompletedKm(state.activePlan);
  if (newest) {
    state.activePlan.syncCursor = {
      activityId: newest.id,
      startTime: newest.startTime,
    };
  }

  const planToPersist = state.activePlan;
  try {
    const persistedPlan = await createTrainingPlanWithSessions(
      {
        athleteId,
        title: planToPersist.title,
        raceDistanceKm: planToPersist.raceDistanceKm,
        raceGoalTimeSec: planToPersist.raceGoalTimeSec,
        targetDate: planToPersist.targetDate,
        trainingDaysPerWeek: planToPersist.trainingDaysPerWeek,
        weeklyMileageTargetKm: planToPersist.weeklyMileageTargetKm,
        currentWeeklyMileageKm: planToPersist.currentWeeklyMileageKm,
        focus: planToPersist.focus,
        weekOf: planToPersist.weekOf,
        phase: planToPersist.phase,
        daysToRace: planToPersist.daysToRace,
        paceBands: planToPersist.paceBands,
        volumeBaselineKm: planToPersist.volumeBaselineKm,
        progressiveStreak: planToPersist.progressiveStreak,
        fatigueStreak: planToPersist.fatigueStreak,
        adaptationStyle: planToPersist.adaptationStyle,
        goalModel: planToPersist.goalModel,
        syncCursor: planToPersist.syncCursor,
        fitness: planToPersist.fitness,
        startingPaceSecPerKm: planToPersist.startingPaceSecPerKm,
        startingDaysToRace: planToPersist.startingDaysToRace,
        weeksSinceStart: planToPersist.weeksSinceStart,
        lastPaceBlend: planToPersist.lastPaceBlend,
        progressionFocus: planToPersist.progressionFocus,
      },
      planToPersist.sessions,
    );
    const persistedSessionIds = new Map(
      planToPersist.sessions.map((session, index) => [
        session.id,
        persistedPlan.sessions[index]?.id ?? session.id,
      ]),
    );
    state.activePlan = {
      ...planToPersist,
      id: persistedPlan.plan.id,
      sessions: persistedPlan.sessions,
      audits: planToPersist.audits.map((audit) => ({
        ...audit,
        sessionId: audit.sessionId == null
          ? null
          : persistedSessionIds.get(audit.sessionId) ?? audit.sessionId,
      })),
    };
  } catch (error) {
    state.activePlan = null;
    throw error;
  }

  return state.activePlan;
}

export async function endPlan(googleSubject: string): Promise<TrainingPlan> {
  const state = getPlanState(googleSubject);
  if (!state.activePlan) state.activePlan = await loadPersistedPlan(googleSubject);
  if (!state.activePlan) {
    throw Object.assign(new Error('No active plan to end'), { status: 404 });
  }
  const ended = state.activePlan;
  const deleted = await softDeleteTrainingPlan(ended.id);
  if (!deleted) {
    throw Object.assign(new Error('The saved plan could not be found in the database.'), {
      status: 500,
    });
  }
  planStates.delete(googleSubject);
  return ended;
}

export async function evaluateRun(googleSubject: string, request: EvaluateRunRequest) {
  const state = getPlanState(googleSubject);
  let input: EvaluateRunInput;

  if (request.activityId && (request.distanceKm == null || request.durationSec == null)) {
    input = await getEvaluateInputFromRun(googleSubject, request.activityId);
  } else {
    input = {
      activityId: request.activityId ?? `manual-${Date.now()}`,
      startTime: request.startTime ?? new Date().toISOString(),
      distanceKm: request.distanceKm ?? Number.NaN,
      durationSec: request.durationSec ?? Number.NaN,
      avgPaceSecPerKm: request.avgPaceSecPerKm,
      avgHr: request.avgHr,
      lateFadeRatio: request.lateFadeRatio,
    };
  }

  return evaluateAndAdapt(state, input);
}

/**
 * Dashboard open: map new/unseen Garmin runs onto this week only, then Monday roll if needed.
 * Runs outside the current week are not added to the board.
 */
export async function syncPlanWithGarmin(googleSubject: string): Promise<TrainingPlan | null> {
  const state = getPlanState(googleSubject);
  if (!state.activePlan) return null;

  try {
    const runs = await loadFitnessRuns(googleSubject, false);
    state.activePlan = rollWeekForward(state.activePlan, state);
    state.activePlan = mapRunsOntoThisWeek(state.activePlan, runs, state);
    applyDayStatuses(state.activePlan);
    state.activePlan.currentWeeklyMileageKm = recomputeCompletedKm(state.activePlan);

    const newest = newestRun(runs);
    if (newest) {
      state.activePlan.syncCursor = {
        activityId: newest.id,
        startTime: newest.startTime,
      };
    }
  } catch (err) {
    if (
      typeof err === 'object' &&
      err &&
      'status' in err &&
      (err as { status: number }).status === 503
    ) {
      state.activePlan = rollWeekForward(state.activePlan, state);
      applyDayStatuses(state.activePlan);
    } else {
      throw err;
    }
  }

  return state.activePlan;
}

function evaluateAndAdapt(state: PlanState, input: EvaluateRunInput): {
  plan: TrainingPlan;
  score: SessionScore;
  matchedSessionId: string;
  fatigueDetected: boolean;
} {
  if (!state.activePlan) {
    throw Object.assign(new Error('No active plan'), { status: 404 });
  }

  const run: RunActual = {
    activityId: String(input.activityId),
    startTime: String(input.startTime),
    distanceKm: Number(input.distanceKm),
    durationSec: Number(input.durationSec),
    avgPaceSecPerKm:
      input.avgPaceSecPerKm == null || input.avgPaceSecPerKm === undefined
        ? input.distanceKm > 0
          ? input.durationSec / input.distanceKm
          : null
        : Number(input.avgPaceSecPerKm),
    avgHr: input.avgHr == null ? null : Number(input.avgHr),
    lateFadeRatio: input.lateFadeRatio == null ? null : Number(input.lateFadeRatio),
  };

  if (!(run.distanceKm > 0) || !(run.durationSec > 0)) {
    throw Object.assign(new Error('Run distance and duration must be positive'), { status: 400 });
  }

  const matched = matchRunToSession(state.activePlan.sessions, run);
  if (!matched) {
    throw Object.assign(new Error('No runnable session available to match this run'), {
      status: 400,
    });
  }

  const score = defaultEngineAlgorithms.runEvaluation.score(matched, run);
  const fatigueDetected = defaultEngineAlgorithms.runEvaluation.detectFatigue([
    ...state.recentSignals,
    score.signal,
  ]);

  const { plan: adapted, entry } = applyProgressiveAdaptation(
    {
      targetDate: state.activePlan.targetDate,
      trainingDaysPerWeek: state.activePlan.trainingDaysPerWeek,
      weeklyMileageTargetKm: state.activePlan.weeklyMileageTargetKm,
      volumeBaselineKm: state.activePlan.volumeBaselineKm,
      phase: state.activePlan.phase,
      daysToRace: state.activePlan.daysToRace,
      paceBands: state.activePlan.paceBands,
      progressiveStreak: state.activePlan.progressiveStreak,
      fatigueStreak: state.activePlan.fatigueStreak,
      weekOf: state.activePlan.weekOf,
      focus: state.activePlan.focus,
      sessions: state.activePlan.sessions,
      audits: state.activePlan.audits,
    },
    score,
    state.recentSignals,
    (input) => defaultEngineAlgorithms.weeklyStructure.build(input),
  );

  state.activePlan = {
    ...state.activePlan,
    ...adapted,
    currentWeeklyMileageKm: recomputeCompletedKm({ ...state.activePlan, ...adapted }),
    audits: [entry, ...state.activePlan.audits.filter((a) => a.id !== entry.id)].slice(0, 50),
    syncCursor: state.activePlan.syncCursor,
    fitness: state.activePlan.fitness,
  };

  state.recentSignals.push(score.signal);
  if (state.recentSignals.length > 12) state.recentSignals.shift();

  return {
    plan: state.activePlan,
    score,
    matchedSessionId: matched.id,
    fatigueDetected,
  };
}
