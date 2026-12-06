import { getAthleteByGoogleSubject } from '../models/athlete.js';

export function getAthleteProfile(googleSubject: string) {
  return getAthleteByGoogleSubject(googleSubject);
}
