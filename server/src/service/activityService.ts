import { activities } from '../models/activity.js';

export function getRecentActivities() {
  return [...activities].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime(),
  );
}
