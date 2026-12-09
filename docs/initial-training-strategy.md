# Initial Training Strategy

New plans use a complete, fixed schedule generated once from current fitness and
the race date. The previous one-week adaptive flow is documented as historical in
[plan-creation-logic.md](./plan-creation-logic.md).

## Inputs and validation

- Race distance, goal time, race date, and 1–5 planned running days per week.
- At least three qualifying Garmin runs (30+ minutes) are required.
- Current pace comes from the nearest unlocked median fitness profile; the
  current pace anchor is the average of its Best and Median paces (Median only
  when no Best row exists). The comfortable-distance baseline is the longest
  distance in the most recent three qualifying runs; typical session distance
  is the median of the shorter runs, with a 4 km floor.
- The race date must be at least seven days away.
- Pace and distance gaps are reported, not rejected using universal rate limits.
  Research does not establish a generally valid weekly improvement ceiling.

The plan calculates the changes required by the selected race date. They are
planning targets—not evidence-based predictions or guarantees of physiological
improvement. The coach does not currently have injury, recovery, strength, or
subjective-effort inputs to establish individual safety limits.

## Gap and week calculations

- Distance gap: `max(0, race distance − current longest qualifying run)`.
- Pace gap: `max(0, current pace − goal pace)` in seconds per kilometre.
- The horizon includes calendar weeks from the current Monday through the race
  week. The final calendar week is reserved as a taper, separate from the
  distance/pace/deload cycle. The race date itself is not a training session.
- When both gaps remain, the cycle is **distance focus → pace focus → deload**,
  repeated until the taper week.
- When only one gap remains, its focus repeats in every non-deload week.
- When both are already met, non-deload weeks maintain the current targets.
- Each gap is divided across its corresponding focus weeks. Rounding is applied
  to displayed weekly targets, and the final focus week lands on the target.
- Deload weeks hold the distance and pace targets, reduce each scheduled run's
  distance by 20%, and replace the quality session with easy running.
- The race-week taper holds the targets, reduces scheduled run distances by 35%,
  converts quality and secondary long runs to easy running, and never schedules
  a run on race eve or race day. If no other run remains, the schedule moves one
  run to the latest available day at least two days before the race when the
  taper week and plan start leave room.

## Weekly schedule

The generated schedule uses up to five run days, leaving at least two days
without running. The first and race weeks can be partial.

| Run days | Weekly structure |
|----------|------------------|
| 1 | Long run |
| 2 | Quality + long run |
| 3 | Easy + one quality + long run |
| 4 | Two long runs + one quality + one easy run |
| 5 | Two long runs + one quality + two easy runs |

Build weeks alternate one quality session between controlled intervals
(5 × 3 minutes strong / 2 minutes easy) and continuous tempo. Effort guidance
uses RPE; personalized heart-rate zones are not configured, so no bpm targets are
invented. Distance-focus weeks hold the pace target; pace-focus weeks hold the
comfortable-distance target. Deloads have no quality session.

All dated sessions and the week-by-week target roadmap are persisted together
with the plan. The dashboard shows the starting point, required per-focus-week
steps, deload policy, full roadmap, and session schedule.

## Static-plan behavior

This Strategy 1 plan is not recalibrated after creation. Dashboard loads do not
map Garmin activities, score runs, advance weeks, or rewrite sessions. Run
evaluation and progressive legacy plans are no longer supported.

The plan and sessions are written transactionally to `training_plans` and
`plan_sessions`; its strategy snapshot is stored in the plan's `fitness` JSONB.
Apply `server/sql/migrations/20261209_static_plan_only.sql` after the initial
strategy migration to remove legacy plan rows, adaptation data, and unused
columns from existing databases.
