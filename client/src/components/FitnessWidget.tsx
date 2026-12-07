import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import type { FitnessWidgetResponse } from '../types'
import { formatDuration, formatPace } from '../utils/format'
import './FitnessWidget.css'

interface Props {
  onUpdated?: () => void
}

export function FitnessWidget({ onUpdated }: Props) {
  const [data, setData] = useState<FitnessWidgetResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void api
      .getFitnessWidget()
      .then((result) => {
        if (cancelled) return
        setData(result)
        onUpdated?.()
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
  }, [onUpdated])

  const groupedRows = data?.rows.reduce<
    Array<{ label: string; rows: FitnessWidgetResponse['rows'] }>
  >((groups, row) => {
    const current = groups[groups.length - 1]
    if (current?.label === row.label) current.rows.push(row)
    else groups.push({ label: row.label, rows: [row] })
    return groups
  }, [])

  return (
    <section className="fitness-widget" aria-labelledby="fitness-widget-heading">
      <div className="fitness-widget__heading">
        <div>
          <h2 id="fitness-widget-heading">Distance performance</h2>
        </div>
      </div>
      {loading && (
        <div className="fitness-widget__table-wrap" role="status">
          <span className="fitness-widget__sr-only">Loading distance performance…</span>
          <table aria-hidden="true">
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
              {['5K', '10K', '15K'].flatMap((distance) =>
                [0, 1].map((rowIndex) => (
                  <tr key={`${distance}-${rowIndex}`}>
                    {rowIndex === 0 && (
                      <th scope="rowgroup" rowSpan={2}>
                        <span className="fitness-widget__skeleton fitness-widget__skeleton--short" />
                      </th>
                    )}
                    <td><span className="fitness-widget__skeleton fitness-widget__skeleton--short" /></td>
                    <td><span className="fitness-widget__skeleton fitness-widget__skeleton--long" /></td>
                    <td><span className="fitness-widget__skeleton fitness-widget__skeleton--medium" /></td>
                    <td><span className="fitness-widget__skeleton fitness-widget__skeleton--medium" /></td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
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
              {!groupedRows?.length ? (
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
                      {groupedRows.map((group) =>
                        group.rows.map((row, index) => (
                          <tr key={`${row.label}-${row.statistic}`}>
                            {index === 0 && (
                              <th scope="rowgroup" rowSpan={group.rows.length}>{group.label}</th>
                            )}
                            <td>{row.statistic}</td>
                            <td>{formatDuration(row.timeSec)}</td>
                            <td>{row.paceSecPerKm == null ? '—' : formatPace(row.paceSecPerKm)}</td>
                            <td>{row.avgHr == null ? '—' : `${row.avgHr} bpm`}</td>
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
