export function badRequest(message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status: 400 });
}

export function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw badRequest(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

export function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${label} is required.`);
  }
  return value;
}

export function optionalString(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return requireString(value, label);
}

export function requireFiniteNumber(value: unknown, label: string): number {
  if (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    throw badRequest(`${label} is required.`);
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw badRequest(`${label} must be a finite number.`);
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw badRequest(`${label} must be a finite number.`);
  }
  return parsed;
}

export function optionalFiniteNumber(
  value: unknown,
  label: string,
): number | null | undefined {
  if (value === undefined || value === null) return value;
  return requireFiniteNumber(value, label);
}

export function requireIsoDate(value: unknown, label: string): string {
  const date = requireString(value, label);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw badRequest(`${label} must be a valid date in YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw badRequest(`${label} must be a valid date in YYYY-MM-DD format.`);
  }
  return date;
}

export function optionalIsoDate(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined;
  return requireIsoDate(value, label);
}

export function optionalDateTime(value: unknown, label: string): string | undefined {
  const dateTime = optionalString(value, label);
  if (dateTime === undefined) return undefined;
  if (Number.isNaN(Date.parse(dateTime))) {
    throw badRequest(`${label} must be a valid date and time.`);
  }
  return dateTime;
}

export function parseRefreshFlag(value: unknown): boolean {
  if (value === undefined) return false;
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  throw badRequest('refresh must be true, false, 1, or 0.');
}
