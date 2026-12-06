import type { Request, Response } from 'express';
import { sendError } from '../helpers/httpErrors.js';
import { getAthleteProfile } from '../service/athleteService.js';

export function getAthleteController(_req: Request, res: Response): void {
  try {
    res.json(getAthleteProfile());
  } catch (err) {
    sendError(res, err);
  }
}
