import type { Request, Response } from 'express';
import { sendError, sendGarminNotConfigured } from '../helpers/httpErrors.js';
import {
  clearCache,
  getGarminServiceStatus,
  getRunDetail,
  getRuns,
  isGarminServiceConfigured,
} from '../service/garminService.js';

export function getGarminStatusController(_req: Request, res: Response): void {
  res.json(getGarminServiceStatus());
}

export async function getGarminRunsController(req: Request, res: Response): Promise<void> {
  try {
    if (!isGarminServiceConfigured()) {
      sendGarminNotConfigured(res);
      return;
    }

    const startDate =
      typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const { runs, cache, store } = await getRuns({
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

export async function getGarminRunDetailController(req: Request, res: Response): Promise<void> {
  try {
    if (!isGarminServiceConfigured()) {
      sendGarminNotConfigured(res);
      return;
    }

    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const { run, cache, store } = await getRunDetail(String(req.params.id), { refresh });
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

export async function clearGarminCacheController(_req: Request, res: Response): Promise<void> {
  try {
    const result = await clearCache();
    res.json({ cleared: true, ...result });
  } catch (err) {
    sendError(res, err);
  }
}
