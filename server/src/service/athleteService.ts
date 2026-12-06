import { getAthleteByGoogleSubject, upsertAthleteByGoogleSubject } from '../models/athlete.js';

export function getAthleteProfile(googleSubject: string) {
  return getAthleteByGoogleSubject(googleSubject);
}

export function ensureAthleteProfile(googleSubject: string, name: string) {
  return upsertAthleteByGoogleSubject({ googleSubject, name });
}
