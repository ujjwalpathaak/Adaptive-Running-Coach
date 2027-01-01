# Adaptive Running Coach

Adaptive Running Coach dashboard with a React (Vite) frontend and Node (Express) API. The backend has a PostgreSQL schema and Garmin Personal API integration.

## Stack

- **client/** — Vite, React, TypeScript, React Router
- **server/** — Express, TypeScript (`tsx`)

## Setup

```bash
npm run install:all
```

Or install each package separately:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

## Run locally

From the repo root:

```bash
npm run dev
```

- Dashboard: http://localhost:5173  
- API: http://localhost:4000  

Vite proxies `/api/health`, `/api/auth/session`, `/api/garmin/status`, and
`/api/garmin/connection`, plus the exact `/api/garmin/runs` path and
`/api/engine/*`, to Spring Boot on port 8080. Run details and
other `/api` requests use the Express server.
Start the separate `Running-Coach` project to use those endpoints. Garmin
connection changes require PostgreSQL, Redis, and the same encryption key as
Node.js; see the Spring Boot README for configuration. Spring's Garmin endpoints
allow all origins for development; Node.js still uses `CLIENT_ORIGINS`. Health
reports Spring Boot availability only.
Google sign-in runs in Spring Boot: set its `GOOGLE_CLIENT_ID` to the frontend's
`VITE_GOOGLE_CLIENT_ID` and configure the same `CLIENT_ORIGINS` as Node.js.
On the Garmin runs page, filter loaded runs by UTC date and activity type, or
sort them by date, distance, or pace. Filtering does not trigger another sync.
The dashboard uses the Spring training engine. It shows best and median 5K, 10K,
15K, 21K, and 42K efforts from stored runs. Goal feasibility can be previewed
before creating a plan with the Progressive Distance and Pace strategy. The
Settings page chooses strategies. The Node.js plan endpoints remain but the dashboard no
longer calls them.

## AI coach

Open **AI coach** in the navigation and connect your own Gemini API key. The
Spring backend requires a separate `GEMINI_KEY_ENCRYPTION_KEY`; see its README
for configuration. You can ask about saved plans, goals and runs, or use the
workout, resync and run shortcuts for a focused explanation.

The coach is read-only and uses stored data without triggering a sync. With your
consent, your question and relevant training data, potentially including heart
rate, are sent to Google Gemini; usage may incur charges. The app does not save
chat history, although up to six recent messages (limited to 3,000 characters
each) are sent with follow-up questions.
Answers may be inaccurate and are not medical advice.

## Plan rules

- The app opens straight on the dashboard (no landing page).
- If there is **no active plan**, only the setup form is shown (no activities / weekly plan).
- Setup previews goal feasibility before plan creation. A valid ambitious goal is not rejected.
- Plan creation needs at least one synced run from the previous 28 days.
- Only **one** plan can be active at a time.
- After creation, the plan is **locked** (sessions cannot be edited).
- Weekly resync compares the previous week's recorded and planned distance, updates future sessions, and shows its change history.
- Weekly tables suggest same-day Garmin matches and show other recorded runs separately; suggestions do not confirm workout completion.
- Refreshing the fitness profile also updates the weekly recorded-run view.
- Daily profile refresh is tracked per athlete by the Spring backend; failed or disconnected refreshes are retried.
- From race eve in UTC, the dashboard saves a one-time comparison of the starting and current fitness profiles. Both use all stored runs.
- The completion comparison excludes runs starting on race day or later in UTC.
- Use **End plan** to clear it, then set up a new plan.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/session` | Exchange a Google ID token for a session cookie |
| `GET` | `/api/auth/session` | Restore the current session |
| `DELETE` | `/api/auth/session` | Revoke the current session |
| `GET` | `/api/athlete` | Athlete profile summary |
| `GET` | `/api/activities` | Recent runs |
| `GET` | `/api/garmin/runs` | List and sync Garmin runs |
| `GET`, `PUT`, `DELETE` | `/api/engine/ai/connection` | Read status, verify/save, or remove a Gemini key |
| `POST` | `/api/engine/ai/chat` | Ask a read-only question using stored training data |
| `GET` | `/api/plan/current` | `{ plan: TrainingPlan \| null }` |
| `POST` | `/api/plan` | Create the single active plan (409 if one exists) |
| `POST` | `/api/plan/end` | End the active plan so a new one can be created |

Authenticated endpoints require a PostgreSQL-backed HttpOnly session cookie. See
[server setup](./server/README.md) for Google sign-in, `CLIENT_ORIGINS`, and database
configuration.

## Remaining work

- Real Garmin Connect OAuth / activity sync
- Durable training plan and retained-week persistence
- Adaptive plan generation from fitness signals
