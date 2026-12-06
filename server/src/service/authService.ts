import { createAuthSession, deleteAuthSession } from '../models/authSession.js';
import { ensureAthleteProfile } from './athleteService.js';
import { verifyGoogleIdToken } from '../helpers/googleAuth.js';
import {
  createSessionToken,
  hashSessionToken,
  SESSION_TTL_SECONDS,
} from '../helpers/sessionCookie.js';

export async function createGoogleSession(idToken: string) {
  const identity = await verifyGoogleIdToken(idToken);
  const athlete = await ensureAthleteProfile(identity.subject, identity.name);
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await createAuthSession(athlete.id, hashSessionToken(token), expiresAt);
  return { token, athlete };
}

export async function endGoogleSession(tokenHash: string): Promise<void> {
  await deleteAuthSession(tokenHash);
}
