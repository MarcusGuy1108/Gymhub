/**
 * Routines (saved workouts with target sets × reps), progressive overload,
 * supersets, and the barbell helpers: plate maths and warm-up ramps.
 */
import { sameExercise } from './exercises';
import { formatNumber } from './format';
import { isWorkSet, exerciseHistory } from './stats';
import type { RoutineExercise, Session, StrengthEntry, WeightUnit } from './types';
import { convertWeight, round, weightStep } from './units';

export type { RoutineExercise };

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  usedAt?: number;
}

export interface Target {
  weight: number | null;
  reps: number;
  unit: WeightUnit;
  /** Why, e.g. "hit 8 on every set last time" */
  why: string;
}

/**
 * Double progression: once every work set reached the top of the rep range,
 * add the smallest weight jump and go back to the bottom; otherwise keep the
 * weight and add a rep.
 */
export function overloadTarget(sessions: Session[], ex: RoutineExercise, unit: WeightUnit, excludeSessionId?: string): Target | undefined {
  const prev = exerciseHistory(sessions, ex.exercise, excludeSessionId)[0];
  const work = prev?.entry.sets.filter(isWorkSet) ?? [];
  if (!work.length) return undefined;
  const top = work.reduce((a, b) => (convertWeight(b.weight ?? 0, b.unit, unit) > convertWeight(a.weight ?? 0, a.unit, unit) ? b : a));
  const weight = top.weight == null ? null : round(convertWeight(top.weight, top.unit, unit), 2);
  const atWeight = work.filter((s) => (s.weight == null ? weight == null : round(convertWeight(s.weight, s.unit, unit), 2) === weight));
  const minReps = Math.min(...atWeight.map((s) => s.reps));
  if (atWeight.length >= ex.sets && minReps >= ex.repsMax) {
    if (weight == null) return { weight, reps: ex.repsMax + 1, unit, why: `hit ${ex.repsMax} on every set last time` };
    return { weight: round(weight + weightStep(unit), 2), reps: ex.repsMin, unit, why: `hit ${ex.repsMax} on every set at ${formatNumber(weight)} last time` };
  }
  return { weight, reps: Math.min(ex.repsMax, Math.max(ex.repsMin, minReps + 1)), unit, why: `beat ${minReps} reps at ${weight == null ? 'bodyweight' : formatNumber(weight)}` };
}

/** Typical rep range for what was done: 3–5, 6–8, 8–12 or 12–15. */
function rangeFor(reps: number): [number, number] {
  return reps <= 5 ? [3, 5] : reps <= 8 ? [6, 8] : reps <= 12 ? [8, 12] : [12, 15];
}

/** A routine from a finished workout: its lifts, work-set counts and rep ranges. */
export function routineFromSession(session: Session): Omit<Routine, 'id'> {
  const exercises = session.entries
    .filter((e): e is StrengthEntry => e.kind === 'strength')
    .map((e) => {
      const work = e.sets.filter(isWorkSet);
      const [repsMin, repsMax] = rangeFor(Math.min(...(work.length ? work : e.sets).map((s) => s.reps)));
      return { exercise: e.exercise, sets: Math.max(1, work.length), repsMin, repsMax, ...(e.superset ? { superset: e.superset } : {}) };
    });
  return { name: session.title, exercises };
}

/** "3 × 6–8" */
export function describeTarget(ex: RoutineExercise): string {
  return `${ex.sets} × ${ex.repsMin === ex.repsMax ? ex.repsMin : `${ex.repsMin}–${ex.repsMax}`}`;
}

// ---------- supersets ----------

/** Superset letter for an exercise in this session: from the entry, else from the plan. */
function groupOf(session: Session, exercise: string): string | undefined {
  const entry = session.entries.find((e): e is StrengthEntry => e.kind === 'strength' && sameExercise(e.exercise, exercise));
  return entry?.superset ?? session.plan?.find((p) => sameExercise(p.exercise, exercise))?.superset;
}

/** The next exercise in this one's superset, or undefined when it's time to rest. */
export function supersetNext(session: Session, exercise: string): string | undefined {
  const group = groupOf(session, exercise);
  if (!group) return undefined;
  const names: string[] = [];
  for (const p of session.plan ?? []) if (p.superset === group) names.push(p.exercise);
  for (const e of session.entries) {
    if (e.kind === 'strength' && e.superset === group && !names.some((n) => sameExercise(n, e.exercise))) names.push(e.exercise);
  }
  const i = names.findIndex((n) => sameExercise(n, exercise));
  return i >= 0 && i < names.length - 1 ? names[i + 1] : undefined;
}

/** Next unused superset letter in a session. */
export function nextGroupLetter(used: (string | undefined)[]): string {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.includes(c)) return c;
  return 'Z';
}

// ---------- barbell helpers ----------

const BARBELL = ['Bench Press', 'Incline Bench Press', 'Overhead Press', 'Squat', 'Front Squat', 'Deadlift', 'Romanian Deadlift', 'Barbell Row', 'Hip Thrust'];

export function usesBarbell(exercise: string): boolean {
  return /barbell|\bbb\b/i.test(exercise) || BARBELL.some((b) => sameExercise(b, exercise));
}

export const BAR: Record<WeightUnit, number> = { kg: 20, lb: 45 };
const PLATES: Record<WeightUnit, number[]> = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };

/** Plates for one side of the bar, heaviest first; null if the weight is under the bar or can't be made. */
export function platesPerSide(total: number, unit: WeightUnit, bar = BAR[unit]): number[] | null {
  let side = round((total - bar) / 2, 3);
  if (side < 0) return null;
  const out: number[] = [];
  for (const p of PLATES[unit]) {
    while (side >= p - 1e-9) {
      out.push(p);
      side = round(side - p, 3);
    }
  }
  return side > 1e-6 ? null : out;
}

/** "20 + 10 per side", "just the bar" */
export function describePlates(total: number, unit: WeightUnit): string {
  const p = platesPerSide(total, unit);
  if (!p) return total < BAR[unit] ? 'under the bar' : "can't make exactly";
  return p.length ? `${p.map((x) => formatNumber(x, 2)).join(' + ')} per side` : 'just the bar';
}

/** A warm-up ramp to a working weight: empty bar, then about 40%, 60% and 80%. */
export function warmupSets(work: number, unit: WeightUnit, barbell = true): { weight: number; reps: number }[] {
  const step = unit === 'kg' ? 2.5 : 5;
  const floor = barbell ? BAR[unit] : 0;
  const sets: { weight: number; reps: number }[] = barbell && work > BAR[unit] ? [{ weight: BAR[unit], reps: 10 }] : [];
  for (const [pct, reps] of [[0.4, 5], [0.6, 3], [0.8, 2]] as const) {
    const w = Math.round((work * pct) / (barbell ? step * 2 : step)) * (barbell ? step * 2 : step);
    if (w > floor && w < work && !sets.some((s) => s.weight === w)) sets.push({ weight: w, reps });
  }
  return sets;
}

/** "3 × 6–8 · go for 82.5 kg × 6 (hit 8 on every set at 80 last time)" */
export function planLine(sessions: Session[], ex: RoutineExercise, unit: WeightUnit, sessionId?: string): { text: string; target?: Target } {
  const target = overloadTarget(sessions, ex, unit, sessionId);
  const go = target ? ` · go for ${target.weight == null ? 'BW' : `${formatNumber(target.weight)} ${unit}`} × ${target.reps} (${target.why})` : '';
  return { text: `${describeTarget(ex)}${ex.superset ? ` · superset ${ex.superset}` : ''}${go}`, target };
}
