import * as z from 'zod/v4';

import { CARDIO_ACTIVITIES } from './exercises';
import { LEVEL_NUTRIENTS, MEALS, type FoodItem, type FoodLogEntry } from './food';
import type { WeighIn } from './progress';
import type { Routine } from './routines';
import type { CardioActivity, Session } from './types';

const StrengthSet = z.object({
  id: z.string(),
  reps: z.number(),
  weight: z.number().nullable(),
  unit: z.enum(['kg', 'lb']),
  rpe: z.number().optional(),
  kind: z.enum(['warmup', 'failure']).optional(),
  loggedAt: z.number(),
});

const Segment = z.object({
  id: z.string(),
  startMin: z.number(),
  endMin: z.number().nullable(),
  speedKmh: z.number().optional(),
  incline: z.number().optional(),
  level: z.number().optional(),
  heartRate: z.number().optional(),
});

const Entry = z.discriminatedUnion('kind', [
  z.object({
    id: z.string(),
    kind: z.literal('strength'),
    exercise: z.string(),
    sets: z.array(StrengthSet),
    notes: z.string().optional(),
    startedAt: z.number(),
    superset: z.string().optional(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('cardio'),
    activity: z.enum(CARDIO_ACTIVITIES as [CardioActivity, ...CardioActivity[]]),
    segments: z.array(Segment),
    lastAtMin: z.number(),
    lastAtTime: z.number(),
    distanceKm: z.number().optional(),
    calories: z.number().optional(),
    avgHeartRate: z.number().optional(),
    zoneSec: z.array(z.number()).optional(),
    hrSec: z.number().optional(),
    hrBeats: z.number().optional(),
    targetZone: z.number().optional(),
    notes: z.string().optional(),
    startedAt: z.number(),
    finished: z.boolean(),
  }),
]);

const RoutineExercise = z.object({ exercise: z.string(), sets: z.number(), repsMin: z.number(), repsMax: z.number(), superset: z.string().optional() });

const SessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  startedAt: z.number(),
  endedAt: z.number().nullable(),
  entries: z.array(Entry),
  notes: z.string().optional(),
  plan: z.array(RoutineExercise).optional(),
});

const RoutineSchema = z.object({ id: z.string(), name: z.string(), exercises: z.array(RoutineExercise), usedAt: z.number().optional() });
const WeighInSchema = z.object({ at: z.number(), kg: z.number().positive() });

const Nutrients = z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() });
const Portion = z.object({
  name: z.string(),
  serving: z.string(),
  servingSize: z.number().optional(),
  unit: z.enum(['g', 'ml']).optional(),
  servings: z.number(),
  per: Nutrients,
});
const FoodSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string().optional(),
  barcode: z.string().optional(),
  serving: z.string(),
  servingSize: z.number().optional(),
  unit: z.enum(['g', 'ml']).optional(),
  per: Nutrients,
  parts: z.array(Portion).optional(),
  rating: z
    .object({
      nutriscore: z.enum(['a', 'b', 'c', 'd', 'e']).optional(),
      nova: z.number().optional(),
      additives: z.array(z.string()).optional(),
      levels: z.partialRecord(z.enum(LEVEL_NUTRIENTS), z.enum(['low', 'moderate', 'high'])).optional(),
    })
    .optional(),
  usedAt: z.number().optional(),
});
const FoodLogSchema = Portion.extend({ id: z.string(), at: z.number(), meal: z.enum(MEALS), itemId: z.string().optional() });

export interface BackupData {
  sessions: Session[];
  foods: FoodItem[];
  foodLog: FoodLogEntry[];
  routines: Routine[];
  weights: WeighIn[];
}

export function makeBackup({ sessions, foods, foodLog, routines, weights }: BackupData, now = new Date()): string {
  return JSON.stringify({ app: 'GymHub', version: 3, exportedAt: now.toISOString(), sessions, foods, foodLog, routines, weights }, null, 2);
}

/** Keep the items that match the schema; count the rest. */
function valid<T>(list: unknown, schema: z.ZodType, out: T[]): number {
  if (!Array.isArray(list)) return 0;
  for (const item of list) {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data as T);
  }
  return list.length - out.length;
}

/**
 * Read a GymHub backup file. The file comes from outside the app, so every
 * session and food is validated; malformed ones are skipped rather than imported.
 */
export function parseBackup(text: string): BackupData & { skipped: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a GymHub backup (not valid JSON).');
  }
  const list = (data as { sessions?: unknown })?.sessions;
  if (!Array.isArray(list)) throw new Error('That file isn’t a GymHub backup (no sessions found).');
  const backup: BackupData = { sessions: [], foods: [], foodLog: [], routines: [], weights: [] };
  const d = data as { foods?: unknown; foodLog?: unknown; routines?: unknown; weights?: unknown };
  // Older backups have no food, routines or weights; that's fine.
  const skipped =
    valid(list, SessionSchema, backup.sessions) +
    valid(d.foods, FoodSchema, backup.foods) +
    valid(d.foodLog, FoodLogSchema, backup.foodLog) +
    valid(d.routines, RoutineSchema, backup.routines) +
    valid(d.weights, WeighInSchema, backup.weights);
  return { ...backup, skipped };
}
