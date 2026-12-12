/**
 * Heart-rate zones as % of max heart rate (Z1 50–60 … Z5 90–100), time spent
 * in each, and the "you've drifted out of your zone" check.
 */
import type { CardioEntry } from './types';

export const ZONE_LABELS = ['Z1 Easy', 'Z2 Endurance', 'Z3 Tempo', 'Z4 Threshold', 'Z5 Max'] as const;
const LOWER = [0.5, 0.6, 0.7, 0.8, 0.9];

export const DEFAULT_MAX_HR = 190;

/** Zone number 1–5, or 0 below zone 1. */
export function zoneOf(bpm: number, maxHr: number): number {
  const pct = bpm / maxHr;
  let z = 0;
  for (let i = 0; i < LOWER.length; i++) if (pct >= LOWER[i]) z = i + 1;
  return z;
}

/** bpm range for a zone, e.g. zone 2 at max 190 → [114, 133]. */
export function zoneRange(zone: number, maxHr: number): [number, number] {
  const lo = Math.round(LOWER[zone - 1] * maxHr);
  const hi = zone >= 5 ? maxHr : Math.round(LOWER[zone] * maxHr) - 1;
  return [lo, hi];
}

/** Add a stretch of heart-rate time to an entry's zone totals and average. */
export function addHeartRate(entry: CardioEntry, bpm: number, seconds: number, maxHr: number): CardioEntry {
  const zoneSec = [...(entry.zoneSec ?? [0, 0, 0, 0, 0])];
  const z = zoneOf(bpm, maxHr);
  if (z > 0) zoneSec[z - 1] += seconds;
  const hrSec = (entry.hrSec ?? 0) + seconds;
  const hrBeats = (entry.hrBeats ?? 0) + bpm * seconds;
  return { ...entry, zoneSec, hrSec, hrBeats, avgHeartRate: Math.round(hrBeats / hrSec) };
}

/** "Z2 18:30 · Z3 4:10" for zones with at least a minute. */
export function describeZones(zoneSec: number[] | undefined): string {
  if (!zoneSec) return '';
  return zoneSec
    .map((s) => Math.round(s))
    .map((t, i) => (t >= 60 ? `Z${i + 1} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''))
    .filter(Boolean)
    .join(' · ');
}

/**
 * Tracks how long heart rate has been out of the target zone and says when to
 * nudge: after `holdSec` out of zone, then at most every `repeatSec`.
 */
export class DriftWatch {
  private outSince: number | null = null;
  private lastNudge = -Infinity;
  constructor(
    private holdSec = 60,
    private repeatSec = 180,
  ) {}

  /** Returns 'high' or 'low' when it's time to nudge, otherwise null. */
  update(bpm: number, target: number, maxHr: number, now: number): 'high' | 'low' | null {
    const z = zoneOf(bpm, maxHr);
    if (z === target) {
      this.outSince = null;
      return null;
    }
    this.outSince ??= now;
    if (now - this.outSince < this.holdSec * 1000 || now - this.lastNudge < this.repeatSec * 1000) return null;
    this.lastNudge = now;
    return z > target ? 'high' : 'low';
  }
}

export function driftMessage(dir: 'high' | 'low', bpm: number, target: number, maxHr: number, treadmill: boolean): string {
  const [lo, hi] = zoneRange(target, maxHr);
  if (dir === 'high') {
    return `Heart rate ${bpm}, above zone ${target} (${lo}–${hi}). ${treadmill ? 'Drop the incline or slow down a touch.' : 'Ease off a little.'}`;
  }
  return `Heart rate ${bpm}, below zone ${target} (${lo}–${hi}). ${treadmill ? 'Add 1–2% incline or a bit of speed.' : 'Pick it up a little.'}`;
}
