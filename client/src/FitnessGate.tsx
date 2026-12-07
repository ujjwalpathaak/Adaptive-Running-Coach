import { useCallback, useEffect, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { Link } from 'react-router-dom'
import { api } from './api'
import { FitnessWidget } from './components/FitnessWidget'
import { MainNavigation } from './components/MainNavigation'
import type { FitnessCheckResponse } from './types'

export function FitnessGate({ children }: PropsWithChildren) {
  const [check, setCheck] = useState<FitnessCheckResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshCheck = useCallback(async () => {
    try {
      setError(null)
      setCheck(await api.getFitnessProfile(true))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check fitness readiness.')
    }
  }, [])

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
      <div className="dash">
        <header className="dash__top">
          <div>
            <p className="dash__brand">Adaptive Running Coach</p>
            <p className="dash__greeting">Plan setup</p>
          </div>
          <MainNavigation active="dashboard" />
        </header>
        <main className="dash__setup">
          <p className="dash__error" role="alert">{error}</p>
          <p className="dash__section-support">
            You can still review the engine and manage Garmin while this check is unavailable.
          </p>
          <p><Link to="/runs">Open Garmin runs</Link></p>
        </main>
      </div>
    )
  }

  if (!check?.ready) {
    return (
      <div className="dash">
        <header className="dash__top">
          <div>
            <p className="dash__brand">Adaptive Running Coach</p>
            <p className="dash__greeting">Plan setup</p>
          </div>
          <MainNavigation active="dashboard" />
        </header>
        <FitnessWidget onUpdated={() => void refreshCheck()} />
        <main className="dash__setup">
          <p className="dash__eyebrow">Fitness profile</p>
          <h1>Plan setup is locked</h1>
          <p className="dash__section-support">
            We need three Garmin runs of at least 30 minutes before opening plan setup.
            {check?.qualifyingRunCount != null &&
              ` ${check.qualifyingRunCount}/${check.requiredRunCount} qualifying runs found.`}
          </p>
          <p className="dash__section-support">
            {check?.blocker ?? 'Use the distance table above to sync your activity history.'}
          </p>
          <Link className="btn btn--primary" to="/runs">
            {check?.garminConnected ? 'View Garmin runs' : 'Connect Garmin'}
          </Link>
        </main>
      </div>
    )
  }
  return children
}
