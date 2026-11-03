import * as z from 'zod/v4';

import { CARDIO_ACTIVITIES } from './exercises';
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
  z.object({ id: z.string(), kind: z.literal('strength'), exercise: z.string(), sets: z.array(StrengthSet), notes: z.string().optional(), startedAt: z.number() }),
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
    notes: z.string().optional(),
    startedAt: z.number(),
    finished: z.boolean(),
  }),
]);

const SessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  startedAt: z.number(),
  endedAt: z.number().nullable(),
  entries: z.array(Entry),
  notes: z.string().optional(),
});

export function makeBackup(sessions: Session[], now = new Date()): string {
  return JSON.stringify({ app: 'GymHub', version: 1, exportedAt: now.toISOString(), sessions }, null, 2);
}

/**
 * Read a GymHub backup file. The file comes from outside the app, so every
 * session is validated; malformed ones are skipped rather than imported.
 */
export function parseBackup(text: string): { sessions: Session[]; skipped: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a GymHub backup (not valid JSON).');
  }
  const list = (data as { sessions?: unknown })?.sessions;
  if (!Array.isArray(list)) throw new Error('That file isn’t a GymHub backup (no sessions found).');
  const sessions: Session[] = [];
  for (const item of list) {
    const r = SessionSchema.safeParse(item);
    if (r.success) sessions.push(r.data as Session);
  }
  return { sessions, skipped: list.length - sessions.length };
}
