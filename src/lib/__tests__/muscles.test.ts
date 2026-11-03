import { areaFor, musclesFor, sessionAlerts, setsPerMuscle, weeklyAlerts } from '../muscles';
import type { Session, StrengthEntry } from '../types';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-03T18:00:00').getTime();

function session(daysAgo: number, lifts: [string, number, ('warmup' | undefined)?][]): Session {
  const t = NOW - daysAgo * DAY;
  return {
    id: `s${daysAgo}`,
    title: 'x',
    startedAt: t,
    endedAt: t + 3600_000,
    entries: lifts.map(([exercise, n, kind], i): StrengthEntry => ({
      id: `e${daysAgo}-${i}`,
      kind: 'strength',
      exercise,
      startedAt: t,
      sets: Array.from({ length: n }, (_, j) => ({ id: `${i}-${j}`, reps: 8, weight: 50, unit: 'kg', loggedAt: t, ...(kind ? { kind } : {}) })),
    })),
  };
}

describe('muscles', () => {
  it('maps catalogue lifts, aliases and unknown lifts', () => {
    expect(musclesFor('bench')).toEqual({ primary: ['chest'], secondary: ['triceps', 'shoulders'] });
    expect(musclesFor('Cable Kickbacks').primary).toEqual(['glutes']);
    expect(musclesFor('Preacher curl').primary).toEqual(['biceps']);
    expect(musclesFor('Mystery machine').primary).toEqual([]);
    expect(areaFor('RDL')).toBe('Legs');
    expect(areaFor('Hammer Curl')).toBe('Arms');
    expect(areaFor('Mystery machine')).toBe('Other');
  });

  it('counts primary sets fully, secondary by half, and skips warm-ups', () => {
    const sets = setsPerMuscle([session(1, [['Bench Press', 4], ['Bench Press', 2, 'warmup']])]);
    expect(sets.chest).toBe(4);
    expect(sets.triceps).toBe(2);
  });

  it('flags too much and, for regular trainees, too little', () => {
    const sessions = [
      session(1, [['Bench Press', 8], ['Squat', 4]]),
      session(3, [['Incline Bench Press', 8], ['Squat', 4]]),
      session(5, [['Chest Fly', 6], ['Squat', 4]]),
    ];
    const alerts = weeklyAlerts(sessions, NOW);
    expect(alerts.find((a) => a.muscle === 'chest')).toMatchObject({ kind: 'over', sets: 22 });
    expect(alerts.find((a) => a.muscle === 'back')).toMatchObject({ kind: 'under', sets: 0 });
    expect(alerts.find((a) => a.muscle === 'quads')).toBeUndefined();
    // One session isn't enough history to nag about missing muscles.
    expect(weeklyAlerts(sessions.slice(0, 1), NOW).some((a) => a.kind === 'under')).toBe(false);
  });

  it('warns about too many sets for one muscle in a session', () => {
    expect(sessionAlerts(session(0, [['Bench Press', 6], ['Dumbbell Bench Press', 6]]))).toEqual([
      expect.objectContaining({ muscle: 'chest', sets: 12 }),
    ]);
    expect(sessionAlerts(session(0, [['Bench Press', 6]]))).toEqual([]);
  });
});
