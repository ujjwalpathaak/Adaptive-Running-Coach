# Adaptive Running Coach — BE

Node (Express + TypeScript) API for Adaptive Running Coach.

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

API listens on http://localhost:4000.

## PostgreSQL

The server uses a PostgreSQL connection pool configured by `DATABASE_URL`. The local
development database `adaptive_running_coach` is initialized from the schema without
seed data.
The example URI uses the local Unix socket and current OS user. Replace it with your
PostgreSQL connection URI when using a different database:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

The database pool connects lazily when a service uses it, so the API can start before
`DATABASE_URL` is configured. `checkDatabaseConnection()` is available for an explicit
connection check.

The initial table structure is in `sql/schema.sql`. Apply it to a new or existing local
database with:

```bash
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/schema.sql
```

Reapplying `sql/schema.sql` to a new database creates the per-distance
`fitness_profiles` table. To migrate an existing database from the previous
fitness profile layout:

```bash
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/migrations/20261208_fitness_profiles_by_distance.sql
```

Each athlete gets two rows for each standard distance (Median and Best). A distance
is unlocked when a matching run exists. Its summaries are recalculated from
`run_activities` when a new matching activity is imported.

To retain ended training plans as soft-deleted history, apply:

```bash
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/migrations/20261208_soft_delete_training_plans.sql
```

For existing databases, apply the initial strategy migration and then remove the retired
progressive-plan data and columns:

```bash
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/migrations/20261209_initial_training_strategy.sql
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/migrations/20261209_static_plan_only.sql
```

The static-plan migration deletes legacy progressive plans and their sessions, removes
the adaptation audit table and unused plan/session columns, and removes duplicated
prescription notes. Back up the database before applying it.

The plan model persists the full static schedule transactionally in PostgreSQL.
`/api/health` and `POST /api/auth/session` are public; other API routes require an
authenticated session. Reapplying the schema creates new tables such as Garmin fitness
sync state and per-distance cursors without seeding rows.

The client uses Google Identity Services to exchange a Google ID token for a revocable,
PostgreSQL-backed session. The API stores only a SHA-256 hash of a randomly generated
session token and sends the token in an HttpOnly cookie. Sessions last 30 days and are
revoked on sign-out. The cookie uses `SameSite=Lax` and is marked `Secure` in production.
Keep the UI and API on the same site so the browser sends the cookie.

Create a Web application OAuth client in Google Cloud Console and add the development
and deployed client origins as authorized JavaScript origins. Configure the same client
ID on both sides. Set `CLIENT_ORIGINS` to a comma-separated allowlist of exact browser
origins; unsafe requests without an allowed `Origin` are rejected.

```env
# server/.env
GOOGLE_CLIENT_ID=your-web-client-id
CLIENT_ORIGINS=http://localhost:5173,https://your-client.example.com

# client/.env.local
VITE_GOOGLE_CLIENT_ID=your-web-client-id
```

## Per-athlete Garmin key

Each signed-in athlete can connect their own Garmin Connect Personal API key from the
Garmin runs page. The API validates the key with Garmin, encrypts it using AES-256-GCM,
and stores only the encrypted value in PostgreSQL. The key is never returned by the API.

Set `GARMIN_KEY_ENCRYPTION_KEY` in `server/.env` to a 32-byte hex secret before users
connect keys:

```bash
openssl rand -hex 32
```

Keep this secret stable and back it up separately from the database. If it is lost or
changed, stored Garmin keys cannot be decrypted. Re-run `sql/schema.sql` against an
existing database to add the `garmin_connections` table; this does not add or seed rows.

## Pair with UI

Use [Adaptive-Running-Coach---UI](https://github.com/ujjwalpathaak/Adaptive-Running-Coach---UI).

## Garmin Personal API

Each athlete connects their own **Personal** API key from the Garmin runs page. Garmin
Personal API access is for an individual's own data; this is not a shared server-level
key.

1. Configure `GARMIN_KEY_ENCRYPTION_KEY` as documented above.
2. Sign in, then create a key in [Garmin Connect Personal API settings](https://connect.garmin.com/app/settings/personalApiToken).
3. Paste the key on `/runs`; it is verified with Garmin and encrypted before database storage.

Endpoints:

- `GET /api/garmin/status`
- `PUT /api/garmin/connection` — verify and save the signed-in athlete's key
- `DELETE /api/garmin/connection` — remove the signed-in athlete's key and cached data
- `GET /api/garmin/runs` — returns stored runs and checks Garmin for activities since the latest stored run
- `GET /api/garmin/runs/:id` — supports `?refresh=1`
- `POST /api/garmin/cache/clear` — only clears the signed-in athlete's cache

## Cache (Redis primary, memory fallback)

Garmin run summaries are stored in `run_activities`. The runs page reads the full
stored list from Redis when available (24-hour TTL), checks Garmin from one day
before the latest stored activity to cover date-only API filtering, saves new
activities, and returns the combined list. A first sync looks back 90 days. New
activities invalidate the stored-list cache. Garmin detail responses are cached
separately to reduce Personal API requests.

| Store | Role |
| --- | --- |
| **Redis** (`REDIS_URL`) | Primary |
| **In-memory** | Automatic fallback if Redis is down / missing |

On this machine Redis may not be installed yet — the API still runs using memory. On a laptop with Redis at `redis://127.0.0.1:6379`, it will prefer Redis (and retry reconnect every 30s if Redis starts later).

The fitness distance widget response is cached for 24 hours. Importing a new run,
connecting Garmin, or disconnecting Garmin invalidates that athlete's cached response
and Garmin caches.

```bash
# optional local Redis
redis-server
# or Docker:
# docker run -d --name arc-redis -p 6379:6379 redis:7
```
