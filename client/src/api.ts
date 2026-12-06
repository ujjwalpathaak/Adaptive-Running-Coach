import type {
  Activity,
  Athlete,
  CreatePlanInput,
  EvaluateResult,
  GarminConnectionStatus,
  GarminRunDetail,
  GarminRunsResponse,
  TrainingPlan,
} from './types'

let authToken: string | null = null
let onAuthExpired = () => {}

export function setAuthToken(token: string | null) {
  authToken = token
}

export function setAuthExpiredHandler(handler: () => void) {
  onAuthExpired = handler
}

async function authenticatedFetch(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`)

  const res = await fetch(path, { ...init, headers })
  if (res.status === 401) onAuthExpired()
  return res
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authenticatedFetch(path, init)
  if (!res.ok) {
    let message = `Request failed: ${res.status}`
    try {
      const body = (await res.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      // keep default message
    }
    throw new Error(message)
  }
  return res.json() as Promise<T>
}

export const api = {
  getAthlete: () => request<Athlete>('/api/athlete'),
  getActivities: () => request<Activity[]>('/api/activities'),
  getCurrentPlan: () => request<{ plan: TrainingPlan | null }>('/api/plan/current'),
  createPlan: (input: CreatePlanInput) =>
    request<TrainingPlan>('/api/plan', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  endPlan: () =>
    request<{ ended: true; plan: TrainingPlan }>('/api/plan/end', {
      method: 'POST',
    }),
  evaluateRun: (body: { activityId: string } | Record<string, unknown>) =>
    request<EvaluateResult>('/api/plan/evaluate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getGarminRuns: async (opts?: { refresh?: boolean }) => {
    const qs = opts?.refresh ? '?refresh=1' : ''
    const res = await authenticatedFetch(`/api/garmin/runs${qs}`)
    const body = (await res.json()) as GarminRunsResponse
    if (!res.ok && res.status !== 503) {
      throw new Error(body.error || `Request failed: ${res.status}`)
    }
    return body
  },
  getGarminStatus: () => request<GarminConnectionStatus>('/api/garmin/status'),
  connectGarmin: (apiKey: string) =>
    request<{ connected: true; connectedAt: string }>('/api/garmin/connection', {
      method: 'PUT',
      body: JSON.stringify({ apiKey }),
    }),
  disconnectGarmin: () =>
    request<{ disconnected: boolean }>('/api/garmin/connection', {
      method: 'DELETE',
    }),
  getGarminRunDetail: (id: string, opts?: { refresh?: boolean }) => {
    const qs = opts?.refresh ? '?refresh=1' : ''
    return request<{
      configured: true
      source: string
      cache: 'hit' | 'miss'
      store: 'redis' | 'memory'
      run: GarminRunDetail
    }>(`/api/garmin/runs/${encodeURIComponent(id)}${qs}`)
  },
  clearGarminCache: () =>
    request<{ cleared: true; removed: number; store: 'redis' | 'memory' }>(
      '/api/garmin/cache/clear',
      { method: 'POST' },
    ),
}
