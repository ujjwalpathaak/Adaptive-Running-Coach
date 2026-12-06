import type { Request, Response } from 'express';
import { clearSessionCookie, setSessionCookie } from '../helpers/sessionCookie.js';
import { requireObject, requireString } from '../helpers/requestValidation.js';
import { httpError, sendError } from '../helpers/httpErrors.js';
import { createGoogleSession, endGoogleSession } from '../service/authService.js';

export async function createGoogleSessionController(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const body = requireObject(req.body, 'Request body');
    const credential = requireString(body.credential, 'Google credential').trim();
    if (credential.length > 16_384) {
      throw httpError(400, 'Google credential is too long.');
    }

    const { token, athlete } = await createGoogleSession(credential);
    setSessionCookie(res, token);
    res.json({
      authenticated: true,
      athlete: { id: athlete.id, name: athlete.name },
    });
  } catch (err) {
    sendError(res, err);
  }
}

export function getCurrentSessionController(_req: Request, res: Response): void {
  try {
    if (
      typeof res.locals.athleteId !== 'string' ||
      typeof res.locals.googleName !== 'string'
    ) {
      throw httpError(401, 'Sign in is required.');
    }
    res.json({
      authenticated: true,
      athlete: { id: res.locals.athleteId, name: res.locals.googleName },
    });
  } catch (err) {
    sendError(res, err);
  }
}

export async function endGoogleSessionController(
  _req: Request,
  res: Response,
): Promise<void> {
  try {
    const tokenHash = res.locals.sessionTokenHash;
    if (typeof tokenHash !== 'string') {
      throw httpError(401, 'Sign in is required.');
    }
    await endGoogleSession(tokenHash);
    clearSessionCookie(res);
    res.json({ signedOut: true });
  } catch (err) {
    sendError(res, err);
  }
}
