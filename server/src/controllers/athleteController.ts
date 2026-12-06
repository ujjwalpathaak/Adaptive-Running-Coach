import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError } from '../helpers/httpErrors.js';
import { ensureAthleteProfile } from '../service/athleteService.js';

export async function getAthleteController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const googleName =
      typeof res.locals.googleName === 'string' && res.locals.googleName.trim()
        ? res.locals.googleName
        : 'Runner';
    const athlete = await ensureAthleteProfile(googleSubject, googleName);
    res.json(athlete);
  } catch (err) {
    sendError(res, err);
  }
}
