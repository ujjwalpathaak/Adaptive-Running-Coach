import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { FitnessWidgetResponse } from '../types'
import { formatDuration, formatPace } from '../utils/format'
import './FitnessWidget.css'

interface Props {
  onUpdated?: () => void
}

export function FitnessWidget({ onUpdated }: Props) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<FitnessWidgetResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load(refresh = false) {
    try {
      setLoading(true)
      setError(null)
      const result = await api.getFitnessWidget(refresh)
      setData(result)
      onUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your fitness profile.')
    } finally {
      setLoading(false)
    }
  }

  function toggle() {
    const shouldOpen = !open
    setOpen(shouldOpen)
    if (shouldOpen) void load()
  }

  return (
    <div className="fitness-widget">
      <button
        className="fitness-widget__trigger"
        type="button"
        aria-expanded={open}
        aria-controls="fitness-widget-panel"
        onClick={toggle}
      >
        Fitness profile
      </button>
      {open && (
        <section
          className="fitness-widget__panel"
          id="fitness-widget-panel"
          aria-label="Fitness profile"
        >
          <div className="fitness-widget__heading">
            <h2>Fitness profile</h2>
            <div>
              <button
                className="fitness-widget__refresh"
                type="button"
                onClick={() => void load(true)}
                disabled={loading}
              >
                {loading ? 'Updating…' : 'Refresh'}
              </button>
              <button
                className="fitness-widget__close"
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close fitness profile"
              >
                ×
              </button>
            </div>
          </div>
          {loading && <p className="fitness-widget__message" role="status">Syncing Garmin activities…</p>}
          {error && <p className="fitness-widget__error" role="alert">{error}</p>}
          {!loading && data && (
            <>
              {!data.garminConnected ? (
                <p className="fitness-widget__message">
                  {data.blocker} <Link to="/runs">Connect Garmin</Link>
                </p>
              ) : (
                <>
                  {!data.ready && (
                    <p className="fitness-widget__message">
                      We need three Garmin runs of at least 30 minutes before opening plan setup.
                      {' '}{data.qualifyingRunCount}/{data.requiredRunCount} qualifying runs found.
                    </p>
                  )}
                  {data.rows.length === 0 ? (
                    <p className="fitness-widget__message">No standard-distance runs are available yet.</p>
                  ) : (
                    <div className="fitness-widget__table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">Distance</th>
                            <th scope="col">Result</th>
                            <th scope="col">Time</th>
                            <th scope="col">Pace</th>
                            <th scope="col">Avg HR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.rows.map((row) => (
                            <tr key={`${row.label}-${row.statistic}`}>
                              <th scope="row">{row.label}</th>
                              <td>{row.statistic}</td>
                              <td>{formatDuration(row.timeSec)}</td>
                              <td>{row.paceSecPerKm == null ? '—' : formatPace(row.paceSecPerKm)}</td>
                              <td>{row.avgHr == null ? '—' : `${row.avgHr} bpm`}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}
