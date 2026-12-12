export type WeightUnit = 'kg' | 'lb';
export type SpeedUnit = 'km/h' | 'mph';
export type DistanceUnit = 'km' | 'mi' | 'm';

/** Absent means a normal working set. */
export type SetKind = 'warmup' | 'failure';

export interface StrengthSet {
  id: string;
  reps: number;
  /** null means bodyweight */
  weight: number | null;
  unit: WeightUnit;
  rpe?: number;
  kind?: SetKind;
  loggedAt: number;
}

export interface StrengthEntry {
  id: string;
  kind: 'strength';
  exercise: string;
  sets: StrengthSet[];
  notes?: string;
  startedAt: number;
  /** Exercises sharing a letter are done back to back as a superset */
  superset?: string;
}

export type CardioActivity =
  | 'treadmill'
  | 'run'
  | 'walk'
  | 'bike'
  | 'rower'
  | 'elliptical'
  | 'stairs'
  | 'swim'
  | 'other';

/**
 * A stretch of a cardio activity at constant settings. Speeds are stored in
 * km/h; the UI converts to the user's preferred unit.
 */
export interface CardioSegment {
  id: string;
  startMin: number;
  /** null while the segment is still running */
  endMin: number | null;
  speedKmh?: number;
  incline?: number;
  level?: number;
  heartRate?: number;
}

export interface CardioEntry {
  id: string;
  kind: 'cardio';
  activity: CardioActivity;
  segments: CardioSegment[];
  /** Latest elapsed time the user reported, and when they reported it */
  lastAtMin: number;
  lastAtTime: number;
  /** Distance the user reported (overrides the estimate from speed × time) */
  distanceKm?: number;
  calories?: number;
  avgHeartRate?: number;
  /** Seconds in heart-rate zones 1–5, from a live strap */
  zoneSec?: number[];
  /** Seconds of strap data behind avgHeartRate and zoneSec, and their bpm × seconds total */
  hrSec?: number;
  hrBeats?: number;
  /** Zone 1–5 the user is aiming for; GymHub nudges when they drift out */
  targetZone?: number;
  notes?: string;
  startedAt: number;
  finished: boolean;
}

export type Entry = StrengthEntry | CardioEntry;

export interface Session {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  entries: Entry[];
  notes?: string;
  /** Exercises planned by the routine the session was started from */
  plan?: RoutineExercise[];
}

/** One exercise in a routine, with its target sets and rep range. */
export interface RoutineExercise {
  exercise: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  /** Exercises sharing a letter are done back to back as a superset */
  superset?: string;
}

export interface Prefs {
  weightUnit: WeightUnit;
  /** Drives both speed (km/h vs mph) and distance (km vs mi) display */
  distanceUnit: 'km' | 'mi';
  bodyWeightKg: number;
  /** Daily calorie target for the Food tab */
  kcalGoal?: number;
  /** Daily protein target in grams */
  proteinGoal?: number;
  /** Send workouts, food and weigh-ins to Apple Health, and read weigh-ins back */
  appleHealth?: boolean;
  /** For heart-rate zones; 190 if not set */
  maxHr?: number;
}

export interface WorkoutState {
  sessions: Session[];
  activeSessionId: string | null;
}
