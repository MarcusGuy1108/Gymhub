/**
 * Import Hevy's "Export workouts" CSV (one row per set). Columns are found by
 * name, so the order doesn't matter and kg/lb or km/mile exports both work.
 */
import { canonicalExercise, findCardioActivity } from './exercises';
import { uid } from './id';
import type { CardioEntry, Session, SetKind, StrengthEntry, StrengthSet, WeightUnit } from './types';
import { KM_PER_MILE } from './units';

/** RFC 4180 CSV: quoted fields, "" escapes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Hevy writes local times like "28 Mar 2024, 17:45"; ISO strings also work. */
export function parseHevyDate(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2}) ([A-Za-z]{3})\w* (\d{4}),? (\d{1,2}):(\d{2})/);
  if (m) {
    const month = MONTHS.indexOf(m[2].toLowerCase());
    if (month < 0) return null;
    return new Date(+m[3], month, +m[1], +m[4], +m[5]).getTime();
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

const norm = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export function parseHevyCsv(text: string): Session[] {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''));
  if (!header) return [];
  const cols = header.map(norm);
  const col = (...names: string[]) => cols.findIndex((c) => names.includes(c));
  const at = {
    title: col('title', 'workout_name'),
    start: col('start_time', 'date'),
    end: col('end_time'),
    exercise: col('exercise_title', 'exercise_name', 'exercise'),
    setType: col('set_type'),
    kg: col('weight_kg'),
    lb: col('weight_lbs', 'weight_lb'),
    reps: col('reps'),
    km: col('distance_km'),
    mi: col('distance_miles', 'distance_mi'),
    m: col('distance_m', 'distance_meters'),
    seconds: col('duration_seconds', 'duration_s'),
    rpe: col('rpe'),
    notes: col('exercise_notes', 'notes'),
  };
  if (at.start < 0 || at.exercise < 0) throw new Error('This doesn’t look like a Hevy workouts export (no start time or exercise column).');

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const num = (r: string[], i: number) => {
    const v = parseFloat(get(r, i));
    return Number.isFinite(v) ? v : undefined;
  };

  const sessions = new Map<string, Session>();
  for (const r of rows) {
    const startedAt = parseHevyDate(get(r, at.start));
    // Barbell is GymHub's default, so "Bench Press (Barbell)" joins your existing Bench Press history.
    const raw = get(r, at.exercise);
    const exercise = raw && canonicalExercise(raw.replace(/\s*\(barbell\)\s*$/i, ''));
    if (startedAt == null || !exercise) continue;
    const title = get(r, at.title) || 'Imported workout';
    const key = `${title}|${startedAt}`;
    let session = sessions.get(key);
    if (!session) {
      session = { id: uid(), title, startedAt, endedAt: parseHevyDate(get(r, at.end)) ?? startedAt, entries: [] };
      sessions.set(key, session);
    }

    const reps = num(r, at.reps);
    if (reps && reps > 0) {
      let entry = session.entries.find((e): e is StrengthEntry => e.kind === 'strength' && e.exercise === exercise);
      if (!entry) {
        entry = { id: uid(), kind: 'strength', exercise, sets: [], startedAt };
        const notes = get(r, at.notes);
        if (notes) entry.notes = notes;
        session.entries.push(entry);
      }
      const kg = num(r, at.kg);
      const lb = num(r, at.lb);
      const unit: WeightUnit = kg == null && lb != null ? 'lb' : 'kg';
      const type = get(r, at.setType).toLowerCase();
      const kind: SetKind | undefined = type.startsWith('warm') ? 'warmup' : type.startsWith('fail') ? 'failure' : undefined;
      const rpe = num(r, at.rpe);
      const set: StrengthSet = {
        id: uid(),
        reps: Math.round(reps),
        weight: kg ?? lb ?? null,
        unit,
        loggedAt: startedAt + entry.sets.length,
        ...(kind ? { kind } : {}),
        ...(rpe != null ? { rpe } : {}),
      };
      entry.sets.push(set);
      continue;
    }

    const seconds = num(r, at.seconds);
    const km = num(r, at.km) ?? (num(r, at.mi) != null ? num(r, at.mi)! * KM_PER_MILE : num(r, at.m) != null ? num(r, at.m)! / 1000 : undefined);
    if (!seconds && !km) continue;
    const minutes = (seconds ?? 0) / 60;
    const cardio: CardioEntry = {
      id: uid(),
      kind: 'cardio',
      activity: findCardioActivity(exercise) ?? 'other',
      segments: minutes > 0 ? [{ id: uid(), startMin: 0, endMin: minutes }] : [],
      lastAtMin: minutes,
      lastAtTime: startedAt,
      startedAt,
      finished: true,
      ...(km ? { distanceKm: km } : {}),
    };
    session.entries.push(cardio);
  }
  return [...sessions.values()].filter((s) => s.entries.length).sort((a, b) => b.startedAt - a.startedAt);
}
