import type { Request, Response } from 'express';
import { getAthleteProfile } from '../service/athleteService.js';

export function getAthleteController(_req: Request, res: Response): void {
  res.json(getAthleteProfile());
}
