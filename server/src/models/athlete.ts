import { getDatabasePool } from '../helpers/database.js';

export interface Athlete {
  id: string;
  googleSubject: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAthleteInput {
  googleSubject: string;
  name: string;
}

export interface UpdateAthleteInput {
  googleSubject: string;
  name: string;
}

interface AthleteRow extends Omit<Athlete, 'createdAt' | 'updatedAt'> {
  createdAt: Date;
  updatedAt: Date;
}

const ATHLETE_COLUMNS = `
  id,
  google_subject AS "googleSubject",
  name,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

function mapAthlete(row: AthleteRow): Athlete {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createAthlete(input: CreateAthleteInput): Promise<Athlete> {
  const result = await getDatabasePool().query<AthleteRow>(
    `INSERT INTO athletes (google_subject, name)
     VALUES ($1, $2)
     RETURNING ${ATHLETE_COLUMNS}`,
    [input.googleSubject, input.name],
  );
  return mapAthlete(result.rows[0]);
}

export async function upsertAthleteByGoogleSubject(
  input: CreateAthleteInput,
): Promise<Athlete> {
  const result = await getDatabasePool().query<AthleteRow>(
    `INSERT INTO athletes (google_subject, name)
     VALUES ($1, $2)
     ON CONFLICT (google_subject)
     DO UPDATE SET name = EXCLUDED.name, updated_at = NOW()
     RETURNING ${ATHLETE_COLUMNS}`,
    [input.googleSubject, input.name],
  );
  return mapAthlete(result.rows[0]);
}

export async function getAthleteById(id: string): Promise<Athlete | null> {
  const result = await getDatabasePool().query<AthleteRow>(
    `SELECT ${ATHLETE_COLUMNS} FROM athletes WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? mapAthlete(result.rows[0]) : null;
}

export async function getAthleteByGoogleSubject(
  googleSubject: string,
): Promise<Athlete | null> {
  const result = await getDatabasePool().query<AthleteRow>(
    `SELECT ${ATHLETE_COLUMNS} FROM athletes WHERE google_subject = $1`,
    [googleSubject],
  );
  return result.rows[0] ? mapAthlete(result.rows[0]) : null;
}

export async function updateAthlete(
  id: string,
  input: UpdateAthleteInput,
): Promise<Athlete | null> {
  const result = await getDatabasePool().query<AthleteRow>(
    `UPDATE athletes
     SET google_subject = $2, name = $3, updated_at = NOW()
     WHERE id = $1
     RETURNING ${ATHLETE_COLUMNS}`,
    [id, input.googleSubject, input.name],
  );
  return result.rows[0] ? mapAthlete(result.rows[0]) : null;
}

export async function deleteAthlete(id: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    'DELETE FROM athletes WHERE id = $1',
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}
