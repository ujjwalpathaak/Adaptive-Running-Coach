import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL?.trim();

export const databasePool = connectionString
  ? new Pool({ connectionString })
  : null;

databasePool?.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export function isDatabaseConfigured(): boolean {
  return databasePool !== null;
}

export function getDatabasePool(): Pool {
  if (!databasePool) {
    throw Object.assign(new Error('DATABASE_URL is not configured.'), { status: 503 });
  }
  return databasePool;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getDatabasePool().query('SELECT 1');
}
