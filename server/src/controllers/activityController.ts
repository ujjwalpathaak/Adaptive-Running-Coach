import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError } from '../helpers/httpErrors.js';
import { getRecentActivities } from '../service/activityService.js';

export async function getActivitiesController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    res.json(await getRecentActivities(googleSubject));
  } catch (err) {
    sendError(res, err);
  }
}
