import type { Request, Response } from 'express';
import { sendError, sendGarminNotConfigured } from '../helpers/httpErrors.js';
import {
  badRequest,
  optionalIsoDate,
  parseRefreshFlag,
  requireFiniteNumber,
  requireString,
} from '../helpers/requestValidation.js';
import {
  clearCache,
  getGarminServiceStatus,
  getRunDetail,
  getRuns,
  isGarminServiceConfigured,
} from '../service/garminService.js';

export function getGarminStatusController(_req: Request, res: Response): void {
  try {
    res.json(getGarminServiceStatus());
  } catch (err) {
    sendError(res, err);
  }
}

export async function getGarminRunsController(req: Request, res: Response): Promise<void> {
  try {
    const startDate = optionalIsoDate(req.query.startDate, 'startDate');
    const endDate = optionalIsoDate(req.query.endDate, 'endDate');
    if (startDate && endDate && startDate > endDate) {
      throw badRequest('startDate must be on or before endDate.');
    }
    const limit =
      req.query.limit === undefined
        ? 50
        : requireFiniteNumber(req.query.limit, 'limit');
    if (!Number.isInteger(limit) || limit < 1) {
      throw badRequest('limit must be a positive integer.');
    }
    const refresh = parseRefreshFlag(req.query.refresh);

    if (!isGarminServiceConfigured()) {
      sendGarminNotConfigured(res);
      return;
    }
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
    const id = requireString(req.params.id, 'Garmin activity ID');
    const refresh = parseRefreshFlag(req.query.refresh);

    if (!isGarminServiceConfigured()) {
      sendGarminNotConfigured(res);
      return;
    }

    const { run, cache, store } = await getRunDetail(id, { refresh });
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
