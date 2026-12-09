import { cacheDelByPrefix, cacheGet, cacheSet, getCacheMode } from '../helpers/redisCache.js';
import {
  fetchGarminRunDetail,
  fetchGarminRuns,
  type GarminRunDetail,
  type GarminRunRow,
} from './client.js';

const STORED_RUNS_TTL_SEC = 24 * 60 * 60;
const LIST_TTL_SEC = Number(process.env.GARMIN_CACHE_TTL_SEC ?? 15 * 60);
const DETAIL_TTL_SEC = Number(process.env.GARMIN_DETAIL_CACHE_TTL_SEC ?? 60 * 60);
const KEY_PREFIX = 'garmin:';

function athletePrefix(athleteId: string): string {
  return `${KEY_PREFIX}${athleteId}:`;
}

function listKey(
  athleteId: string,
  startDate?: string,
  endDate?: string,
  limit?: number,
  allPages?: boolean,
): string {
  return `${athletePrefix(athleteId)}runs:${startDate ?? 'default'}:${endDate ?? 'default'}:${limit ?? 50}:${allPages ? 'all' : 'page'}`;
}

function detailKey(athleteId: string, id: string): string {
  return `${athletePrefix(athleteId)}run:${id}`;
}

function storedRunsKey(athleteId: string): string {
  return `${athletePrefix(athleteId)}stored-runs`;
}

export async function getCachedStoredGarminRuns(
  athleteId: string,
): Promise<GarminRunRow[] | null> {
  return cacheGet<GarminRunRow[]>(storedRunsKey(athleteId));
}

export async function setCachedStoredGarminRuns(
  athleteId: string,
  runs: GarminRunRow[],
): Promise<void> {
  await cacheSet(storedRunsKey(athleteId), runs, STORED_RUNS_TTL_SEC);
}

export async function invalidateStoredGarminRunsCache(athleteId: string): Promise<void> {
  await cacheDelByPrefix(storedRunsKey(athleteId));
}

export async function getCachedGarminRuns(options: {
  athleteId: string;
  apiKey: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  allPages?: boolean;
  refresh?: boolean;
}): Promise<{ runs: GarminRunRow[]; cache: 'hit' | 'miss'; store: 'redis' | 'memory' }> {
  const { athleteId, apiKey } = options;
  const key = listKey(
    athleteId,
    options?.startDate,
    options?.endDate,
    options?.limit,
    options?.allPages,
  );

  if (!options?.refresh) {
    const cached = await cacheGet<GarminRunRow[]>(key);
    if (cached) {
      return { runs: cached, cache: 'hit', store: getCacheMode() };
    }
  }

  const runs = await fetchGarminRuns(athleteId, apiKey, options);
  await cacheSet(key, runs, LIST_TTL_SEC);
  return { runs, cache: 'miss', store: getCacheMode() };
}

export async function getCachedGarminRunDetail(
  athleteId: string,
  apiKey: string,
  id: string,
  options?: { refresh?: boolean },
): Promise<{ run: GarminRunDetail; cache: 'hit' | 'miss'; store: 'redis' | 'memory' }> {
  const key = detailKey(athleteId, id);

  if (!options?.refresh) {
    const cached = await cacheGet<GarminRunDetail>(key);
    if (cached) {
      return { run: cached, cache: 'hit', store: getCacheMode() };
    }
  }

  const run = await fetchGarminRunDetail(athleteId, apiKey, id);
  await cacheSet(key, run, DETAIL_TTL_SEC);
  return { run, cache: 'miss', store: getCacheMode() };
}

export async function clearGarminCache(
  athleteId: string,
): Promise<{ removed: number; store: 'redis' | 'memory' }> {
  const removed = await cacheDelByPrefix(athletePrefix(athleteId));
  return { removed, store: getCacheMode() };
}
