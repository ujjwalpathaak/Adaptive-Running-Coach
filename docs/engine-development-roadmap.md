# Legacy Training Engine Behavior and Development Roadmap

> This roadmap predates Strategy 1. New plan creation and current initial-plan
> behavior are documented in [initial-training-strategy.md](./initial-training-strategy.md).
> The details below are historical. The progressive plan path and its database
> fields have been removed; they do not describe the current implementation.

This is the working reference for understanding, reviewing, and changing the
Adaptive Running Coach engine. It records both what the code does today and the
target process agreed so far. Proposed behavior is marked **Target**; it is not
implemented merely because it appears here.

The engine is rule-based. It does not currently use an LLM to create workouts.
The training principles are adapted from the public
[SVGN running-plan guide](https://svgn.com.au/guides/running-plan-guide) and
summarized in [running-plan-guide-learnings.md](./running-plan-guide-learnings.md).
This is a design reference, not a licensed or clinically validated training
methodology.

## 1. End-to-end lifecycle

```text
Sign in
  → Connect Garmin
  → Complete fitness check and review profile
  → Enter race goal and athlete preferences
  → Run a replaceable feasibility algorithm
      → fail: explain reasons; keep the plan locked
      → pass: build the first week
  → Sync and score workouts
  → Run the selected progression algorithm each Monday
  → Continue until goal/completion rule or race timeline ends
  → Record outcome and retain plan/week history
```

### Current implementation

The current path is shorter and less durable:

1. `POST /api/plan` receives title, race distance, goal time, race date, and
   training days.
2. The service fetches up to 80 Garmin activities from approximately the last
   90 days.
3. It requires three activities of at least 30 minutes and estimates a starting
   pace and volume from the three most recent qualifying runs.
4. It runs a rule-based goal check, builds one seven-day week, and stores the
   active plan in a process-local `Map`.
5. `GET /api/plan/current` fetches recent Garmin activity and synchronizes runs
   onto the current week. The week advances when the dashboard is opened after
   Monday; there is no Monday cron job.
6. **End plan** deletes the plan from memory. Race day does not automatically
   complete it or record a result.

Code entry points: [planController.ts](../server/src/controllers/planController.ts),
[planService.ts](../server/src/service/planService.ts), and [api.ts](../server/src/routes/api.ts).
The table/model CRUD in [plan.ts](../server/src/models/plan.ts) is not yet
connected to the plan service; a server restart loses the active plan.

## 2. Current algorithms and calculations

### 2.1 Fitness gate and baseline

Implemented in [fitness.ts](../server/src/engine/fitness.ts) and called by
`createPlan` in `planService.ts`.

- A qualifying run has duration `>= 1,800 seconds` and distance `> 0`.
- The request loads activities from a 90-day range (limit 80); the newest three
  qualifying activities are used for calibration.
- Current pace is the median pace of those runs. When Garmin omits average pace,
  the engine derives that run's pace as `duration / distance`.
- Longest distance is the maximum of the three.
- Typical distance is the median of the other distances, with a 4 km floor.
- Ability-week estimate:
  `longest distance + typical distance × max(1, training days − 1)`.
- Current volume estimate is the greater of 92% of that ability estimate and
  the sum of the three calibration distances.
- Readiness is `ease` when at least two calibration runs have average HR >= 165;
  otherwise it is `progress` when median pace is close to the estimated easy
  pace and high-HR runs are limited; otherwise it is `hold`.
- Baseline volume is adjusted by +3% for `progress`, -5% for `ease`, unchanged
  for `hold`.

The `FITNESS_WINDOW_DAYS` constant is 14, but the current plan-creation gate
does not filter calibration runs to that 14-day window: the current request
supplies the wider 90-day activity set.

**Implemented in this milestone:** the Fitness Check shows the latest three
qualifying activities, median pace, longest/typical distance, and estimates for
5 km, 10 km, 15 km, half marathon (21.0975 km), and marathon (42.195 km). The
selected estimate is median pace × distance, explicitly labeled low-confidence
and not a race prediction. The result is derived on request, not persisted yet.

### 2.2 Goal feasibility

Implemented in [goalFeasibility.ts](../server/src/engine/goalFeasibility.ts).
The current check:

- Computes goal pace as `goal time / race distance`.
- Computes pace gap as `(current pace - goal pace) / current pace`, or zero when
  current pace is already at/under goal pace.
- Allows approximately `1% × weeks available + 5%` pace improvement.
- Rejects a gap over 40% when fewer than 20 weeks remain.
- If race distance exceeds 2.2 times the longest calibration run, estimates
  build time as `ceil((race distance / longest run - 1) × 5)` weeks.
- Rejects a race date less than seven days away at plan creation.

This is a simple V1 heuristic, not a calibrated prediction model. It returns a
message but does not yet expose a versioned algorithm result or persist why a
goal passed/failed.

**Target:** feasibility is a replaceable strategy that returns `pass/fail`,
reason codes, human-readable explanations, supporting metrics, and an algorithm
ID/version. A failure must not create or mutate an active plan.

### 2.3 Phases, pace, and progression

Implemented in [phases.ts](../server/src/engine/phases.ts),
[paces.ts](../server/src/engine/paces.ts), and
[progression.ts](../server/src/engine/progression.ts).

Phases are calendar-based:

| Phase | Days remaining |
|---|---:|
| Base | More than 56 |
| Build | 29–56 |
| Peak | 15–28 |
| Taper | 14 or fewer |

Current pace bands are anchored to the last-three-run median, unless current
pace is already close to the goal. In that case bands are derived from goal
pace. Otherwise, the bands are approximately:

- Easy centered around current pace × 1.10.
- Long centered around current pace × 1.02.
- Quality centered around current pace × 0.95.

The race-goal blend grows over the available calendar and is capped by phase.
The progression focus cycles through volume, pace, volume, and deload. An
`ease` readiness signal suppresses progression; a `progress` signal may add a
small volume increase.

### 2.4 Weekly structure and workout types

Implemented in [weeklyBuilder.ts](../server/src/engine/weeklyBuilder.ts) and
[templates.ts](../server/src/engine/templates.ts).

- A week has seven dated rows. Training days are spread across Monday–Sunday;
  other days become rest.
- For two training days, the initial distance split is 40% easy / 60% long.
- For three or more, the long run is normally 36% of volume (32% during taper),
  quality is normally 22% (18% during taper), with remaining distance assigned
  to easy running. Floors can raise the long/easy distances to current
  capability, so the final total can differ from the initial target.
- Quality prescription by phase: base 8 × 1-minute fartlek; build 5 ×
  3-minute intervals; peak 3 × 8-minute threshold; taper 4 × 2-minute
  sharpeners. Recovery is included in each prescription.
- Current session types are only `easy`, `quality`, `long`, and `rest`.
  Workout structures such as intervals are represented inside a quality
  prescription; lactate-threshold training is not currently a separate
  selectable workout type.

**Correctness fix in this change:** the quality day is now selected by the
quality-distance slot's training-day position. A regression test checks the
quality allocation for 2–7 training days.

**Target:** separate interfaces for weekly-structure algorithms and workout
type strategies. A structure chooses the calendar and session mix; each workout
strategy supplies its prescription, required inputs, and evaluation
expectations. Selection should be explicit and versioned, not scattered across
the plan service.

### 2.5 Run matching, scoring, and adaptation

Implemented in [matcher.ts](../server/src/engine/matcher.ts),
[scorer.ts](../server/src/engine/scorer.ts), and
[adapter.ts](../server/src/engine/adapter.ts).

- Dashboard sync considers only activities in the active week.
- A run matches an incomplete runnable session on the same calendar date when
  its distance is 50%–160% of the planned distance.
- A non-matching run on a date with a session is attached as an extra.
- Less than 50% of planned distance scores `missed`; below the minimum expected
  distance scores `partial`.
- Pace is compared to the session pace band. A clearly fast run can score
  `too_hard` when accompanied by fade/high-HR evidence; a clearly slow run
  without fade can score `too_easy`; otherwise it generally scores `on_track`.
- Good signals may raise weekly volume, hard/partial signals soften upcoming
  work, and repeated hard signals can trigger a deload.

Current limitations: the maximum-distance expectation is not enforced by the
scorer; session HR caps are `null`; automatic Garmin sync does not calculate
late-run fade. A skipped day without a run is marked skipped but does not go
through the same score/adaptation path.

### 2.6 Monday progression and plan completion

There is currently no scheduler dependency or cron job. The next week is
generated lazily when `/api/plan/current` is requested after the plan's `weekOf`
is older than the current Monday. The recent activity list is fetched again;
the sync cursor is recorded but not used to query only newer activities.

There is no automatic terminal state at goal pace or race date. The current
manual end action removes the in-memory state. It does not retain a completed
plan, race result, or historical weeks.

## 3. Target goals, in dependency order

### Goal 1 — Fitness check and profile gate

1. Keep Garmin connection/setup reachable so the athlete can satisfy the gate.
2. Require at least three Garmin runs of 30 minutes before declaring the
   fitness profile ready.
3. This milestone creates a profile response containing source runs,
   assessment date, selected algorithm/version, baseline metrics, and projected
   times for 5/10/15 km, half, and full marathon. Persistence/history is
   deferred to the durable-data stage.
4. If incomplete, show the exact blocker and next action (for example, connect
   Garmin or complete another qualifying run).
5. Keep explanatory/help pages reachable; block plan creation and other
   dependent coaching pages until ready.
6. Recalculate the profile only when its input set changes or the athlete
   explicitly requests refresh; retain profile history if needed for later
   comparison.

Acceptance: fewer than three qualifying runs never creates a profile marked
ready; a ready profile shows which runs and which algorithm produced each
estimate; blocked routes explain how to unblock.

### Goal 2 — Goal and athlete inputs

Collect event distance, target time, race date, preferred running days, and
the requested age, gender, and height fields. Decide which fields are required,
how they are represented, why each is used, and whether it is persisted before
building the form. Do not silently collect demographic data that no selected
algorithm uses.

### Goals 3–4 — Replaceable feasibility algorithms

Define an algorithm contract with explicit inputs/results, stable algorithm
ID/version, metrics, pass/fail, and explainable reasons. A failed result blocks
the next wizard stage and leaves the plan unchanged. A passing result advances
to weekly structure. Keep the current heuristic as a named V1 strategy until a
replacement is selected and compared against test cases.

### Goals 5–7 — Replaceable week and workout strategies

Define independent extension points for:

- **Weekly structure:** days available, preferred weekdays, recovery spacing,
  long-run placement, other training load, race distance/phase, and volume
  limits → dated session skeleton.
- **Workout type:** easy, long, intervals, threshold/lactate, tempo, hills,
  rest/recovery, and future types → prescription plus measurable expectations.
- **Basic week composition:** combine selected workouts into the structure,
  enforce weekly totals/floors, validate no conflicting or impossible sessions,
  and return explainable reasons.

The selected algorithm names and versions should be stored with the generated
plan/week so future changes do not silently rewrite old decisions.

### Goal 8 — Monday update

Replace dashboard-open week mutation with an idempotent scheduled job and a
catch-up path for missed jobs. The job should load durable plan/week/run state,
invoke a replaceable progression strategy, validate its result, persist the new
week plus an audit, and be safe to retry. Scheduler time and athlete timezone
must be decided first.

### Goal 9 — Continue, stop, and finish

Continue the weekly cycle until a clearly defined completion condition occurs:
goal performance is demonstrated, the race timeline ends, or the athlete
manually ends/pauses the plan. Preserve the plan, weeks, linked activities,
algorithm versions, and race outcome. Distinguish `active`, `completed`,
`abandoned`, and `paused`; do not treat all end actions as the same event.

## 4. Proposed strategy contracts

Use TypeScript interfaces for stable contracts and classes implementing those
interfaces for concrete algorithms. Keep orchestration separate from math.
Initial contracts should cover:

```text
FitnessProfileAlgorithm.build(input) -> profile + source activities + version
GoalFeasibilityAlgorithm.evaluate(profile, goal, preferences) -> pass/fail + reasons
WeeklyStructureAlgorithm.build(inputs) -> dated skeleton + validation
WorkoutTypeStrategy.prescribe(inputs) -> workout + expectations
PlanProgressionAlgorithm.advance(plan, week outcomes) -> next plan/week + reasons
RunEvaluationAlgorithm.score(workout, activity) -> signal + evidence
```

Each algorithm should be deterministic for the same versioned inputs, validate
its input/output, and avoid database/UI dependencies. The registry/orchestrator
selects an implementation; it should be possible to substitute a strategy in
tests without changing the engine service. Strategy version and inputs must be
auditable for any persisted result.

## 5. Implementation sequence and review gates

1. **Document current state and open decisions** — this document plus the two
   linked engine notes. Confirm rules and language before changing outputs.
2. **Strategy contracts and default V1 registry** — wrap current behavior first;
   verify parity with golden tests before adding alternatives.
3. **Fitness profile and gate** — decide projection formula and demographic
   policy; add profile persistence, endpoint, onboarding route, and route gate.
4. **Goal wizard and feasibility plugins** — add explainable outcomes and
   block/advance behavior; test pass/fail and no partial writes.
5. **Weekly/workout strategy plugins** — fix quality-day placement, support
   selected weekdays and workout types, and validate constraints.
6. **Evaluation/adaptation** — add tests for distance/pace/HR/fade, missed and
   partial sessions, duplicate syncs, and fatigue/deload behavior.
7. **Durable history and Monday scheduler** — persist runs, plan snapshots,
   outcomes, and audits; make scheduled execution idempotent and recoverable.
8. **Completion workflow** — define pace/time criteria, race result capture,
   completion state, and final report.

Each stage is reviewed before proceeding. No new algorithm becomes the default
until its formulas, known limits, test cases, and user-facing explanations are
agreed.

## 6. Decisions confirmed

1. Use median pace × each target distance for the first profile estimate. Label
   it as a rough pace extrapolation, not a race prediction.
2. Age, gender, and height may be optional goal-setting metadata, but they do
   not influence V1 training algorithms. Their form/storage belongs to the Goal
   Setting stage.
3. Keep the Fitness Check, Garmin connection/runs, and Engine explanation
   accessible while fitness is incomplete. Gate plan/dashboard coaching until
   the profile is ready.

## 7. Open decisions to resolve before later behavior changes

1. **Race-time prediction:** Should projections use Riegel's distance-exponent
   formula or another model later? Ordinary 30-minute training runs are not
   necessarily race efforts, so estimates need uncertainty labels.
2. **Demographics:** What exact age range/units and gender choices/free-text
   handling should be supported when the Goal Setting form is built? Height
   currently has no clear role in this engine.
3. **Training availability:** Is a number of days per week enough for V1, or
   must the athlete choose exact weekdays and other training/strength days?
4. **Monday schedule:** Which time and timezone should run the job? What is the
   catch-up behavior if the server is offline on Monday?
5. **Finish condition:** Does “pace is reached” mean a workout meets goal pace,
   a distance-specific predicted race time meets the goal, or an actual race
   result meets it? What tolerance and confirmation are required?
6. **Multiple algorithms:** Should algorithm choice be global, selected per
   athlete, or selected per plan? Existing plans need to retain their original
   algorithm version.

## 7. Test expectations

Add focused, deterministic tests at each stage:

- Fitness gate boundaries (2 vs 3 qualifying runs; 29:59 vs 30:00; missing
  pace; stale runs).
- Prediction units and known reference examples for every target distance.
- Goal feasibility boundaries, reason codes, and unchanged plan state on fail.
- Weekly distributions for 2–7 days, preferred-day constraints, phase changes,
  distance floors, and exactly one intended quality session where applicable.
- Every workout strategy's prescription and expectation.
- Run matching boundaries (date and distance), duplicate activities, extras,
  partial/missed/too-hard/too-easy scoring, and adaptation mutations.
- Monday idempotence, missed-job catch-up, race-day transitions, and completion
  persistence.

The current server test script only runs secret-encryption tests; engine tests
are still to be added.
