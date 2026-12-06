import type { NextFunction, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { httpError, sendError } from './httpErrors.js';
import {
  getAuthSessionByTokenHash,
  type AuthSessionIdentity,
} from '../models/authSession.js';
import { clearSessionCookie, getSessionToken, hashSessionToken } from './sessionCookie.js';

const googleAuthClient = new OAuth2Client();

export interface GoogleIdentity {
  subject: string;
  name: string;
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    throw httpError(503, 'Google authentication is not configured.');
  }

  let googleSubject: string | undefined;
  let googleName = 'Runner';
  try {
    const ticket = await googleAuthClient.verifyIdToken({
      idToken,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    googleSubject = payload?.sub;
    googleName = payload?.name?.trim() || 'Runner';
  } catch {
    throw httpError(401, 'Google ID token is invalid or expired.');
  }

  if (!googleSubject) {
    throw httpError(401, 'Google ID token is invalid or expired.');
  }
  return { subject: googleSubject, name: googleName };
}

export async function requireGoogleAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = getSessionToken(req);
  if (!token) {
    clearSessionCookie(res);
    res.status(401).json({
      error: 'Sign in is required.',
      code: 'SESSION_REQUIRED',
    });
    return;
  }

  let session: AuthSessionIdentity | null;
  try {
    session = await getAuthSessionByTokenHash(hashSessionToken(token));
  } catch (err) {
    sendError(res, err);
    return;
  }

  if (!session) {
    clearSessionCookie(res);
    res.status(401).json({
      error: 'Your session has expired. Sign in again.',
      code: 'SESSION_REQUIRED',
    });
    return;
  }

  res.locals.googleSubject = session.googleSubject;
  res.locals.googleName = session.name;
  res.locals.athleteId = session.athleteId;
  res.locals.sessionTokenHash = hashSessionToken(token);
  next();
}
