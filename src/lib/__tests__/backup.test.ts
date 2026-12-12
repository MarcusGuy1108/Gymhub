import { makeBackup, parseBackup } from '../backup';
import type { FoodItem, FoodLogEntry } from '../food';
import type { Session } from '../types';

const session: Session = {
  id: 's1',
  title: 'Push day',
  startedAt: 1_000,
  endedAt: 2_000,
  entries: [
    { id: 'e1', kind: 'strength', exercise: 'Bench Press', startedAt: 1_000, sets: [{ id: 'a', reps: 8, weight: 80, unit: 'kg', kind: 'warmup', loggedAt: 1_100 }] },
    { id: 'e2', kind: 'cardio', activity: 'treadmill', segments: [{ id: 'g', startMin: 0, endMin: 10, speedKmh: 5, incline: 10 }], lastAtMin: 10, lastAtTime: 1_900, startedAt: 1_200, finished: true },
  ],
};

const per = { kcal: 121, protein: 1.2, carbs: 15, fat: 6.3 };
const rating = { nutriscore: 'e' as const, nova: 4, additives: ['E322'], levels: { sugars: 'high' as const } };
const foods: FoodItem[] = [{ id: 'f1', name: 'Twix', barcode: '5000159484695', serving: '1 bar', servingSize: 43.1, unit: 'g', per, rating, usedAt: 5 }];
const foodLog: FoodLogEntry[] = [{ id: 'l1', at: 3_000, meal: 'snacks', itemId: 'f1', name: 'Twix', serving: '1 bar', servings: 2, per }];

describe('backup', () => {
  it('round-trips sessions and food', () => {
    const routines = [{ id: 'r1', name: 'Push A', exercises: [{ exercise: 'Bench Press', sets: 3, repsMin: 6, repsMax: 8, superset: 'A' }] }];
    const weights = [{ at: 1_000, kg: 81.4 }];
    const withExtras = { ...session, plan: routines[0].exercises };
    expect(parseBackup(makeBackup({ sessions: [withExtras], foods, foodLog, routines, weights }))).toEqual({ sessions: [withExtras], foods, foodLog, routines, weights, skipped: 0 });
  });

  it('reads backups from before food tracking', () => {
    expect(parseBackup(JSON.stringify({ sessions: [session] }))).toEqual({ sessions: [session], foods: [], foodLog: [], routines: [], weights: [], skipped: 0 });
  });

  it('skips malformed sessions and rejects non-backups', () => {
    const text = JSON.stringify({
      sessions: [session, { id: 2, title: 'bad' }, { ...session, id: 's3', entries: [{ kind: 'alien' }] }],
      foodLog: [...foodLog, { ...foodLog[0], meal: 'elevenses' }],
    });
    expect(parseBackup(text)).toMatchObject({ skipped: 3, sessions: [{ id: 's1' }], foodLog: [{ id: 'l1' }] });
    expect(() => parseBackup('title,start_time')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"workouts": []}')).toThrow(/no sessions/);
  });
});
