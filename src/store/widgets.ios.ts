import { Platform } from 'react-native';

import { entriesOn, shiftDay, startOfDay, tidy, totalOf } from '@/lib/food';
import RestTimer from '@/widgets/rest-activity';
import Today, { type TodayProps } from '@/widgets/today-widget';

import { useGym, type GymState } from './gym';

/** Numbers for the Home Screen widget. Monday starts the week. */
export function todaySnapshot(s: Pick<GymState, 'foodLog' | 'sessions' | 'prefs'>, now: number): TodayProps {
  const t = tidy(totalOf(entriesOn(s.foodLog, startOfDay(now))));
  const monday = shiftDay(startOfDay(now), -((new Date(now).getDay() + 6) % 7));
  const done = s.sessions.filter((x) => x.entries.length);
  const last = done.reduce<(typeof done)[number] | undefined>((a, b) => (!a || b.startedAt > a.startedAt ? b : a), undefined);
  return {
    kcal: Math.round(t.kcal),
    kcalGoal: s.prefs.kcalGoal ?? 0,
    protein: Math.round(t.protein),
    proteinGoal: s.prefs.proteinGoal ?? 0,
    workoutsThisWeek: done.filter((x) => x.startedAt >= monday).length,
    lastWorkout: last ? last.title : '—',
  };
}

let restEnd: ReturnType<typeof setTimeout> | undefined;

async function showRest(rest: GymState['rest']) {
  clearTimeout(restEnd);
  // Widget extensions can be stripped by some sideloaders, so never let this break logging.
  try {
    await Promise.all(RestTimer.getInstances().map((a) => a.end('immediate')));
    if (!rest || rest.superset || rest.until <= Date.now()) return;
    const activity = RestTimer.start({ exercise: rest.exercise, startedAt: Date.now(), until: rest.until }, undefined, new Date(rest.until));
    restEnd = setTimeout(() => activity.end('immediate').catch(() => {}), rest.until - Date.now() + 5000);
  } catch {}
}

function refreshToday() {
  const now = Date.now();
  const today = todaySnapshot(useGym.getState(), now);
  try {
    // A second entry at midnight clears the food numbers even if the app isn't opened.
    Today.updateTimeline([
      { date: new Date(now), props: today },
      { date: new Date(shiftDay(startOfDay(now), 1)), props: { ...today, kcal: 0, protein: 0 } },
    ]);
  } catch {}
}

/** Lock Screen / Dynamic Island rest timer and the Home Screen "Today" widget. Call once at startup. */
export function initWidgets() {
  if (Platform.OS !== 'ios') return;
  useGym.subscribe((s, prev) => {
    if (s.rest !== prev.rest) showRest(s.rest);
    if (s.foodLog !== prev.foodLog || s.sessions !== prev.sessions || s.prefs !== prev.prefs) refreshToday();
  });
  const ready = () => {
    refreshToday();
    showRest(useGym.getState().rest);
  };
  if (useGym.persist.hasHydrated()) ready();
  else useGym.persist.onFinishHydration(ready);
}
