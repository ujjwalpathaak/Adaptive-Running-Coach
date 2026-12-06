import { httpError } from './httpErrors.js';

export function requireGoogleSubject(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw httpError(401, 'Google authentication is required.');
  }
  return value;
}
