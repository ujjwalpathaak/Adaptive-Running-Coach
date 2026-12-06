import type { NextFunction, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { httpError, sendError } from './httpErrors.js';

const googleAuthClient = new OAuth2Client();

export async function requireGoogleAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    sendError(res, httpError(503, 'Google authentication is not configured.'));
    return;
  }

  const authorization = req.header('authorization');
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    sendError(res, httpError(401, 'Google authentication is required.'));
    return;
  }

  let googleSubject: string | undefined;
  let googleName = 'Runner';
  try {
    const ticket = await googleAuthClient.verifyIdToken({
      idToken: match[1],
      audience: clientId,
    });
    const payload = ticket.getPayload();
    googleSubject = payload?.sub;
    googleName = payload?.name?.trim() || 'Runner';
  } catch {
    sendError(res, httpError(401, 'Google ID token is invalid or expired.'));
    return;
  }

  if (!googleSubject) {
    sendError(res, httpError(401, 'Google ID token is invalid or expired.'));
    return;
  }

  res.locals.googleSubject = googleSubject;
  res.locals.googleName = googleName;
  next();
}
