import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError } from '../helpers/httpErrors.js';
import {
  badRequest,
  optionalDateTime,
  optionalFiniteNumber,
  optionalString,
  parseRefreshFlag,
  requireFiniteNumber,
  requireIsoDate,
  requireObject,
  requireString,
} from '../helpers/requestValidation.js';
import type { CreatePlanInput, EvaluateRunRequest } from '../models/plan.js';
import {
  createPlan,
  endPlan,
  evaluateRun,
  getCurrentPlan,
} from '../service/planService.js';
import { getFitnessCheck } from '../service/fitnessProfileService.js';
import { ensureAthleteProfile } from '../service/athleteService.js';

export async function getFitnessProfileController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const googleName =
      typeof res.locals.googleName === 'string' && res.locals.googleName.trim()
        ? res.locals.googleName
        : 'Runner';
    await ensureAthleteProfile(googleSubject, googleName);
    const refresh = parseRefreshFlag(req.query.refresh);
    res.json(await getFitnessCheck(googleSubject, refresh));
  } catch (err) {
    sendError(res, err);
  }
}

export async function getCurrentPlanController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const plan = await getCurrentPlan(googleSubject);
    res.json({ plan });
  } catch (err) {
    sendError(res, err);
  }
}

export async function createPlanController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const body = requireObject(req.body, 'Request body');
    const input: CreatePlanInput = {
      title: requireString(body.title, 'Plan title'),
      raceDistanceKm: requireFiniteNumber(body.raceDistanceKm, 'Race distance'),
      raceGoalTimeSec: requireFiniteNumber(body.raceGoalTimeSec, 'Race goal time'),
      targetDate: requireIsoDate(body.targetDate, 'Target race date'),
      trainingDaysPerWeek: requireFiniteNumber(body.trainingDaysPerWeek, 'Training days'),
    };
    const plan = await createPlan(googleSubject, input);
    res.status(201).json(plan);
  } catch (err) {
    sendError(res, err);
  }
}

export async function endPlanController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const ended = await endPlan(googleSubject);
    res.json({ ended: true, plan: ended });
  } catch (err) {
    sendError(res, err);
  }
}

export async function evaluatePlanRunController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const body = requireObject(req.body, 'Request body');
    const activityId = optionalString(body.activityId, 'activityId');
    const distanceKm = optionalFiniteNumber(body.distanceKm, 'distanceKm');
    const durationSec = optionalFiniteNumber(body.durationSec, 'durationSec');
    const startTime = optionalDateTime(body.startTime, 'startTime');
    const avgPaceSecPerKm = optionalFiniteNumber(body.avgPaceSecPerKm, 'avgPaceSecPerKm');
    const avgHr = optionalFiniteNumber(body.avgHr, 'avgHr');
    const lateFadeRatio = optionalFiniteNumber(body.lateFadeRatio, 'lateFadeRatio');
    let input: EvaluateRunRequest;

    if (activityId && (distanceKm == null || durationSec == null)) {
      input = { activityId };
    } else {
      input = {
        activityId,
        startTime,
        distanceKm: distanceKm ?? undefined,
        durationSec: durationSec ?? undefined,
        avgPaceSecPerKm,
        avgHr,
        lateFadeRatio,
      };
    }

    if (!input.activityId && input.distanceKm === undefined) {
      throw badRequest('distanceKm is required for a manual run.');
    }
    if (!input.activityId && input.durationSec === undefined) {
      throw badRequest('durationSec is required for a manual run.');
    }

    res.json(await evaluateRun(googleSubject, input));
  } catch (err) {
    sendError(res, err);
  }
}
