import { Link } from 'react-router-dom'
import { SignOutButton } from '../GoogleSignIn'
import './Dashboard.css'
import './TrainingEngine.css'

const workflow = [
  {
    step: '01',
    title: 'Complete the fitness check',
    description:
      'Plan setup stays locked until three Garmin runs of at least 30 minutes are available. The Fitness page shows your median pace, recent distances, and low-confidence pace-based estimates for common race distances.',
  },
  {
    step: '02',
    title: 'Check the race goal',
    description:
      'Race distance, goal time, and date are checked against the current running baseline. A rough rule-based check can reject goals that appear too aggressive for the time available.',
  },
  {
    step: '03',
    title: 'Build this week',
    description:
      'For 2–7 training days, the engine sets a phase from time to race, blends current pace gradually toward goal pace, and schedules easy, quality, long, and rest days.',
  },
  {
    step: '04',
    title: 'Learn from completed runs',
    description:
      'When the dashboard opens, Garmin runs are matched to this week’s sessions by date and distance. A same-day run between 50% and 160% of the planned distance can match; unmatched runs are shown as extras.',
  },
  {
    step: '05',
    title: 'Progress or ease back',
    description:
      'Run signals can adjust upcoming sessions. The weekly cycle alternates its main progression focus and includes a planned lower-volume week; repeated hard or partial runs can also trigger easing.',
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
        <nav className="dash__nav" aria-label="Main navigation">
          <Link to="/">Dashboard</Link>
          <Link to="/fitness">Fitness</Link>
          <Link to="/runs">Garmin runs</Link>
          <Link to="/engine" aria-current="page">
            Engine
          </Link>
          <SignOutButton />
        </nav>
      </header>

      <main className="engine" aria-labelledby="engine-heading">
        <p className="dash__eyebrow">How your plan is made</p>
        <h1 id="engine-heading">A plan built from where you are now</h1>
        <p className="engine__intro">
          The current engine is a set of transparent rules—not an AI coach or a validated
          medical program. It uses recent Garmin activity as a starting point, treats your
          race goal as a direction, and adjusts the week as runs come in.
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

        <section className="engine__phases-section" aria-labelledby="phases-heading">
          <h2 id="phases-heading">Training phases</h2>
          <dl className="engine__phases">
            <div>
              <dt>Base</dt>
              <dd>More than 56 days to race</dd>
            </div>
            <div>
              <dt>Build</dt>
              <dd>29–56 days to race</dd>
            </div>
            <div>
              <dt>Peak</dt>
              <dd>15–28 days to race</dd>
            </div>
            <div>
              <dt>Taper</dt>
              <dd>14 days or fewer</dd>
            </div>
          </dl>
          <p className="engine__phase-note">
            Quality sessions change with the phase: base uses 8 × 1-minute fartlek efforts,
            build uses 5 × 3-minute intervals, peak uses 3 × 8-minute threshold efforts, and
            taper uses 4 × 2-minute sharpeners, each with easy recovery.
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
              <strong>Progress one main lever at a time.</strong> Volume and pace progression
              alternate, with lower-volume weeks and easier adjustments when signals are poor.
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
            The current version does not account for injury history, sleep, life stress,
            strength training, or subjective effort. Automatic run scoring relies mainly on
            distance and pace; heart-rate and fatigue signals are not fully integrated.
            The fitness profile is derived from Garmin data when requested and is not yet
            persisted. Optional age, gender, and height inputs are not used in V1 algorithms.
            Plans currently live in server memory, and race day does not automatically close
            a plan or record a finish result.
          </p>
        </aside>
      </main>
    </div>
  )
}
