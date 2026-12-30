import type { CompletionReport, SavedPlan } from '../types'
import { formatDate, formatDuration, formatPace } from '../utils/format'
import './FitnessWidget.css'

function Assessment({ report }: { report: CompletionReport }) {
  return (
    <section className="fitness-widget" aria-labelledby="assessment-heading">
      <div className="fitness-widget__heading">
        <h2 id="assessment-heading">Plan assessment</h2>
      </div>
      <p className="fitness-widget__message">{report.assessment.summary}</p>
      <div className="fitness-widget__table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Distance</th>
              <th scope="col">Result</th>
              <th scope="col">Start</th>
              <th scope="col">Now</th>
            </tr>
          </thead>
          <tbody>
            {report.assessment.improvements.map((item) => (
              <tr key={`${item.label}-${item.statistic}`}>
                <th scope="row">{item.label}</th>
                <td>{item.statistic === 'BEST' ? 'Best' : 'Median'}</td>
                <td>{formatDuration(item.startTimeSec)}</td>
                <td>{formatDuration(item.currentTimeSec)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function PlanView({ plan }: { plan: SavedPlan }) {
  return (
    <>
      {plan.completion && <Assessment report={plan.completion} />}
      {plan.schedule.weeks.map((week) => (
        <section className="fitness-widget" key={week.number}>
          <div className="fitness-widget__heading">
            <h2>
              Week {week.number} · {week.focus}
            </h2>
          </div>
          <div className="fitness-widget__table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Session</th>
                  <th scope="col">Distance</th>
                  <th scope="col">Pace</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {week.sessions.map((session) => (
                  <tr key={`${session.date}-${session.title}`}>
                    <th scope="row">{formatDate(session.date)}</th>
                    <td>{session.title}</td>
                    <td>{session.distanceKm == null ? '—' : `${session.distanceKm} km`}</td>
                    <td>
                      {session.targetPaceSecPerKm == null
                        ? '—'
                        : formatPace(session.targetPaceSecPerKm)}
                    </td>
                    <td>{session.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  )
}
