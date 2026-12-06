import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { isDatabaseConfigured } from './helpers/database.js';
import { initCache } from './helpers/redisCache.js';
import { apiRouter } from './routes/api.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const allowedClientOrigins = new Set(
  (process.env.CLIENT_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedClientOrigins.has(origin) ? origin ?? false : false);
    },
    credentials: true,
  }),
);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    (!origin || !allowedClientOrigins.has(origin))
  ) {
    res.status(403).json({ error: 'Request origin is not allowed.' });
    return;
  }
  next();
});
app.use(express.json());
app.use('/api', apiRouter);

async function start() {
  await initCache();
  app.listen(PORT, () => {
    console.log(`Adaptive Running Coach API listening on http://localhost:${PORT}`);
    console.log(
      `PostgreSQL: ${isDatabaseConfigured() ? 'DATABASE_URL configured' : 'DATABASE_URL not set'}`,
    );
    console.log('Garmin: each signed-in athlete manages their own Personal API key');
  });
}

void start();
