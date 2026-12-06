import type { Request, Response } from 'express';
import { getRecentActivities } from '../service/activityService.js';

export function getActivitiesController(_req: Request, res: Response): void {
  res.json(getRecentActivities());
}
