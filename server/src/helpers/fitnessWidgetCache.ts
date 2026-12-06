import { cacheDelByPrefix } from './redisCache.js';

export const FITNESS_WIDGET_CACHE_TTL_SEC = 24 * 60 * 60;

export function fitnessWidgetCacheKey(athleteId: string): string {
  return `fitness-widget:${athleteId}`;
}

export async function invalidateFitnessWidgetCache(athleteId: string): Promise<void> {
  await cacheDelByPrefix(fitnessWidgetCacheKey(athleteId));
}
