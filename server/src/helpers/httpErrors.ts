import type { Response } from 'express';

export function httpError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

export function sendError(res: Response, err: unknown): void {
  const status =
    typeof err === 'object' && err && 'status' in err && typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
  const message = err instanceof Error ? err.message : 'Unexpected error';
  res.status(status).json({ error: message });
}

export function sendGarminNotConfigured(res: Response): void {
  res.status(503).json({
    configured: false,
    error:
      'GARMIN_PERSONAL_API_KEY is not set. Create a Personal API key in Garmin Connect and add it to server/.env',
    setupUrl: 'https://developer.garmin.com/gc-developer-program/overview/',
  });
}
