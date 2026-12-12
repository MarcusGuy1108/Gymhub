import { CARDIO_ACTIVITIES, CARDIO_LABELS } from '@/lib/exercises';
import { MEALS, MEAL_LABELS, describeAmount, entriesOn, shiftDay, startOfDay, type FoodItem, type FoodLogEntry } from '@/lib/food';
import { dayTotals } from '@/lib/food-log';
import { describeWeek, weekSummary, type WeighIn } from '@/lib/progress';
import { planLine } from '@/lib/routines';
import { DEFAULT_MAX_HR, describeZones, zoneRange } from '@/lib/zones';
import { formatCardioTotals, formatDate, formatDuration, formatMinutes, formatSegment, formatSet, formatTime } from '@/lib/format';
import { MUSCLE_LABELS, MUSCLES, setsPerMuscle, weeklyAlerts } from '@/lib/muscles';
import { caloriesBurned, cardioCalories, cardioHistory, exerciseHistory, maxIncline, maxSpeed, sessionDurationMin, sessionPRs, summarizeSession, topSet } from '@/lib/stats';
import type { CardioActivity, Prefs, Session, WorkoutState } from '@/lib/types';
import { activeSession } from '@/lib/workout';
import { liveHeartRate } from '@/store/heart-rate';

function describeSession(s: Session, prefs: Prefs, detailed: boolean): string[] {
  const lines: string[] = [];
  for (const e of s.entries) {
    if (e.kind === 'strength') {
      if (detailed) lines.push(`- ${e.exercise}: ${e.sets.map(formatSet).join(', ')}`);
      else {
        const top = topSet(e);
        lines.push(`  ${e.exercise} ${e.sets.length} sets${top ? `, top ${formatSet(top)}` : ''}`);
      }
    } else {
      const label = CARDIO_LABELS[e.activity];
      if (detailed) {
        const state = e.finished ? 'finished' : `running; last reported at ${formatMinutes(e.lastAtMin)}, ${Math.round((Date.now() - e.lastAtTime) / 60000)} min ago`;
        lines.push(`- ${label} (${state}): ${formatCardioTotals(e, prefs)}`);
        for (const seg of e.segments) lines.push(`    ${formatSegment(seg, e, prefs)}`);
        if (e.zoneSec) lines.push(`    time in heart-rate zone: ${describeZones(e.zoneSec) || 'under a minute'}${e.avgHeartRate ? `, avg ${e.avgHeartRate} bpm` : ''}`);
        if (e.targetZone) lines.push(`    aiming for zone ${e.targetZone} (${zoneRange(e.targetZone, prefs.maxHr ?? DEFAULT_MAX_HR).join('–')} bpm)`);
      } else {
        const bits = [formatCardioTotals(e, prefs)];
        const inc = maxIncline(e);
        if (inc != null) bits.push(`max ${inc}%`);
        lines.push(`  ${label} ${bits.join(', ')}`);
      }
    }
  }
  return lines;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function muscleLine(sessions: Session[], now: number): string {
  const sets = setsPerMuscle(sessions, now - WEEK_MS, now + 1);
  return `Hard sets per muscle, last 7 days (target ~10–20): ${MUSCLES.map((m) => `${MUSCLE_LABELS[m]} ${Math.round(sets[m])}`).join(', ')}.`;
}

/**
 * A self-contained Markdown write-up of one session plus recent context,
 * for pasting into another AI (e.g. the Claude app) as a one-off advisor.
 */
export function sessionReport(state: WorkoutState, session: Session, prefs: Prefs): string {
  const sum = summarizeSession(session);
  const out = [
    `# Workout: ${session.title}`,
    `${formatDate(session.startedAt)}, ${formatTime(session.startedAt)} · ${formatDuration(sessionDurationMin(session))}`,
    '',
    `Sets: ${sum.sets} · Reps: ${sum.reps} · Volume: ${Math.round(sum.volumeKg)} kg · Cardio: ${Math.round(sum.cardioMin)} min`,
    `Body weight: ${prefs.bodyWeightKg} kg. Weights in ${prefs.weightUnit}.`,
    '',
    '## Exercises',
    ...describeSession(session, prefs, true),
  ];
  const kcal = session.entries.reduce((n, e) => n + (e.kind === 'cardio' ? (cardioCalories(e, prefs.bodyWeightKg) ?? 0) : 0), 0);
  if (kcal) out.push(`Estimated cardio calories: ${Math.round(kcal)} kcal`);
  const prs = sessionPRs(state.sessions, session, prefs.weightUnit);
  if (prs.length) out.push('', '## New PBs', ...prs.map((p) => `- ${p.exercise}: estimated 1RM ${p.e1rm} (was ${p.previous})`));
  out.push('', '## Context', muscleLine(state.sessions, session.endedAt ?? Date.now()));
  const before = state.sessions.filter((s) => s.startedAt < session.startedAt).slice(0, 4);
  if (before.length) {
    out.push('Previous sessions:');
    for (const s of before) out.push(`- ${formatDate(s.startedAt)} "${s.title}"`, ...describeSession(s, prefs, false));
  }
  out.push('', 'Please review this session: what went well, what to change next time, and any risk of over- or under-training.');
  return out.join('\n');
}

/**
 * Snapshot of the user's log that rides along with each message, so Claude
 * always sees current state without extra tool calls.
 */
function foodLines(foods: FoodItem[], log: FoodLogEntry[], state: WorkoutState, prefs: Prefs, now: number, limit: number): string[] {
  const day = startOfDay(now);
  const today = entriesOn(log, day);
  const burned = caloriesBurned(state.sessions, day, shiftDay(day, 1), prefs.bodyWeightKg);
  const lines = [`Food today: ${dayTotals(today, prefs)}${burned ? `; cardio burned ≈${burned} kcal` : ''}.`];
  for (const meal of MEALS) {
    const items = today.filter((e) => e.meal === meal);
    if (items.length) lines.push(`  ${MEAL_LABELS[meal]}: ${items.map((e) => `${e.name} (${describeAmount(e)})`).join(', ')}`);
  }
  const mine = [...foods].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)).slice(0, limit);
  if (mine.length) lines.push(`My foods: ${mine.map((f) => `${f.name} (${f.serving}, ${Math.round(f.per.kcal)} kcal)`).join('; ')}.`);
  return lines;
}

export function buildAppState(
  state: WorkoutState & { foods?: FoodItem[]; foodLog?: FoodLogEntry[]; weights?: WeighIn[] },
  prefs: Prefs,
  now = Date.now(),
  recentCount = 6,
): string {
  const speed = prefs.distanceUnit === 'mi' ? 'mph' : 'km/h';
  const lines: string[] = [
    `Now: ${formatDate(now)}, ${formatTime(now)}`,
    `Units: weights in ${prefs.weightUnit}, speeds in ${speed}, distances in ${prefs.distanceUnit}. Body weight ${prefs.bodyWeightKg} kg.`,
  ];
  const bpm = liveHeartRate(now);
  if (bpm) lines.push(`Heart rate right now: ${bpm} bpm (live from their strap).`);
  const active = activeSession(state);
  if (active) {
    lines.push(
      `Active session: "${active.title}", started ${formatTime(active.startedAt)} (${formatDuration(sessionDurationMin(active, now))} ago)`,
    );
    const body = describeSession(active, prefs, true);
    lines.push(...(body.length ? body : ['- nothing logged yet']));
    if (active.plan?.length) {
      lines.push('Routine plan (targets use double progression; suggest these):');
      for (const p of active.plan) lines.push(`  ${p.exercise}: ${planLine(state.sessions, p, prefs.weightUnit, active.id).text}`);
    }
  } else {
    lines.push('No active session (one starts automatically when something is logged).');
  }
  lines.push(muscleLine(state.sessions, now));
  if (state.foodLog) lines.push(...foodLines(state.foods ?? [], state.foodLog, state, prefs, now, recentCount * 5));
  lines.push(describeWeek(weekSummary({ sessions: state.sessions, foodLog: state.foodLog ?? [], weights: state.weights ?? [] }, prefs, now), prefs));
  for (const a of weeklyAlerts(state.sessions, now)) lines.push(`Note: ${a.text}`);
  const recent = state.sessions.filter((s) => s.id !== active?.id).slice(0, recentCount);
  if (recent.length) {
    lines.push('Recent sessions:');
    for (const s of recent) {
      lines.push(`- ${formatDate(s.startedAt)} "${s.title}" (${formatDuration(sessionDurationMin(s))})`);
      lines.push(...describeSession(s, prefs, false));
    }
  }
  return `<app_state>\n${lines.join('\n')}\n</app_state>`;
}

/** Answer for the get_history tool: an exercise or a cardio activity. */
export function historyFor(state: WorkoutState, name: string, prefs: Prefs, limit = 6): string {
  const activity = CARDIO_ACTIVITIES.find(
    (a) => a === name.toLowerCase() || CARDIO_LABELS[a].toLowerCase() === name.toLowerCase(),
  ) as CardioActivity | undefined;
  if (activity) {
    const items = cardioHistory(state.sessions, activity).slice(0, limit);
    if (!items.length) return `No ${CARDIO_LABELS[activity]} history.`;
    return items
      .map(({ date, entry }) => {
        const bits = [formatCardioTotals(entry, prefs)];
        const inc = maxIncline(entry);
        const spd = maxSpeed(entry);
        if (inc != null) bits.push(`max ${inc}% incline`);
        if (spd != null) bits.push(`max ${Math.round(spd * 10) / 10} km/h`);
        return `${formatDate(date)}: ${bits.join(', ')}; ${entry.segments.map((s) => formatSegment(s, entry, prefs)).join(' | ')}`;
      })
      .join('\n');
  }
  const items = exerciseHistory(state.sessions, name).slice(0, limit);
  if (!items.length) return `No history for "${name}".`;
  return items.map(({ date, entry }) => `${formatDate(date)}: ${entry.sets.map(formatSet).join(', ')}`).join('\n');
}
