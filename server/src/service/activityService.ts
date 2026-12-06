import { listActivitiesByAthlete } from '../models/activity.js';
import { getAthleteProfile } from './athleteService.js';

export async function getRecentActivities(googleSubject: string) {
  const athlete = await getAthleteProfile(googleSubject);
  if (!athlete) {
    throw Object.assign(new Error('Athlete profile was not found.'), { status: 404 });
  }
  return listActivitiesByAthlete(athlete.id);
}
