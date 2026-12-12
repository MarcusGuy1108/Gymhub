import { HK_ACTIVITY, healthWorkout, newlyAdded } from '../health';
import type { Session } from '../types';

const base = { id: 's', title: 'Push', startedAt: 0, endedAt: 3_600_000 };
const set = { id: 'x', weight: 60, reps: 8, unit: 'kg' as const, at: 0 };

describe('healthWorkout', () => {
  it('calls anything with lifting a strength workout', () => {
    const s: Session = {
      ...base,
      entries: [
        { id: 'a', kind: 'strength', exercise: 'Bench Press', sets: [set] },
        { id: 'b', kind: 'cardio', activity: 'treadmill', startedAt: 0, lastAtMin: 10, lastAtTime: 0, finished: true, segments: [{ id: 'g', startMin: 0, endMin: 10, speedKmh: 10 }] },
      ],
    } as Session;
    const w = healthWorkout(s, 80)!;
    expect(w.activityType).toBe(HK_ACTIVITY.traditionalStrengthTraining);
    expect(w.distance).toBeGreaterThan(1000);
    expect(w.energy).toBeGreaterThan(0);
  });

  it('names cardio-only sessions after the activity and skips unfinished ones', () => {
    const s = { ...base, entries: [{ id: 'b', kind: 'cardio', activity: 'bike', startedAt: 0, lastAtMin: 10, lastAtTime: 0, finished: true, segments: [] }] } as unknown as Session;
    expect(healthWorkout(s, 80)!.activityType).toBe(HK_ACTIVITY.cycling);
    expect(healthWorkout({ ...s, endedAt: null }, 80)).toBeNull();
    expect(healthWorkout({ ...s, entries: [] }, 80)).toBeNull();
  });
});

describe('newlyAdded', () => {
  it('returns only new items, and nothing for a bulk import', () => {
    const a = [{ id: 1 }, { id: 2 }];
    expect(newlyAdded(a, [...a, { id: 3 }], (x) => x.id, 5)).toEqual([{ id: 3 }]);
    expect(newlyAdded([], [1, 2, 3, 4, 5, 6].map((id) => ({ id })), (x) => x.id, 5)).toEqual([]);
  });
});
