import { getDatabasePool } from '../helpers/database.js';

export interface AuthSessionIdentity {
  athleteId: string;
  googleSubject: string;
  name: string;
}

interface AuthSessionRow extends AuthSessionIdentity {}

export async function createAuthSession(
  athleteId: string,
  tokenHash: string,
  expiresAt: string,
): Promise<void> {
  const pool = getDatabasePool();
  await pool.query('DELETE FROM auth_sessions WHERE expires_at <= NOW()');
  await pool.query(
    `INSERT INTO auth_sessions (athlete_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [athleteId, tokenHash, expiresAt],
  );
}

export async function getAuthSessionByTokenHash(
  tokenHash: string,
): Promise<AuthSessionIdentity | null> {
  const result = await getDatabasePool().query<AuthSessionRow>(
    `SELECT a.id AS "athleteId",
            a.google_subject AS "googleSubject",
            a.name
     FROM auth_sessions s
     JOIN athletes a ON a.id = s.athlete_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [tokenHash],
  );
  return result.rows[0] ?? null;
}

export async function deleteAuthSession(tokenHash: string): Promise<void> {
  await getDatabasePool().query('DELETE FROM auth_sessions WHERE token_hash = $1', [
    tokenHash,
  ]);
}
