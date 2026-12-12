import { describeWeek, weekSummary, weeklyWeightChange, weightTrend } from '../progress';
import type { Prefs, Session } from '../types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 12, 18).getTime();
const prefs: Prefs = { weightUnit: 'kg', distanceUnit: 'km', bodyWeightKg: 80 };

describe('body weight trend', () => {
  it('smooths daily swings and reports the weekly change', () => {
    const points = [82, 81.4, 82.2, 81.6, 81.8, 81.2, 81.5, 81, 81.3].map((kg, i) => ({ at: NOW - (8 - i) * DAY, kg }));
    const t = weightTrend(points);
    expect(t[0].trend).toBe(82);
    expect(t.at(-1)!.trend).toBeGreaterThan(81.3);
    expect(t.at(-1)!.trend).toBeLessThan(82);
    expect(weeklyWeightChange(points, NOW)).toBeLessThan(0);
    expect(weeklyWeightChange(points.slice(-2), NOW)).toBeUndefined();
  });
});

describe('weekSummary', () => {
  const lift = (id: string, at: number, weight: number): Session => ({
    id,
    title: 'Push',
    startedAt: at,
    endedAt: at + 3600_000,
    entries: [{ id: `${id}e`, kind: 'strength', exercise: 'Bench Press', startedAt: at, sets: [{ id: `${id}s`, reps: 5, weight, unit: 'kg', loggedAt: at }] }],
  });
  it('totals the week, compares volume and lists PBs', () => {
    const sessions = [lift('b', NOW - DAY, 100), lift('a', NOW - 9 * DAY, 80)];
    const w = weekSummary({ sessions, foodLog: [], weights: [] }, prefs, NOW);
    expect(w).toMatchObject({ sessions: 1, sets: 1, volumeKg: 500, volumeChange: 0.25, foodDays: 0 });
    expect(w.prs[0]).toMatch(/^Bench Press/);
    expect(describeWeek(w, prefs)).toContain('+25% volume');
  });
});
