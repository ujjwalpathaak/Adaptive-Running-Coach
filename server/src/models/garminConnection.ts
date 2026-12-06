import { getDatabasePool } from '../helpers/database.js';

export interface GarminConnection {
  encryptedApiKey: string;
  connectedAt: string;
}

export interface GarminConnectionMetadata {
  connectedAt: string;
}

interface GarminConnectionRow {
  encryptedApiKey: string;
  connectedAt: Date;
}

interface GarminConnectionMetadataRow {
  connectedAt: Date;
}

export async function saveGarminConnection(
  athleteId: string,
  encryptedApiKey: string,
): Promise<GarminConnectionMetadata> {
  const result = await getDatabasePool().query<GarminConnectionMetadataRow>(
    `INSERT INTO garmin_connections (athlete_id, encrypted_api_key)
     VALUES ($1, $2)
     ON CONFLICT (athlete_id)
     DO UPDATE SET encrypted_api_key = EXCLUDED.encrypted_api_key,
                   connected_at = NOW(),
                   updated_at = NOW()
     RETURNING connected_at AS "connectedAt"`,
    [athleteId, encryptedApiKey],
  );
  const row = result.rows[0];
  return {
    connectedAt: row.connectedAt.toISOString(),
  };
}

export async function getGarminConnectionMetadata(
  athleteId: string,
): Promise<GarminConnectionMetadata | null> {
  const result = await getDatabasePool().query<GarminConnectionMetadataRow>(
    `SELECT connected_at AS "connectedAt"
     FROM garmin_connections
     WHERE athlete_id = $1`,
    [athleteId],
  );
  const row = result.rows[0];
  return row
    ? {
        connectedAt: row.connectedAt.toISOString(),
      }
    : null;
}

export async function getGarminConnection(
  athleteId: string,
): Promise<GarminConnection | null> {
  const result = await getDatabasePool().query<GarminConnectionRow>(
    `SELECT encrypted_api_key AS "encryptedApiKey",
            connected_at AS "connectedAt"
     FROM garmin_connections
     WHERE athlete_id = $1`,
    [athleteId],
  );
  const row = result.rows[0];
  return row
    ? {
        encryptedApiKey: row.encryptedApiKey,
        connectedAt: row.connectedAt.toISOString(),
      }
    : null;
}

export async function deleteGarminConnection(athleteId: string): Promise<boolean> {
  const result = await getDatabasePool().query(
    'DELETE FROM garmin_connections WHERE athlete_id = $1',
    [athleteId],
  );
  return (result.rowCount ?? 0) > 0;
}
