import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError, sendGarminNotConfigured } from '../helpers/httpErrors.js';
import {
  badRequest,
  optionalIsoDate,
  parseRefreshFlag,
  requireFiniteNumber,
  requireObject,
  requireString,
} from '../helpers/requestValidation.js';
import { ensureAthleteProfile } from '../service/athleteService.js';
import {
  clearCache,
  connectGarmin,
  disconnectGarmin,
  getGarminServiceStatus,
  getGarminRunsPage,
  getRunDetail,
  isGarminServiceConfigured,
} from '../service/garminService.js';

export async function getGarminStatusController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    res.json(await getGarminServiceStatus(googleSubject));
  } catch (err) {
    sendError(res, err);
  }
}

export async function connectGarminController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const body = requireObject(req.body, 'Request body');
    const apiKey = requireString(body.apiKey, 'Garmin Personal API key').trim();
    if (apiKey.length > 4096) {
      throw badRequest('Garmin Personal API key is too long.');
    }

    const googleName =
      typeof res.locals.googleName === 'string' && res.locals.googleName.trim()
        ? res.locals.googleName
        : 'Runner';
    await ensureAthleteProfile(googleSubject, googleName);
    res.json(await connectGarmin(googleSubject, apiKey));
  } catch (err) {
    sendError(res, err);
  }
}

export async function disconnectGarminController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    res.json(await disconnectGarmin(googleSubject));
  } catch (err) {
    sendError(res, err);
  }
}

export async function getGarminRunsController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const startDate = optionalIsoDate(req.query.startDate, 'startDate');
    const endDate = optionalIsoDate(req.query.endDate, 'endDate');
    if (startDate && endDate && startDate > endDate) {
      throw badRequest('startDate must be on or before endDate.');
    }
    const limit = req.query.limit === undefined
      ? undefined
      : requireFiniteNumber(req.query.limit, 'limit');
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
      throw badRequest('limit must be a positive integer.');
    }

    const result = await getGarminRunsPage(googleSubject);
    let runs = result.runs;
    if (startDate) {
      runs = runs.filter((run) => run.startTime.slice(0, 10) >= startDate);
    }
    if (endDate) {
      runs = runs.filter((run) => run.startTime.slice(0, 10) <= endDate);
    }
    if (limit !== undefined) runs = runs.slice(0, limit);

    res.json({
      ...result,
      source: 'database+garmin-personal-api',
      runs,
    });
  } catch (err) {
    sendError(res, err);
  }
}

export async function getGarminRunDetailController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const id = requireString(req.params.id, 'Garmin activity ID');
    const refresh = parseRefreshFlag(req.query.refresh);

    if (!(await isGarminServiceConfigured(googleSubject))) {
      sendGarminNotConfigured(res);
      return;
    }

    const { run, cache, store } = await getRunDetail(googleSubject, id, { refresh });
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

export async function clearGarminCacheController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const result = await clearCache(googleSubject);
    res.json({ cleared: true, ...result });
  } catch (err) {
    sendError(res, err);
  }
}
