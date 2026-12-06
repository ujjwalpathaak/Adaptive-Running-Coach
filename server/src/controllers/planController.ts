import type { Request, Response } from 'express';
import { sendError, sendGarminNotConfigured } from '../helpers/httpErrors.js';
import {
  badRequest,
  optionalDateTime,
  optionalFiniteNumber,
  optionalString,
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
import { isGarminServiceConfigured } from '../service/garminService.js';

export async function getCurrentPlanController(_req: Request, res: Response): Promise<void> {
  try {
    const plan = await getCurrentPlan();
    res.json({ plan });
  } catch (err) {
    sendError(res, err);
  }
}

export async function createPlanController(req: Request, res: Response): Promise<void> {
  try {
    const body = requireObject(req.body, 'Request body');
    const input: CreatePlanInput = {
      title: requireString(body.title, 'Plan title'),
      raceDistanceKm: requireFiniteNumber(body.raceDistanceKm, 'Race distance'),
      raceGoalTimeSec: requireFiniteNumber(body.raceGoalTimeSec, 'Race goal time'),
      targetDate: requireIsoDate(body.targetDate, 'Target race date'),
      trainingDaysPerWeek: requireFiniteNumber(body.trainingDaysPerWeek, 'Training days'),
    };
    const plan = await createPlan(input);
    res.status(201).json(plan);
  } catch (err) {
    sendError(res, err);
  }
}

export function endPlanController(_req: Request, res: Response): void {
  try {
    const ended = endPlan();
    res.json({ ended: true, plan: ended });
  } catch (err) {
    sendError(res, err);
  }
}

export async function evaluatePlanRunController(req: Request, res: Response): Promise<void> {
  try {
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
      if (!isGarminServiceConfigured()) {
        sendGarminNotConfigured(res);
        return;
      }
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

    res.json(await evaluateRun(input));
  } catch (err) {
    sendError(res, err);
  }
}
