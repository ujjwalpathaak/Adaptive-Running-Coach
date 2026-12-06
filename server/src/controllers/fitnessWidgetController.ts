import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError } from '../helpers/httpErrors.js';
import { parseRefreshFlag } from '../helpers/requestValidation.js';
import { getFitnessWidget } from '../service/fitnessWidgetService.js';

export async function getFitnessWidgetController(req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const refresh = parseRefreshFlag(req.query.refresh);
    res.json(await getFitnessWidget(googleSubject, refresh));
  } catch (err) {
    sendError(res, err);
  }
}
