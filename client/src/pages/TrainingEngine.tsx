import { MainNavigation } from '../components/MainNavigation'
import './Dashboard.css'
import './TrainingEngine.css'

const workflow = [
  {
    step: '01',
    title: 'Complete the fitness check',
    description:
      'Plan setup stays locked until three Garmin runs of at least 30 minutes are available. Their pace and distance data set the starting point for the plan.',
  },
  {
    step: '02',
    title: 'Calculate the required changes',
    description:
      'The engine compares current distance and pace with the race goals, then divides each gap across the matching focus weeks. These are required targets, not guaranteed performance gains.',
  },
  {
    step: '03',
    title: 'Generate the full schedule',
    description:
      'The race date sets the horizon. Distance and pace focus alternate when both goals are unmet; a deload is scheduled every third week. Choose 1–5 run days, with at least two rest days.',
  },
  {
    step: '04',
    title: 'See every week before you start',
    description:
      'The dashboard shows the distance and pace target for each week plus dated session prescriptions. Three-run weeks use easy, one quality session, and a long run; intervals and tempo alternate.',
  },
  {
    step: '05',
    title: 'Execute a fixed initial plan',
    description:
      'This initial strategy is static: activity validation, post-run analysis, automatic recalibration, and schedule adjustments are not enabled.',
  },
]

export function TrainingEngine() {
  return (
    <div className="dash">
      <header className="dash__top">
        <div>
          <p className="dash__brand">Adaptive Running Coach</p>
          <p className="dash__greeting">Training engine</p>
        </div>
        <MainNavigation active="engine" />
      </header>

      <main className="engine" aria-labelledby="engine-heading">
        <p className="dash__eyebrow">How your plan is made</p>
        <h1 id="engine-heading">A plan built from where you are now</h1>
        <p className="engine__intro">
          The initial-plan engine is a set of transparent rules—not an AI coach or a validated
          medical program. It uses recent Garmin activity as a starting point and lays out the
          required steps through race day without claiming those steps predict adaptation.
        </p>

        <section aria-labelledby="engine-flow-heading">
          <h2 id="engine-flow-heading">The plan cycle</h2>
          <ol className="engine__steps">
            {workflow.map((item) => (
              <li className="engine__step" key={item.step}>
                <span className="engine__step-number">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="engine__phases-section" aria-labelledby="cycle-heading">
          <h2 id="cycle-heading">Focus and recovery cycle</h2>
          <dl className="engine__phases">
            <div>
              <dt>Distance focus</dt>
              <dd>Raise the comfortable long-run distance; hold the pace target.</dd>
            </div>
            <div>
              <dt>Pace focus</dt>
              <dd>Move the training pace target toward goal pace; hold distance.</dd>
            </div>
            <div>
              <dt>Deload</dt>
              <dd>Every third week: reduce session distance by 20% and replace quality with easy running.</dd>
            </div>
            <div>
              <dt>Maintenance</dt>
              <dd>If both goals are already met, keep the current targets between deloads.</dd>
            </div>
          </dl>
          <p className="engine__phase-note">
            When both goals need work, distance and pace focus weeks alternate. A quality session is
            included at most once per week and alternates between intervals and tempo.
          </p>
        </section>

        <section className="engine__principles" aria-labelledby="principles-heading">
          <h2 id="principles-heading">Training principles behind it</h2>
          <ul>
            <li>
              <strong>Current fitness first.</strong> Training paces start from recent running,
              not from the goal pace alone.
            </li>
            <li>
              <strong>Every session has a purpose.</strong> Easy and long runs build repeatable
              aerobic work; quality sessions provide a controlled intensity stimulus.
            </li>
            <li>
              <strong>Progress one main lever at a time.</strong> Distance and pace targets are
              separated into focus weeks, with a scheduled deload every third week.
            </li>
            <li>
              <strong>Recovery matters.</strong> A plan should be executable and repeatable,
              not just ambitious on paper.
            </li>
          </ul>
          <p className="engine__reference">
            These principles are adapted for this project from the{' '}
            <a
              href="https://svgn.com.au/guides/running-plan-guide"
              target="_blank"
              rel="noreferrer"
            >
              SVGN running-plan guide
            </a>
            . They are design guidance, not a formal licensed training methodology.
          </p>
        </section>

        <aside className="engine__limits" aria-labelledby="limits-heading">
          <h2 id="limits-heading">What is not covered yet</h2>
          <p>
            No injury, sleep, life-stress, strength-training, or subjective-effort inputs are
            included. Progression steps do not represent evidence-based safety limits or guaranteed
            gains. The plan does not validate completed activities, re-estimate fitness, adjust the
            schedule, or record the race result after creation.
          </p>
        </aside>
      </main>
    </div>
  )
}
