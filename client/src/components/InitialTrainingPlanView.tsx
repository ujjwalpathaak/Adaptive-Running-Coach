import type { PlanSession, TrainingPlan } from '../types'
import { formatDate, formatPace, formatPaceBand } from '../utils/format'
import './InitialTrainingPlanView.css'

interface Props {
  plan: TrainingPlan
}

function focusLabel(focus: string): string {
  switch (focus) {
    case 'distance':
      return 'Distance focus'
    case 'pace':
      return 'Pace focus'
    case 'deload':
      return 'Deload'
    case 'taper':
      return 'Race-week taper'
    default:
      return 'Maintenance'
  }
}

function sessionDate(session: PlanSession): string {
  return formatDate(`${session.date}T12:00:00`)
}

export function InitialTrainingPlanView({ plan }: Props) {
  const strategy = plan.fitness.initialStrategy

  return (
    <section className="initial-plan" aria-labelledby="initial-plan-heading">
      <header className="initial-plan__intro">
        <p className="dash__eyebrow">Initial training strategy</p>
        <h2 id="initial-plan-heading">Your full race-date roadmap</h2>
        <p>
          Distance and pace gaps are divided across their focus weeks. These are the changes the
          schedule requires to meet the goal date—not predictions or guarantees of physiological
          improvement.
        </p>
      </header>

      <div className="initial-plan__timeline" aria-label="Plan timeline">
        <strong>{strategy.weeksAvailable} training weeks</strong>
        <span>{strategy.deloadWeeks} deload weeks</span>
        <span>{strategy.taperWeeks} race-week taper</span>
        <span>Starting focus: {focusLabel(strategy.roadmap[0]?.focus ?? 'maintenance')}</span>
      </div>

      <div className="initial-plan__stats" aria-label="Starting point and target">
        <article>
          <span>Comfortable distance</span>
          <strong>
            {strategy.currentComfortableDistanceKm.toFixed(1)} km
            <small> → {plan.raceDistanceKm.toFixed(1)} km race</small>
          </strong>
          <p>
            {strategy.distanceGapKm > 0
              ? `${strategy.distanceGapKm.toFixed(1)} km gap across ${strategy.distanceFocusWeeks} distance-focus weeks`
              : 'Race distance is already within your recorded distance baseline'}
          </p>
          <p>Baseline comes from your longest of the last three qualifying runs.</p>
          <p className="initial-plan__step">
            {strategy.distanceFocusWeeks > 0
              ? `Required average step: +${strategy.distancePerFocusWeekKm.toFixed(1)} km per distance-focus week`
              : 'No distance increase allocated'}
          </p>
        </article>
        <article>
          <span>Current pace → goal pace</span>
          <strong>
            {formatPace(strategy.currentPaceSecPerKm)}{' '}
            <small>→ {formatPace(strategy.targetPaceSecPerKm)}</small>
          </strong>
          <p>
            {strategy.paceGapSecPerKm > 0
              ? `${strategy.paceGapSecPerKm} sec/km gap across ${strategy.paceFocusWeeks} pace-focus weeks`
              : 'Current pace already meets or exceeds the goal pace'}
          </p>
          <p>Starting pace is the nearest unlocked profile’s Best/Median average.</p>
          <p className="initial-plan__step">
            {strategy.paceFocusWeeks > 0
              ? `Required average step: ${strategy.paceImprovementPerFocusWeekSecPerKm.toFixed(1)} sec/km per pace-focus week`
              : 'No pace improvement allocated'}
          </p>
        </article>
      </div>

      <div className="initial-plan__policy">
        <h3>How the schedule is structured</h3>
        <ul>
          <li>
            {strategy.distanceGapKm > 0 && strategy.paceGapSecPerKm > 0
              ? 'Distance and pace focus alternate; when only one gap remains, its focus weeks continue.'
              : 'Focus weeks target the remaining gap; already-met goals stay at their current baseline.'}
          </li>
          <li>
            Deload every third week: session distances reduce by{' '}
            {Math.round(strategy.deloadVolumeReductionFraction * 100)}%, and quality becomes easy.
          </li>
          <li>
            The final week is a separate race-week taper: volume reduces by{' '}
            {Math.round(strategy.taperVolumeReductionFraction * 100)}%, quality becomes easy, and
            no run is scheduled on race eve or race day.
          </li>
          <li>
            One quality session at most per week, alternating intervals and tempo; 4–5 run days also
            include a second, baseline-distance long run. At least two days are kept free of running.
          </li>
          <li>
            RPE guidance is included. Personalized heart-rate zones are not configured, so the plan
            does not invent bpm targets.
          </li>
          <li>
            This initial plan is fixed. Activity validation, post-run analysis, and automatic
            recalibration are not enabled.
          </li>
        </ul>
      </div>

      <div className="initial-plan__roadmap-wrap">
        <h3>Week-by-week targets</h3>
        <div className="initial-plan__roadmap-scroll">
          <table className="initial-plan__roadmap">
            <thead>
              <tr>
                <th scope="col">Week</th>
                <th scope="col">Focus</th>
                <th scope="col">Long-run distance target</th>
                <th scope="col">Pace target</th>
                <th scope="col">Planned volume</th>
              </tr>
            </thead>
            <tbody>
              {strategy.roadmap.map((week) => (
                <tr key={week.weekNumber}>
                  <th scope="row">
                    <span>Week {week.weekNumber}</span>
                    <small>
                      {formatDate(`${week.weekOf}T12:00:00`)} –{' '}
                      {formatDate(`${week.weekEnds}T12:00:00`)}
                    </small>
                  </th>
                  <td>
                    <span className={`initial-plan__focus initial-plan__focus--${week.focus}`}>
                      {focusLabel(week.focus)}
                    </span>
                  </td>
                  <td>
                    {week.targetComfortableDistanceKm.toFixed(1)} km
                    {week.distanceProgressKm > 0 && (
                      <small>+{week.distanceProgressKm.toFixed(1)} km this focus week</small>
                    )}
                    {week.distanceProgressKm === 0 && <small>Maintained this week</small>}
                  </td>
                  <td>
                    {formatPace(week.targetPaceSecPerKm)}
                    {week.paceImprovementSecPerKm > 0 && (
                      <small>{week.paceImprovementSecPerKm} sec/km faster this focus week</small>
                    )}
                    {week.paceImprovementSecPerKm === 0 && <small>Maintained this week</small>}
                  </td>
                  <td>{week.weeklyMileageKm.toFixed(1)} km</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="initial-plan__schedule">
        <h3>Dated running schedule</h3>
        {strategy.roadmap.map((week) => {
          const sessions = plan.sessions
            .filter(
              (session) =>
                session.date != null &&
                session.date >= week.weekOf &&
                session.date <= week.weekEnds,
            )
            .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))

          return (
            <section className="initial-plan__week" key={week.weekNumber}>
              <header>
                <div>
                  <h4>
                    Week {week.weekNumber} · {focusLabel(week.focus)}
                  </h4>
                  <p>
                    {formatDate(`${week.weekOf}T12:00:00`)} –{' '}
                    {formatDate(`${week.weekEnds}T12:00:00`)}
                  </p>
                </div>
                <span>{week.weeklyMileageKm.toFixed(1)} km planned</span>
              </header>
              <ol>
                {sessions.map((session) => (
                  <li
                    className={`initial-plan__session initial-plan__session--${session.type}`}
                    key={session.id}
                  >
                    <time dateTime={session.date}>{sessionDate(session)}</time>
                    <div>
                      <strong>
                        {session.title}
                        {session.distanceKm != null && ` · ${session.distanceKm.toFixed(1)} km`}
                      </strong>
                      <p>{session.purpose}</p>
                      {session.type !== 'rest' && (
                        <p className="initial-plan__prescription">
                          {session.prescription.structure === 'intervals' &&
                          session.prescription.reps != null &&
                          session.prescription.repWorkSec != null &&
                          session.prescription.repRecoverySec != null
                            ? `${session.prescription.reps} × ${Math.round(session.prescription.repWorkSec / 60)} min work / ${Math.round(session.prescription.repRecoverySec / 60)} min easy`
                            : `Warm-up ${session.prescription.warmUpKm.toFixed(1)} km · work ${session.prescription.workDistanceKm?.toFixed(1) ?? '—'} km · cool-down ${session.prescription.coolDownKm.toFixed(1)} km`}
                          {session.prescription.structure === 'intervals' &&
                            ` · warm-up ${session.prescription.warmUpKm.toFixed(1)} km · cool-down ${session.prescription.coolDownKm.toFixed(1)} km`}
                        </p>
                      )}
                    </div>
                    {session.prescription.paceBand && (
                      <span>
                        {formatPaceBand(
                          session.prescription.paceBand.minSecPerKm,
                          session.prescription.paceBand.maxSecPerKm,
                        )}
                      </span>
                    )}
                  </li>
                ))}
                {sessions.length === 0 && <li className="initial-plan__empty">No training days before race day this week.</li>}
              </ol>
            </section>
          )
        })}
      </div>
    </section>
  )
}
