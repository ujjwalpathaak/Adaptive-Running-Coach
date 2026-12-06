import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { SignOutButton } from '../GoogleSignIn'
import type { FitnessCheckResponse } from '../types'
import { formatDate, formatDuration, formatPace } from '../utils/format'
import './Dashboard.css'
import './FitnessCheck.css'

export function FitnessCheck() {
  const [check, setCheck] = useState<FitnessCheckResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function refreshProfile() {
    try {
      setError(null)
      setRefreshing(true)
      setCheck(await api.getFitnessProfile(true))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh your fitness profile.')
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void api
      .getFitnessProfile()
      .then((result) => {
        if (!cancelled) setCheck(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load your fitness profile.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="dash">
      <header className="dash__top">
        <div>
          <p className="dash__brand">Adaptive Running Coach</p>
          <p className="dash__greeting">Fitness check</p>
        </div>
        <nav className="dash__nav" aria-label="Main navigation">
          <Link to="/">Dashboard</Link>
          <Link to="/fitness" aria-current="page">Fitness</Link>
          <Link to="/runs">Garmin runs</Link>
          <Link to="/engine">Engine</Link>
          <SignOutButton />
        </nav>
      </header>

      <main className="fitness" aria-labelledby="fitness-heading">
        <p className="dash__eyebrow">Starting point</p>
        <h1 id="fitness-heading">Build your fitness profile</h1>
        <p className="fitness__intro">
          We need three Garmin runs of at least 30 minutes before opening plan setup.
          The profile uses your three most recent qualifying runs.
        </p>

        {loading && <p className="dash__loading" role="status">Checking Garmin activities…</p>}
        {error && <p className="dash__error" role="alert">{error}</p>}

        {!loading && check && (
          <>
            <section className="fitness__status" aria-live="polite">
              <p className="dash__eyebrow">
                {check.ready ? 'Fitness check complete' : 'Plan setup is locked'}
              </p>
              <h2>{check.ready ? 'Your starting profile is ready' : 'One step to unlock plan setup'}</h2>
              {!check.garminConnected ? (
                <>
                  <p>{check.blocker}</p>
                  <Link className="btn btn--primary" to="/runs">Connect Garmin</Link>
                </>
              ) : (
                <>
                  <p>
                    {check.blocker ??
                      `${check.qualifyingRunCount} qualifying runs found. ${check.requiredRunCount} are required.`}
                  </p>
                  <p className="fitness__count">
                    {Math.min(check.qualifyingRunCount, check.requiredRunCount)} / {check.requiredRunCount} required runs
                  </p>
                  {!check.ready && (
                    <Link className="btn btn--primary" to="/runs">View Garmin runs</Link>
                  )}
                  {check.ready && <Link className="btn btn--primary" to="/">Continue to goal setup</Link>}
                </>
              )}
              <button
                className="btn btn--secondary fitness__refresh"
                type="button"
                onClick={() => void refreshProfile()}
                disabled={refreshing || loading}
              >
                {refreshing ? 'Refreshing…' : 'Refresh Garmin activities'}
              </button>
            </section>

            {check.qualifyingRuns.length > 0 && (
              <section className="fitness__runs" aria-labelledby="fitness-runs-heading">
                <h2 id="fitness-runs-heading">Runs used for the check</h2>
                <ul>
                  {check.qualifyingRuns.map((run) => (
                    <li key={run.id}>
                      <Link to={`/runs/${encodeURIComponent(run.id)}`}>
                        {formatDate(run.startTime)}
                      </Link>
                      <span>{run.distanceKm.toFixed(1)} km</span>
                      <span>{formatDuration(run.durationSec)}</span>
                      <span>{formatPace(run.paceSecPerKm)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {check.profile && (
              <>
                <section className="fitness__summary" aria-labelledby="fitness-summary-heading">
                  <h2 id="fitness-summary-heading">Current running baseline</h2>
                  <dl>
                    <div><dt>Median pace</dt><dd>{formatPace(check.profile.currentPaceSecPerKm)}</dd></div>
                    <div><dt>Longest qualifying run</dt><dd>{check.profile.longestRunKm.toFixed(1)} km</dd></div>
                    <div><dt>Typical recent run</dt><dd>{check.profile.typicalSessionKm.toFixed(1)} km</dd></div>
                  </dl>
                </section>

                <section className="fitness__projections" aria-labelledby="projection-heading">
                  <h2 id="projection-heading">Pace-based time estimates</h2>
                  <p>{check.profile.projectionNote}</p>
                  <div className="fitness__table-wrap">
                    <table>
                      <thead>
                        <tr><th>Distance</th><th>Estimate</th></tr>
                      </thead>
                      <tbody>
                        {check.profile.projections.map((projection) => (
                          <tr key={projection.label}>
                            <th scope="row">{projection.label}</th>
                            <td>{formatDuration(projection.timeSec)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
