# Legacy adaptive plan creation logic (historical)

> This describes the previous one-week adaptive creation flow and is retained
> for historical context. New plans use the fixed, race-date-based Strategy 1
> documented in [initial-training-strategy.md](./initial-training-strategy.md).
> The progressive plan path has been removed. The static-plan migration deletes
> legacy progressive plan rows and removes their unused database columns.

How the former Fitness Check gated `POST /api/plan` and built one week at a time.

Related: [running-plan-guide-learnings.md](./running-plan-guide-learnings.md) (external coaching principles).
Detailed current-state audit and staged design:
[engine-development-roadmap.md](./engine-development-roadmap.md).

---

## Pipeline overview

```text
Sign in
    → Fitness Check page (/fitness)
    → GET /api/fitness/profile
    → Fitness widget shows readiness + median profiles
    → Goal form
    → Load stored Garmin runs + fitness profiles
    → ① Goal feasibility check  ← fails create if unrealistic
    → ② Fitness gate (last 3 × 30+ min)
    → ③ Calibrate current fitness (pace / longest / typical)
    → ④ Phase + progression (current → goal for THIS week)
    → ⑤ Bare weekly template (easy / quality / long / rest)
    → ⑥ Map this week’s runs (completed / extra / skipped / today)
    → Persist initial plan, sessions, and validation snapshot
```

Code entry: `createPlan` in `server/src/service/planService.ts`.
Fitness UI/API entry: `FitnessCheck` in `client/src/pages/FitnessCheck.tsx`,
`getFitnessProfileController`, and `getFitnessCheck` in
`server/src/service/fitnessProfileService.ts`.

---

## Inputs

| Field | Role |
|-------|------|
| `title` | Display name |
| `raceDistanceKm` | Event distance |
| `raceGoalTimeSec` | Target finish → goal pace |
| `targetDate` | Race day → days to race + phase |
| `trainingDaysPerWeek` | 2–7 → week skeleton and pace-improvement allowance |

Constraints: one active plan at a time (409 if already active).

---

## Step ② — Fitness gate

**Modules:** `server/src/engine/fitness.ts` → `assertFitnessReady`;
`server/src/engine/fitnessProfile.ts` → `buildFitnessProfile`

- Load up to 90 days of Garmin runs (wide window so “last 3” can be found).
- Qualifying run: duration ≥ 30 min and distance &gt; 0.
- Need **at least 3** qualifying runs.
- The Fitness Check and Dashboard remain accessible while the readiness warning
  is shown. During plan creation, goal feasibility is checked first; if it passes,
  this gate still requires three qualifying runs before building a plan.
- When ready, the profile displays the latest three qualifying activities,
  median pace, longest/typical distance, and estimates for 5/10/15 km, half, and
  full marathon. Estimate formula: `median pace (sec/km) × distance (km)`.
- These are low-confidence pace extrapolations, not race predictions. The
  race-time projection is generated on request. Per-distance Median/Best rows
  used for goal comparison are persisted in `fitness_profiles`.

**Fail:** `400` — e.g. *Need at least 3 runs of 30+ minutes…*

---

## Step ③ — Calibrate from last 3 runs

**Modules:** `lastCalibrationRuns`, `assessFitness`

Plan validation reads stored Garmin runs from `run_activities` (last 90 days; it
does not fetch Garmin during plan creation). The **3 most recent** qualifying runs
still gate plan readiness and provide training-volume data. Goal comparisons use the
unlocked Median rows in `fitness_profiles`.

| Metric | How |
|--------|-----|
| `currentPaceSecPerKm` | Average of Best and Median pace from the unlocked profile closest to the race distance |
| `longestRunKm` | Max distance in the last 3 qualifying runs |
| `typicalSessionKm` | Median of non-longest (floor ~4 km) |
| `volumeBaselineKm` | ≈ longest + typical × (days − 1), adjusted by readiness |
| `readiness` | `progress` \| `hold` \| `ease` (HR / sustainability) |

This is the **field pace anchor** (where you are now). Race goal is not used as today’s easy pace.

**Fail:** `400` if no unlocked Median fitness profile is available.

Both Fitness Check and plan creation can derive an individual run's pace from
`durationSec / distanceKm` when Garmin omits average pace.

---

## Step ① — Goal feasibility (vs fitness profiles)

**Modules:** `server/src/engine/strategies.ts` → `GoalFeasibilityAlgorithm`;
`server/src/engine/goalFeasibility.ts` → current `assertGoalFeasible` policy

Compares race goal to the closest unlocked Median fitness profile and the furthest
unlocked profile distance. If the goal looks unachievable, **create stops** with `400`
and a clear message (no plan is stored). If the requested race distance is shorter
than the furthest unlocked profile, the created plan's fitness note points that out.

The shared plan flow averages the Best and Median pace from the closest unlocked
profile. It also calculates the median pace from up to three available qualifying
runs. Both profile paces, the recent-run pace, race/profile distances, and calibration
activity IDs are passed to the selected algorithm. The current policy uses the
Best/Median average; another policy can use the same prepared inputs.

### Current pace rule

- Goal pace = `raceGoalTimeSec / raceDistanceKm`.
- Gap fraction = `(currentPace − goalPace) / currentPace` (0 if already at/faster than goal).
- Three training days/week is the baseline: **1.5% pace improvement per available week**.
  Scale by `min(trainingDaysPerWeek, 4) / 3`, then add **5% slack** (2 days/week:
  1%; 4+ days/week: 2%). More than four days does not increase the estimate further.
- If gap &gt; allowed → error (suggest softer goal time or later race).

### Distance rule

- If race distance &gt; **2.2 ×** furthest unlocked Median profile distance, require enough weeks to build distance (`~ceil((ratio − 1) × 5)` weeks).
- If not enough weeks → error (later date or shorter race).

### Date rule

- Race date in the past / today → error.

### Pass

The successful evaluation's algorithm ID, inputs, result, and metrics are stored
inside the plan's `fitness` JSONB. Rejected validations do not create a plan row.
This profile-based check runs before the three-run readiness gate, so an
unrealistic-goal message is shown first when both checks would fail.

---

## Step ④ — Progression for this week

**Module:** `server/src/engine/progression.ts` → `buildWeekTowardGoal`

- Phase from days to race: base / build / peak / taper (`phases.ts`).
- **Pace blend** from current toward goal (0 at plan start; rises over Mondays; capped so training never jumps to full race pace).
- **Volume** between ability weekly km and race-oriented peak, then phase factor.
- **Floors:** long ≈ ~90% of longest; easy ≈ typical session.

Stores on plan: `startingPaceSecPerKm`, `startingDaysToRace` for later Monday rolls.

---

## Step ⑤ — Bare weekly template

**Module:** `server/src/engine/weeklyBuilder.ts` → `buildWeeklyPlan`

- Place N training days across Mon–Sun.
- Split weekly km into easy / quality / long (+ rest).
- Attach prescriptions (structure, notes, pace band) and expectations for scoring.
- Workout prescription and expectation logic is injected through the
  `WorkoutTypeAlgorithm` strategy. The default registry still uses the
  existing phase-based templates.

---

## Step ⑥ — Map this calendar week

**Modules:** `matcher.ts`, `mapRunsOntoThisWeek`, `applyDayStatuses`

Only runs whose date falls in the current `weekOf`…+6 days:

| Outcome | Rule |
|---------|------|
| **Completed** | Same-day planned session, distance within band → score vs prescription |
| **Extra** | In week but not a planned match → tagged Extra on that day |
| **Skipped** | Past planned workout (non-rest) with no matching run |
| **Today** | UI pin on today’s row |

Sync cursor advances to newest Garmin run. Out-of-week runs are **not** attached.

---

## After create (not part of create, but same engine)

| Event | Behavior |
|-------|----------|
| Dashboard `GET /api/plan/current` | Load the saved initial plan if needed, fetch recent Garmin runs, match unseen runs in the current week, re-apply statuses, and roll the week if `weekOf` is stale |
| Monday roll | Rebuild week further along path to goal; readiness from last week’s signals |
| End plan | Soft-deletes the saved plan, retaining its sessions/history while allowing a new active plan |

At creation, the initial plan row and its sessions are written transactionally to
`training_plans` and `plan_sessions`; the validation snapshot is included in the plan's
`fitness` JSONB. If the server restarts, that initial saved plan and its sessions are
loaded again. Later adaptations and session updates remain in memory and are not written
back to the database, so restart restores the original saved state.

## Replaceable algorithms

`server/src/engine/strategies.ts` defines typed contracts and current default
implementations for fitness profiling, race-time projection, goal feasibility,
progression, weekly structure, workout prescriptions, and run evaluation.
`createEngineAlgorithms()` composes the defaults and accepts replacements; the
plan service uses `defaultEngineAlgorithms`. Goal feasibility receives shared
profile and recent-run measurements and returns a generic result with policy metrics.
The only current goal policy is `pace-gap-distance-v1`; its algorithm ID and
validation snapshot are stored with each created plan. The current implementations are
behavior-preserving wrappers except for the separately tested correction that
places the quality distance slot on the matching training day.

Algorithm selection remains server-side; there is no per-athlete or per-plan
selection setting.

---

## Error summary (create)

| Status | When |
|--------|------|
| 409 | Active plan already exists |
| 400 | Validation (title, dates, days, distance, time) |
| 400 | Fitness gate failed (&lt; 3 × 30 min runs) |
| 400 | No readable pace on last 3 |
| 400 | **Goal unrealistic vs last 3** (pace and/or distance vs time) |
| 503 | Garmin not configured when loading runs |

UI should show `error` body text from these responses on Start plan.

---

## Design principles (locked)

1. **Last 3 runs** = truth about now.  
2. **Race form** = destination.  
3. **Feasibility gate** = refuse fantasy goals early.  
4. **This week** stays near current fitness; blend toward goal over time.  
5. **One locked plan**; adapt via sync + Monday roll, not free edit.
