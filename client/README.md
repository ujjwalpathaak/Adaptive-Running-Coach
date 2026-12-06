# Adaptive Running Coach — UI

React (Vite + TypeScript) dashboard for Adaptive Running Coach.

## Setup

```bash
npm install
npm run dev
```

Runs on http://localhost:5173 and proxies `/api` to the backend at http://localhost:4000.

## Google sign-in

Copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID` to the same Google
OAuth 2.0 Web client ID configured in `server/.env`. Add `http://localhost:5173` and your
deployed client origin as authorized JavaScript origins in Google Cloud Console.

Google Identity Services exchanges the ID token for a server-side session. The API
returns an HttpOnly cookie backed by a revocable PostgreSQL session, so signing in again
is not required after a page reload. The ID token is not persisted in browser storage.

After signing in, connect your own Garmin Personal API key from the Garmin runs page. The
key is sent only to this backend and is never displayed again after it has been saved.

## Pair with backend

Use [Adaptive-Running-Coach-BE](https://github.com/ujjwalpathaak/Adaptive-Running-Coach-BE).
