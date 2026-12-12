/** Body weight trend and the weekly review. */
import { entriesOn, shiftDay, startOfDay, tidy, totalOf, type FoodLogEntry } from './food';
import { formatNumber } from './format';
import { weeklyAlerts } from './muscles';
import { caloriesBurned, sessionPRs, summarizeSession } from './stats';
import type { Prefs, Session } from './types';

export interface WeighIn {
  at: number;
  kg: number;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Smoothed weight: an exponential moving average that moves 10% of the way
 * towards each day's reading, so water and food swings don't hide the trend.
 */
export function weightTrend(points: WeighIn[]): (WeighIn & { trend: number })[] {
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const out: (WeighIn & { trend: number })[] = [];
  let trend: number | undefined;
  let last = 0;
  for (const p of sorted) {
    if (trend == null) trend = p.kg;
    else {
      const days = Math.max(0, (p.at - last) / DAY);
      // Gaps count as several days of moving towards the new reading.
      const alpha = 1 - 0.9 ** Math.max(days, 0.25);
      trend += alpha * (p.kg - trend);
    }
    last = p.at;
    out.push({ ...p, trend: Math.round(trend * 10) / 10 });
  }
  return out;
}

/** Trend change over the last week in kg, once there are readings a week apart. */
export function weeklyWeightChange(points: WeighIn[], now: number): number | undefined {
  const t = weightTrend(points.filter((p) => p.at <= now));
  if (t.length < 2) return undefined;
  const latest = t[t.length - 1];
  const before = [...t].reverse().find((p) => p.at <= latest.at - 6 * DAY);
  return before ? Math.round((latest.trend - before.trend) * 10) / 10 : undefined;
}

export interface WeekSummary {
  sessions: number;
  sets: number;
  volumeKg: number;
  cardioMin: number;
  burnedKcal: number;
  prs: string[];
  /** Change in volume vs the week before, as a fraction (0.1 = +10%) */
  volumeChange?: number;
  /** Averages over the days that have food logged */
  avgKcal?: number;
  avgProtein?: number;
  foodDays: number;
  weightChange?: number;
  alerts: string[];
}

function sessionsBetween(sessions: Session[], from: number, to: number) {
  return sessions.filter((s) => s.startedAt >= from && s.startedAt < to);
}

/** The last 7 days (today included) against the 7 before. */
export function weekSummary(state: { sessions: Session[]; foodLog: FoodLogEntry[]; weights: WeighIn[] }, prefs: Prefs, now: number): WeekSummary {
  const end = shiftDay(startOfDay(now), 1);
  const start = shiftDay(end, -7);
  const week = sessionsBetween(state.sessions, start, end);
  const prev = sessionsBetween(state.sessions, shiftDay(start, -7), start);
  const sum = (list: Session[]) => list.map(summarizeSession).reduce((a, s) => ({ sets: a.sets + s.sets, volumeKg: a.volumeKg + s.volumeKg, cardioMin: a.cardioMin + s.cardioMin }), { sets: 0, volumeKg: 0, cardioMin: 0 });
  const w = sum(week);
  const p = sum(prev);
  const prs = week.flatMap((s) => sessionPRs(state.sessions, s, prefs.weightUnit).map((x) => `${x.exercise} ${formatNumber(x.e1rm)} ${prefs.weightUnit}`));
  const days: { kcal: number; protein: number }[] = [];
  for (let d = start; d < end; d = shiftDay(d, 1)) {
    const entries = entriesOn(state.foodLog, d);
    if (entries.length) days.push(tidy(totalOf(entries)));
  }
  return {
    sessions: week.length,
    sets: w.sets,
    volumeKg: Math.round(w.volumeKg),
    cardioMin: Math.round(w.cardioMin),
    burnedKcal: caloriesBurned(state.sessions, start, end, prefs.bodyWeightKg),
    prs,
    ...(p.volumeKg > 0 ? { volumeChange: (w.volumeKg - p.volumeKg) / p.volumeKg } : {}),
    ...(days.length
      ? { avgKcal: Math.round(days.reduce((a, d) => a + d.kcal, 0) / days.length), avgProtein: Math.round(days.reduce((a, d) => a + d.protein, 0) / days.length) }
      : {}),
    foodDays: days.length,
    weightChange: weeklyWeightChange(state.weights, now),
    alerts: weeklyAlerts(state.sessions, now).map((a) => a.text),
  };
}

/** One line for the coach's app state. */
export function describeWeek(w: WeekSummary, prefs: Prefs): string {
  const bits = [`${w.sessions} workouts`, `${w.sets} sets`, `${formatNumber(w.volumeKg)} kg volume`];
  if (w.volumeChange != null) bits.push(`${w.volumeChange >= 0 ? '+' : ''}${Math.round(w.volumeChange * 100)}% volume vs the week before`);
  if (w.cardioMin) bits.push(`${w.cardioMin} min cardio (≈${w.burnedKcal} kcal)`);
  if (w.prs.length) bits.push(`PBs: ${w.prs.join(', ')}`);
  if (w.avgKcal != null) bits.push(`food avg ${w.avgKcal} kcal${prefs.kcalGoal ? ` (goal ${prefs.kcalGoal})` : ''}, ${w.avgProtein} g protein${prefs.proteinGoal ? ` (goal ${prefs.proteinGoal})` : ''} over ${w.foodDays} logged days`);
  if (w.weightChange != null) bits.push(`body weight trend ${w.weightChange >= 0 ? '+' : ''}${w.weightChange} kg this week`);
  return `Last 7 days: ${bits.join('; ')}.`;
}
