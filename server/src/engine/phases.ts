import type { TrainingPhase } from './types.js';

export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const ordinal = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    return Date.UTC(year, month - 1, day) / (1000 * 60 * 60 * 24);
  };
  return ordinal(toIsoDate) - ordinal(fromIsoDate);
}

export function daysToRace(targetDate: string, today = new Date()): number {
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return daysBetween(`${y}-${m}-${d}`, targetDate);
}

/**
 * Phase from days remaining (v1 race model).
 * >56 base, 29–56 build, 15–28 peak, ≤14 taper
 */
export function resolvePhase(daysRemaining: number): TrainingPhase {
  if (daysRemaining <= 14) return 'taper';
  if (daysRemaining <= 28) return 'peak';
  if (daysRemaining <= 56) return 'build';
  return 'base';
}
