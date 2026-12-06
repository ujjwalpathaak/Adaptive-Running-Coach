import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { isDatabaseConfigured } from './helpers/database.js';
import { initCache } from './helpers/redisCache.js';
import { apiRouter } from './routes/api.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());
app.use('/api', apiRouter);

async function start() {
  await initCache();
  app.listen(PORT, () => {
    console.log(`Adaptive Running Coach API listening on http://localhost:${PORT}`);
    console.log(
      `PostgreSQL: ${isDatabaseConfigured() ? 'DATABASE_URL configured' : 'DATABASE_URL not set'}`,
    );
    if (!process.env.GARMIN_PERSONAL_API_KEY?.trim()) {
      console.log(
        'Garmin: GARMIN_PERSONAL_API_KEY not set — /api/garmin/runs will return setup instructions',
      );
    }
  });
}

void start();
