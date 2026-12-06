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
development database `adaptive_running_coach` has an empty schema with no seed data.
The example URI uses the local Unix socket and current OS user. Replace it with your
PostgreSQL connection URI when using a different database:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

The database pool connects lazily when a service uses it, so the API can start before
`DATABASE_URL` is configured. `checkDatabaseConnection()` is available for an explicit
connection check.

The initial table structure is in `sql/schema.sql`. Apply it to a new or empty local
database with:

```bash
psql -d adaptive_running_coach -v ON_ERROR_STOP=1 -f sql/schema.sql
```

The models expose database CRUD helpers. API routes other than `/api/health` require a
Google ID token. Configure the same Google OAuth 2.0 Web client ID in both the client and
server environment files. The first authenticated `/api/athlete` request creates or
updates the athlete profile using the verified Google subject and profile name.

The client uses Google Identity Services and sends its ID token as a bearer token. Create
a Web application OAuth client in Google Cloud Console, add the development and deployed
client origins as authorized JavaScript origins, then set:

```env
# server/.env
GOOGLE_CLIENT_ID=your-web-client-id

# client/.env.local
VITE_GOOGLE_CLIENT_ID=your-web-client-id
```

The current plan service keeps plans in memory, isolated by verified Google subject. Plan
data is not yet durable across server restarts; PostgreSQL plan persistence and retained
week history are the next step.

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
- `GET /api/garmin/runs` — supports `?refresh=1` to bypass cache
- `GET /api/garmin/runs/:id` — supports `?refresh=1`
- `POST /api/garmin/cache/clear` — only clears the signed-in athlete's cache

## Cache (Redis primary, memory fallback)

Garmin list/detail responses are cached to avoid hammering the Personal API.

| Store | Role |
| --- | --- |
| **Redis** (`REDIS_URL`) | Primary |
| **In-memory** | Automatic fallback if Redis is down / missing |

On this machine Redis may not be installed yet — the API still runs using memory. On a laptop with Redis at `redis://127.0.0.1:6379`, it will prefer Redis (and retry reconnect every 30s if Redis starts later).

```bash
# optional local Redis
redis-server
# or Docker:
# docker run -d --name arc-redis -p 6379:6379 redis:7
```
