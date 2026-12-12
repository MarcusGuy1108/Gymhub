import { describePlates, overloadTarget, platesPerSide, routineFromSession, supersetNext, warmupSets } from '../routines';
import type { Session, StrengthEntry } from '../types';
import { setSuperset } from '../workout';

const lift = (exercise: string, sets: [number, number][], superset?: string): StrengthEntry => ({
  id: exercise,
  kind: 'strength',
  exercise,
  startedAt: 0,
  sets: sets.map(([weight, reps], i) => ({ id: `${exercise}${i}`, weight, reps, unit: 'kg', loggedAt: i })),
  ...(superset ? { superset } : {}),
});
const session = (id: string, at: number, entries: StrengthEntry[], extra: Partial<Session> = {}): Session => ({ id, title: 'Push', startedAt: at, endedAt: at + 1, entries, ...extra });

describe('overloadTarget', () => {
  const bench = { exercise: 'Bench Press', sets: 3, repsMin: 6, repsMax: 8 };
  it('adds weight once every set hit the top of the range', () => {
    const t = overloadTarget([session('a', 1, [lift('Bench Press', [[80, 8], [80, 8], [80, 8]])])], bench, 'kg');
    expect(t).toMatchObject({ weight: 82.5, reps: 6 });
  });
  it('otherwise keeps the weight and adds a rep', () => {
    const t = overloadTarget([session('a', 1, [lift('Bench Press', [[80, 8], [80, 7], [80, 6]])])], bench, 'kg');
    expect(t).toMatchObject({ weight: 80, reps: 7 });
  });
  it('has nothing to say without history', () => {
    expect(overloadTarget([], bench, 'kg')).toBeUndefined();
  });
});

describe('routineFromSession', () => {
  it('copies lifts with work-set counts and a rep range', () => {
    const r = routineFromSession(session('a', 1, [lift('Squat', [[100, 5], [100, 5], [100, 4]]), lift('Leg Curl', [[40, 12], [40, 10]])]));
    expect(r.exercises).toEqual([
      { exercise: 'Squat', sets: 3, repsMin: 3, repsMax: 5 },
      { exercise: 'Leg Curl', sets: 2, repsMin: 8, repsMax: 12 },
    ]);
  });
});

describe('supersets', () => {
  it('goes from one exercise to the next in its group, then rests', () => {
    const s = session('a', 1, [], { plan: [
      { exercise: 'Bench Press', sets: 3, repsMin: 6, repsMax: 8, superset: 'A' },
      { exercise: 'Barbell Row', sets: 3, repsMin: 6, repsMax: 8, superset: 'A' },
      { exercise: 'Lateral Raise', sets: 3, repsMin: 12, repsMax: 15 },
    ] });
    expect(supersetNext(s, 'Bench Press')).toBe('Barbell Row');
    expect(supersetNext(s, 'Barbell Row')).toBeUndefined();
    expect(supersetNext(s, 'Lateral Raise')).toBeUndefined();
  });
  it('joins an exercise to the one above it', () => {
    const state = { sessions: [session('a', 1, [lift('Bicep Curl', [[15, 10]]), lift('Tricep Pushdown', [[30, 12]])])], activeSessionId: 'a' };
    const next = setSuperset(state, 'a', 'Tricep Pushdown', true);
    expect(next.sessions[0].entries.map((e) => (e as StrengthEntry).superset)).toEqual(['A', 'A']);
    expect(supersetNext(next.sessions[0], 'Bicep Curl')).toBe('Tricep Pushdown');
  });
});

describe('barbell helpers', () => {
  it('works out plates per side', () => {
    expect(platesPerSide(100, 'kg')).toEqual([25, 15]);
    expect(platesPerSide(20, 'kg')).toEqual([]);
    expect(platesPerSide(225, 'lb')).toEqual([45, 45]);
    expect(describePlates(62.5, 'kg')).toBe('20 + 1.25 per side');
    expect(describePlates(61, 'kg')).toBe("can't make exactly");
  });
  it('ramps up to the working weight', () => {
    expect(warmupSets(100, 'kg')).toEqual([
      { weight: 20, reps: 10 },
      { weight: 40, reps: 5 },
      { weight: 60, reps: 3 },
      { weight: 80, reps: 2 },
    ]);
  });
});
