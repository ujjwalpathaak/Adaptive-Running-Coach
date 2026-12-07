import { createHash } from 'node:crypto';
import { cacheDelByPrefix, cacheGet, cacheSet } from './redisCache.js';

const FITNESS_WIDGET_CACHE_TTL_SEC = 24 * 60 * 60;

function fitnessWidgetCacheKey(googleSubject: string): string {
  const subjectHash = createHash('sha256').update(googleSubject).digest('hex');
  return `fitness-widget:${subjectHash}`;
}

export async function getFitnessWidgetCache<T>(
  googleSubject: string,
): Promise<T | null> {
  return cacheGet<T>(fitnessWidgetCacheKey(googleSubject));
}

export async function setFitnessWidgetCache(
  googleSubject: string,
  response: unknown,
): Promise<void> {
  await cacheSet(fitnessWidgetCacheKey(googleSubject), response, FITNESS_WIDGET_CACHE_TTL_SEC);
}

export async function invalidateFitnessWidgetCache(googleSubject: string): Promise<void> {
  await cacheDelByPrefix(fitnessWidgetCacheKey(googleSubject));
}
