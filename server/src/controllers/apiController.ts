import type { Request, Response } from 'express';
import { athlete } from '../models/athlete.js';
import { activities } from '../models/activities.js';
import { getCacheMode } from '../helpers/redisCache.js';
import {
  clearGarminCache as clearCachedGarminData,
  getCachedGarminRunDetail,
  getCachedGarminRuns,
} from '../garmin/cache.js';
import { isGarminConfigured } from '../garmin/client.js';
import { lateFadeFromLaps } from '../engine/fade.js';
import {
  createPlan,
  endPlan,
  evaluateAndAdapt,
  getActivePlan,
  syncPlanWithGarmin,
} from '../service/planService.js';
import type { CreatePlanInput, EvaluateRunInput } from '../models/types.js';

function sendError(res: Response, err: unknown): void {
  const status =
    typeof err === 'object' && err && 'status' in err && typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
  const message = err instanceof Error ? err.message : 'Unexpected error';
  res.status(status).json({ error: message });
}

function garminNotConfigured(res: Response): void {
  res.status(503).json({
    configured: false,
    error:
      'GARMIN_PERSONAL_API_KEY is not set. Create a Personal API key in Garmin Connect and add it to server/.env',
    setupUrl: 'https://developer.garmin.com/gc-developer-program/overview/',
  });
}

export function getHealth(_req: Request, res: Response): void {
  res.json({
    ok: true,
    service: 'adaptive-running-coach',
    cache: getCacheMode(),
    engine: { goalModel: 'race_pace', adaptationStyle: 'progressive' },
  });
}

export function getAthlete(_req: Request, res: Response): void {
  res.json(athlete);
}

export function getActivities(_req: Request, res: Response): void {
  const sorted = [...activities].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
  );
  res.json(sorted);
}

export function getGarminStatus(_req: Request, res: Response): void {
  res.json({
    configured: isGarminConfigured(),
    program: 'personal',
    cache: getCacheMode(),
    docs: 'https://developer.garmin.com/gc-developer-program/overview/',
  });
}

export async function getGarminRuns(req: Request, res: Response): Promise<void> {
  try {
    if (!isGarminConfigured()) {
      garminNotConfigured(res);
      return;
    }

    const startDate =
      typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';

    const { runs, cache, store } = await getCachedGarminRuns({
      startDate,
      endDate,
      limit,
      refresh,
    });
    res.json({
      configured: true,
      source: 'garmin-personal-api',
      cache,
      store,
      runs,
    });
  } catch (err) {
    sendError(res, err);
  }
}

export async function getGarminRunDetail(req: Request, res: Response): Promise<void> {
  try {
    if (!isGarminConfigured()) {
      garminNotConfigured(res);
      return;
    }

    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const { run, cache, store } = await getCachedGarminRunDetail(String(req.params.id), {
      refresh,
    });
    res.json({
      configured: true,
      source: 'garmin-personal-api',
      cache,
      store,
      run,
    });
  } catch (err) {
    sendError(res, err);
  }
}

export async function clearGarminCache(_req: Request, res: Response): Promise<void> {
  try {
    const result = await clearCachedGarminData();
    res.json({ cleared: true, ...result });
  } catch (err) {
    sendError(res, err);
  }
}

export async function getCurrentPlan(_req: Request, res: Response): Promise<void> {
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

/**
 * Score a completed run against the plan and apply progressive adaptations.
 * Body can be a raw EvaluateRunInput, or { activityId } to load Garmin detail.
 */
export async function evaluatePlanRun(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body ?? {}) as Partial<EvaluateRunInput> & { activityId?: string };
    let input: EvaluateRunInput;

    if (body.activityId && (body.distanceKm == null || body.durationSec == null)) {
      if (!isGarminConfigured()) {
        garminNotConfigured(res);
        return;
      }
      const { run } = await getCachedGarminRunDetail(String(body.activityId));
      const distanceKm = Number(run.performance.distanceKm ?? 0);
      const durationSec = Number(run.performance.durationSec ?? 0);
      const avgPaceSecPerKm =
        run.performance.avgPaceSecPerKm == null
          ? null
          : Number(run.performance.avgPaceSecPerKm);
      const avgHr = run.heartRate.average == null ? null : Number(run.heartRate.average);
      const lateFadeRatio = lateFadeFromLaps(
        (run.laps ?? []).map((l) => ({
          durationSec: l.durationSec,
          distanceKm: l.distanceKm,
        })),
      );

      input = {
        activityId: String(run.id),
        startTime: String(run.startTimeLocal ?? run.startTimeGmt ?? new Date().toISOString()),
        distanceKm,
        durationSec,
        avgPaceSecPerKm,
        avgHr,
        lateFadeRatio,
      };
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

    const result = evaluateAndAdapt(input);
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
}
