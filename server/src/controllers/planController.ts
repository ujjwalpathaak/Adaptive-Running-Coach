import type { Request, Response } from 'express';
import { sendError, sendGarminNotConfigured } from '../helpers/httpErrors.js';
import type { CreatePlanInput, EvaluateRunInput } from '../models/plan.js';
import {
  createPlan,
  endPlan,
  evaluateAndAdapt,
  getActivePlan,
  syncPlanWithGarmin,
} from '../service/planService.js';
import { getEvaluateInputFromRun, isGarminServiceConfigured } from '../service/garminService.js';

export async function getCurrentPlanController(_req: Request, res: Response): Promise<void> {
  try {
    if (getActivePlan()) {
      const plan = await syncPlanWithGarmin();
      res.json({ plan });
      return;
    }
    res.json({ plan: null });
  } catch (err) {
    sendError(res, err);
  }
}

export async function createPlanController(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body ?? {}) as Partial<CreatePlanInput>;
    const plan = await createPlan({
      title: String(body.title ?? ''),
      raceDistanceKm: Number(body.raceDistanceKm),
      raceGoalTimeSec: Number(body.raceGoalTimeSec),
      targetDate: String(body.targetDate ?? ''),
      trainingDaysPerWeek: Number(body.trainingDaysPerWeek),
    });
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
    const body = (req.body ?? {}) as Partial<EvaluateRunInput> & { activityId?: string };
    let input: EvaluateRunInput;

    if (body.activityId && (body.distanceKm == null || body.durationSec == null)) {
      if (!isGarminServiceConfigured()) {
        sendGarminNotConfigured(res);
        return;
      }
      input = await getEvaluateInputFromRun(String(body.activityId));
    } else {
      input = {
        activityId: String(body.activityId ?? `manual-${Date.now()}`),
        startTime: String(body.startTime ?? new Date().toISOString()),
        distanceKm: Number(body.distanceKm),
        durationSec: Number(body.durationSec),
        avgPaceSecPerKm: body.avgPaceSecPerKm == null ? null : Number(body.avgPaceSecPerKm),
        avgHr: body.avgHr == null ? null : Number(body.avgHr),
        lateFadeRatio: body.lateFadeRatio == null ? null : Number(body.lateFadeRatio),
      };
    }

    res.json(evaluateAndAdapt(input));
  } catch (err) {
    sendError(res, err);
  }
}
