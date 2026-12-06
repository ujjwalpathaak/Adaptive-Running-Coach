import { useEffect, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api } from './api'
import type { FitnessCheckResponse } from './types'

export function FitnessGate({ children }: PropsWithChildren) {
  const [check, setCheck] = useState<FitnessCheckResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void api
      .getFitnessProfile()
      .then((result) => {
        if (!cancelled) setCheck(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not check fitness readiness.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <main className="dash">
        <p className="dash__loading" role="status">Checking your fitness profile…</p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="dash">
        <p className="dash__error" role="alert">{error}</p>
        <p className="dash__section-support">
          You can still review the engine and manage Garmin while this check is unavailable.
        </p>
        <nav className="dash__nav" aria-label="Available pages">
          <Link to="/runs">Garmin runs</Link>
          <Link to="/engine">Engine</Link>
          <Link to="/fitness">Fitness check</Link>
        </nav>
      </main>
    )
  }

  if (!check?.ready) return <Navigate to="/fitness" replace />
  return children
}
