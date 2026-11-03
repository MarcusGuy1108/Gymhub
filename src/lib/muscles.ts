import { canonicalExercise } from './exercises';
import { isWorkSet } from './stats';
import type { Session } from './types';

export type Muscle = 'chest' | 'shoulders' | 'back' | 'biceps' | 'triceps' | 'core' | 'quads' | 'hamstrings' | 'glutes' | 'calves';

export const MUSCLES: Muscle[] = ['chest', 'shoulders', 'back', 'biceps', 'triceps', 'core', 'quads', 'hamstrings', 'glutes', 'calves'];

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  back: 'Back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  core: 'Core',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
};

type Targets = [primary: Muscle[], secondary?: Muscle[]];

const KNOWN: Record<string, Targets> = {
  'Bench Press': [['chest'], ['triceps', 'shoulders']],
  'Incline Bench Press': [['chest', 'shoulders'], ['triceps']],
  'Dumbbell Bench Press': [['chest'], ['triceps', 'shoulders']],
  'Incline Dumbbell Press': [['chest', 'shoulders'], ['triceps']],
  'Chest Fly': [['chest']],
  'Push Up': [['chest'], ['triceps', 'shoulders', 'core']],
  Dips: [['triceps', 'chest'], ['shoulders']],
  'Overhead Press': [['shoulders'], ['triceps']],
  'Dumbbell Shoulder Press': [['shoulders'], ['triceps']],
  'Lateral Raise': [['shoulders']],
  'Face Pull': [['shoulders', 'back']],
  Squat: [['quads', 'glutes'], ['hamstrings', 'core']],
  'Front Squat': [['quads'], ['glutes', 'core']],
  'Goblet Squat': [['quads', 'glutes']],
  'Bulgarian Split Squat': [['quads', 'glutes'], ['hamstrings']],
  'Leg Press': [['quads', 'glutes']],
  'Leg Extension': [['quads']],
  'Leg Curl': [['hamstrings']],
  Lunge: [['quads', 'glutes'], ['hamstrings']],
  'Hip Thrust': [['glutes'], ['hamstrings']],
  'Calf Raise': [['calves']],
  Deadlift: [['back', 'hamstrings', 'glutes'], ['quads', 'core']],
  'Romanian Deadlift': [['hamstrings', 'glutes'], ['back']],
  'Barbell Row': [['back'], ['biceps']],
  'Dumbbell Row': [['back'], ['biceps']],
  'Seated Cable Row': [['back'], ['biceps']],
  'Lat Pulldown': [['back'], ['biceps']],
  'Pull Up': [['back'], ['biceps']],
  Shrug: [['back']],
  'Bicep Curl': [['biceps']],
  'Hammer Curl': [['biceps']],
  'Tricep Pushdown': [['triceps']],
  'Skull Crusher': [['triceps']],
  'Tricep Extension': [['triceps']],
  Plank: [['core']],
  Crunch: [['core']],
  'Cable Crunch': [['core']],
  'Hanging Leg Raise': [['core']],
};

// Best guesses for lifts outside the catalogue, checked in order.
const GUESSES: [RegExp, Muscle[]][] = [
  [/\b(leg curls?|hamstrings?|rdls?|romanian|good mornings?|nordics?)\b/, ['hamstrings']],
  [/\b(calf|calves)\b/, ['calves']],
  [/\b(glutes?|hip thrusts?|bridges?|kickbacks?|abduct\w*)\b/, ['glutes']],
  [/\b(squats?|leg press|lunges?|leg extensions?|step ups?|hack)\b/, ['quads']],
  [/\b(triceps?|pushdowns?|skull\w*|dips?|close grip)\b/, ['triceps']],
  [/\b(curls?|biceps?)\b/, ['biceps']],
  [/\b(rows?|rowing|pull\w*|lats?|chin ?ups?|shrugs?|back)\b/, ['back']],
  [/\b(abs?|crunch\w*|planks?|core|obliques?|leg raises?|twists?)\b/, ['core']],
  [/\b(shoulders?|lateral|overhead|ohp|delts?|raises?|arnold)\b/, ['shoulders']],
  [/\b(bench|chest|fly|flyes?|pecs?|press ups?|push ?ups?)\b/, ['chest']],
];

export function musclesFor(exercise: string): { primary: Muscle[]; secondary: Muscle[] } {
  const known = KNOWN[canonicalExercise(exercise)];
  if (known) return { primary: known[0], secondary: known[1] ?? [] };
  const lower = exercise.toLowerCase();
  const guess = GUESSES.find(([re]) => re.test(lower));
  return { primary: guess ? guess[1] : [], secondary: [] };
}

export type BodyArea = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Legs' | 'Core' | 'Other';

/** The one label an exercise card shows. */
export function areaFor(exercise: string): BodyArea {
  const m = musclesFor(exercise).primary[0];
  if (!m) return 'Other';
  if (m === 'biceps' || m === 'triceps') return 'Arms';
  if (m === 'quads' || m === 'hamstrings' || m === 'glutes' || m === 'calves') return 'Legs';
  return MUSCLE_LABELS[m] as BodyArea;
}

export type MuscleSets = Record<Muscle, number>;

/** Hard sets per muscle (primary counts 1, secondary ½; warm-ups don't count). */
export function setsPerMuscle(sessions: Session[], from = 0, to = Infinity): MuscleSets {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as MuscleSets;
  for (const s of sessions) {
    if (s.startedAt < from || s.startedAt >= to) continue;
    for (const e of s.entries) {
      if (e.kind !== 'strength') continue;
      const n = e.sets.filter(isWorkSet).length;
      const { primary, secondary } = musclesFor(e.exercise);
      for (const m of primary) out[m] += n;
      for (const m of secondary) out[m] += n / 2;
    }
  }
  return out;
}

const DAY = 24 * 60 * 60 * 1000;
/** Common hypertrophy guidance: roughly 10–20 hard sets per muscle per week. */
export const WEEKLY_TARGET = { low: 10, high: 20 };
/** Past about 10 hard sets for one muscle in a session, extra sets add little. */
export const SESSION_LIMIT = 10;
const MAJOR: Muscle[] = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'];

export interface MuscleAlert {
  muscle: Muscle;
  kind: 'over' | 'under';
  sets: number;
  text: string;
}

/** Weekly over/under-training flags. Under-training is only flagged once you train regularly. */
export function weeklyAlerts(sessions: Session[], now = Date.now()): MuscleAlert[] {
  const week = setsPerMuscle(sessions, now - 7 * DAY, now + 1);
  const recent = sessions.filter((s) => s.startedAt >= now - 14 * DAY).length;
  const alerts: MuscleAlert[] = [];
  for (const m of MUSCLES) {
    const sets = Math.round(week[m]);
    if (sets > WEEKLY_TARGET.high) {
      alerts.push({ muscle: m, kind: 'over', sets, text: `${MUSCLE_LABELS[m]}: ${sets} hard sets this week. Above ~${WEEKLY_TARGET.high} recovery suffers; ease off for a few days.` });
    } else if (recent >= 3 && MAJOR.includes(m) && sets < 4) {
      alerts.push({ muscle: m, kind: 'under', sets, text: `${MUSCLE_LABELS[m]}: only ${sets} hard set${sets === 1 ? '' : 's'} in the last 7 days (aim for ${WEEKLY_TARGET.low}+).` });
    }
  }
  return alerts;
}

/** Muscles hit with more direct hard sets in one session than is useful. */
export function sessionAlerts(session: Session): MuscleAlert[] {
  const direct = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as MuscleSets;
  for (const e of session.entries) {
    if (e.kind !== 'strength') continue;
    for (const m of musclesFor(e.exercise).primary) direct[m] += e.sets.filter(isWorkSet).length;
  }
  return MUSCLES.filter((m) => direct[m] > SESSION_LIMIT).map((m) => ({
    muscle: m,
    kind: 'over',
    sets: direct[m],
    text: `${MUSCLE_LABELS[m]}: ${direct[m]} hard sets today. Beyond ~${SESSION_LIMIT} in one session the extra sets add little, so consider moving on.`,
  }));
}
