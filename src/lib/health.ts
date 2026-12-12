import { cardioCalories, cardioDistanceKm } from './stats';
import type { CardioActivity, Session } from './types';

/** Apple Health workout kinds we use, by HKWorkoutActivityType raw value. */
export const HK_ACTIVITY = {
  traditionalStrengthTraining: 50,
  running: 37,
  walking: 52,
  cycling: 13,
  rowing: 35,
  elliptical: 16,
  stairClimbing: 44,
  swimming: 46,
  mixedCardio: 73,
} as const;

const CARDIO_KIND: Record<CardioActivity, number> = {
  treadmill: HK_ACTIVITY.running,
  run: HK_ACTIVITY.running,
  walk: HK_ACTIVITY.walking,
  bike: HK_ACTIVITY.cycling,
  rower: HK_ACTIVITY.rowing,
  elliptical: HK_ACTIVITY.elliptical,
  stairs: HK_ACTIVITY.stairClimbing,
  swim: HK_ACTIVITY.swimming,
  other: HK_ACTIVITY.mixedCardio,
};

export interface HealthWorkout {
  activityType: number;
  start: Date;
  end: Date;
  /** kcal, only when we can estimate it from cardio */
  energy?: number;
  /** metres */
  distance?: number;
}

/** What to write to Apple Health for a finished session, or null if there's nothing worth saving. */
export function healthWorkout(session: Session, bodyKg: number): HealthWorkout | null {
  if (session.endedAt == null || !session.entries.length || session.endedAt <= session.startedAt) return null;
  const cardio = session.entries.filter((e) => e.kind === 'cardio');
  // Any lifting makes it a strength workout; otherwise name it after the main cardio.
  const activityType =
    cardio.length < session.entries.length ? HK_ACTIVITY.traditionalStrengthTraining : CARDIO_KIND[cardio[0].activity] ?? HK_ACTIVITY.mixedCardio;
  const energy = cardio.reduce((t, e) => t + (cardioCalories(e, bodyKg) ?? 0), 0);
  const km = cardio.reduce((t, e) => t + (cardioDistanceKm(e) ?? 0), 0);
  return {
    activityType,
    start: new Date(session.startedAt),
    end: new Date(session.endedAt),
    ...(energy > 0 ? { energy: Math.round(energy) } : {}),
    ...(km > 0 ? { distance: Math.round(km * 1000) } : {}),
  };
}

/** Items in `next` that weren't in `prev`, or [] when it looks like a bulk import rather than a log. */
export function newlyAdded<T>(prev: T[], next: T[], key: (x: T) => string | number, max: number): T[] {
  if (next === prev) return [];
  const seen = new Set(prev.map(key));
  const added = next.filter((x) => !seen.has(key(x)));
  // shortcut: a big batch means a backup/Hevy import; those aren't sent to Health.
  return added.length > max ? [] : added;
}
