import type { Request, Response } from 'express';
import { requireGoogleSubject } from '../helpers/authContext.js';
import { sendError } from '../helpers/httpErrors.js';
import { getAthleteProfile } from '../service/athleteService.js';

export async function getAthleteController(_req: Request, res: Response): Promise<void> {
  try {
    const googleSubject = requireGoogleSubject(res.locals.googleSubject);
    const athlete = await getAthleteProfile(googleSubject);
    if (!athlete) {
      throw Object.assign(new Error('Athlete profile was not found.'), { status: 404 });
    }
    res.json(athlete);
  } catch (err) {
    sendError(res, err);
  }
}
