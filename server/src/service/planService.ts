import {
  MAX_TRAINING_DAYS_PER_WEEK,
  MIN_LEAD_DAYS_TO_RACE,
  MIN_RACE_DISTANCE_KM,
  MIN_TRAINING_DAYS_PER_WEEK,
  estimateCurrentPaceSecPerKm,
  lastCalibrationRuns,
} from '../engine/fitness.js';
import {
  selectGoalFitnessBaseline,
  type GoalFeasibilityInput,
} from '../engine/goalFeasibility.js';
import { buildPaceBands } from '../engine/paces.js';
import { daysToRace } from '../engine/phases.js';
import { defaultEngineAlgorithms } from '../engine/strategies.js';
import { getAthleteByGoogleSubject } from '../models/athlete.js';
import {
  createTrainingPlanWithSessions,
  getTrainingPlanByAthleteId,
  listPlanSessions,
  softDeleteTrainingPlan,
} from '../models/plan.js';
import { loadStoredPlanFitnessData } from './fitnessProfileService.js';
import type { CreatePlanInput, TrainingPlan } from '../models/plan.js';

function todayStamp(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isIsoDateStamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(`${value}T12:00:00`);
  return (
    date.getFullYear() === year &&
    date.getMonth() + 1 === month &&
    date.getDate() === day
  );
}

function requestError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

export async function getCurrentPlan(googleSubject: string): Promise<TrainingPlan | null> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) return null;

  const record = await getTrainingPlanByAthleteId(athlete.id);
  if (!record) return null;

  const sessions = await listPlanSessions(record.id);
  return { ...record, sessions };
}

export async function createPlan(
  googleSubject: string,
  input: CreatePlanInput,
): Promise<TrainingPlan> {
  const athlete = await getAthleteByGoogleSubject(googleSubject);
  if (!athlete) throw requestError('Athlete profile was not found.', 404);
  if (await getTrainingPlanByAthleteId(athlete.id)) {
    throw requestError('An active plan already exists. End it before creating another.', 409);
  }

  const title = input.title.trim();
  if (!title) throw requestError('Plan title is required', 400);
  if (!input.targetDate) throw requestError('Target race date is required', 400);
  if (
    !Number.isFinite(input.raceDistanceKm) ||
    input.raceDistanceKm < MIN_RACE_DISTANCE_KM
  ) {
    throw requestError(`Race distance must be at least ${MIN_RACE_DISTANCE_KM} km`, 400);
  }
  if (!Number.isFinite(input.raceGoalTimeSec) || !(input.raceGoalTimeSec > 0)) {
    throw requestError('Race goal time must be positive', 400);
  }

  const trainingDays = Number(input.trainingDaysPerWeek);
  if (
    !Number.isInteger(trainingDays) ||
    trainingDays < MIN_TRAINING_DAYS_PER_WEEK ||
    trainingDays > MAX_TRAINING_DAYS_PER_WEEK
  ) {
    throw requestError(
      `Training days must be an integer between ${MIN_TRAINING_DAYS_PER_WEEK} and ${MAX_TRAINING_DAYS_PER_WEEK}`,
      400,
    );
  }

  if (!isIsoDateStamp(input.targetDate)) {
    throw requestError('Target race date must be a valid calendar date.', 400);
  }
  const daysUntilRace = daysToRace(input.targetDate);
  if (daysUntilRace < MIN_LEAD_DAYS_TO_RACE) {
    throw requestError(
      `Race date must be at least ${MIN_LEAD_DAYS_TO_RACE} days from today so there's a real week to build (currently ${daysUntilRace} day${daysUntilRace === 1 ? '' : 's'} out).`,
      400,
    );
  }

  const { runs, fitnessProfiles } = await loadStoredPlanFitnessData(googleSubject);
  const fitnessProfileAlgorithm = defaultEngineAlgorithms.fitnessProfile;
  const gate = fitnessProfileAlgorithm.assertReady(runs);
  if (!gate.ok) throw requestError(gate.message, 400);

  const fitnessBaseline = selectGoalFitnessBaseline(fitnessProfiles, input.raceDistanceKm);
  if (!fitnessBaseline) {
    throw requestError(
      'No unlocked median fitness profile is available. Sync a standard-distance run before creating a plan.',
      400,
    );
  }

  const medianProfile = fitnessBaseline.medianProfile;
  const currentPaceSecPerKm = fitnessBaseline.currentPaceSecPerKm;
  const furthestUnlockedDistanceKm = Math.max(
    ...fitnessProfiles
      .filter((profile) => profile.statistic === 'Median')
      .map((profile) => profile.distanceKm),
  );
  const goalFeasibilityInput: GoalFeasibilityInput = {
    raceDistanceKm: input.raceDistanceKm,
    raceGoalTimeSec: input.raceGoalTimeSec,
    daysToRace: daysUntilRace,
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
  const goalCheck = defaultEngineAlgorithms.goalFeasibility.evaluate(goalFeasibilityInput);
  if (!goalCheck.ok) throw requestError(goalCheck.message, 400);

  const seedBands = buildPaceBands(
    input.raceDistanceKm,
    input.raceGoalTimeSec,
    currentPaceSecPerKm,
  );
  const assessment = fitnessProfileAlgorithm.assess(
    runs,
    seedBands,
    trainingDays,
  );
  const generated = defaultEngineAlgorithms.initialTrainingStrategy.generate({
    startDate: todayStamp(),
    targetDate: input.targetDate,
    raceDistanceKm: input.raceDistanceKm,
    raceGoalTimeSec: input.raceGoalTimeSec,
    trainingDaysPerWeek: trainingDays,
    currentComfortableDistanceKm: assessment.longestRunKm,
    currentPaceSecPerKm,
    typicalSessionKm: assessment.typicalSessionKm,
  });
  const { sessions, ...initialStrategy } = generated;
  const firstWeek = initialStrategy.roadmap[0];
  if (!firstWeek) throw requestError('Could not generate an initial training roadmap.', 500);

  const paceBands = buildPaceBands(
    input.raceDistanceKm,
    input.raceGoalTimeSec,
    firstWeek.targetPaceSecPerKm,
  );
  const persisted = await createTrainingPlanWithSessions(
    {
      athleteId: athlete.id,
      title,
      raceDistanceKm: input.raceDistanceKm,
      raceGoalTimeSec: Math.round(input.raceGoalTimeSec),
      targetDate: input.targetDate,
      trainingDaysPerWeek: trainingDays,
      paceBands,
      fitness: {
        assessedAt: assessment.assessedAt,
        qualifyingRunCount: assessment.qualifyingRunCount,
        recentWeeklyKm: assessment.recentWeeklyKm,
        longestRunKm: assessment.longestRunKm,
        typicalSessionKm: assessment.typicalSessionKm,
        avgPaceSecPerKm: assessment.avgPaceSecPerKm,
        readiness: assessment.readiness,
        initialStrategy,
      },
    },
    sessions,
  );

  return { ...persisted.plan, sessions: persisted.sessions };
}

export async function endPlan(googleSubject: string): Promise<TrainingPlan> {
  const plan = await getCurrentPlan(googleSubject);
  if (!plan) throw requestError('No active plan to end', 404);

  const deleted = await softDeleteTrainingPlan(plan.id);
  if (!deleted) {
    throw requestError('The saved plan could not be found in the database.', 500);
  }
  return plan;
}
