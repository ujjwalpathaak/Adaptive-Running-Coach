import type { Request, Response } from 'express';
import { sendError } from '../helpers/httpErrors.js';
import { getRecentActivities } from '../service/activityService.js';

export function getActivitiesController(_req: Request, res: Response): void {
  try {
    res.json(getRecentActivities());
  } catch (err) {
    sendError(res, err);
  }
}
