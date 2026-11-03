import { makeBackup, parseBackup } from '../backup';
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

describe('backup', () => {
  it('round-trips sessions', () => {
    expect(parseBackup(makeBackup([session]))).toEqual({ sessions: [session], skipped: 0 });
  });

  it('skips malformed sessions and rejects non-backups', () => {
    const text = JSON.stringify({ sessions: [session, { id: 2, title: 'bad' }, { ...session, id: 's3', entries: [{ kind: 'alien' }] }] });
    expect(parseBackup(text)).toMatchObject({ skipped: 2, sessions: [{ id: 's1' }] });
    expect(() => parseBackup('title,start_time')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"workouts": []}')).toThrow(/no sessions/);
  });
});
