import { parseCsv, parseHevyCsv, parseHevyDate } from '../hevy';
import type { CardioEntry, StrengthEntry } from '../types';

const CSV = [
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Push day","28 Mar 2024, 17:45","28 Mar 2024, 18:50","","Bench Press (Barbell)","","Felt strong, ""easy""",0,"warmup",40,10,,,',
  '"Push day","28 Mar 2024, 17:45","28 Mar 2024, 18:50","","Bench Press (Barbell)","","",1,"normal",80,8,,,8',
  '"Push day","28 Mar 2024, 17:45","28 Mar 2024, 18:50","","Bench Press (Barbell)","","",2,"failure",80,6,,,10',
  '"Push day","28 Mar 2024, 17:45","28 Mar 2024, 18:50","","Treadmill","","",0,"normal",,,2.1,1200,',
  '"Pull day","30 Mar 2024, 09:00","30 Mar 2024, 10:00","","Pull Up","","",0,"normal",,10,,,',
].join('\r\n');

describe('Hevy import', () => {
  it('parses quoted CSV fields', () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });

  it('reads Hevy dates as local time', () => {
    expect(parseHevyDate('28 Mar 2024, 17:45')).toBe(new Date(2024, 2, 28, 17, 45).getTime());
    expect(parseHevyDate('nonsense')).toBeNull();
  });

  it('groups rows into sessions with set types and cardio', () => {
    const sessions = parseHevyCsv(CSV);
    expect(sessions.map((s) => s.title)).toEqual(['Pull day', 'Push day']);

    const push = sessions[1];
    expect(push.endedAt! - push.startedAt).toBe(65 * 60_000);
    const bench = push.entries[0] as StrengthEntry;
    expect(bench.exercise).toBe('Bench Press');
    expect(bench.notes).toBe('Felt strong, "easy"');
    expect(bench.sets.map((s) => [s.weight, s.reps, s.kind, s.rpe])).toEqual([
      [40, 10, 'warmup', undefined],
      [80, 8, undefined, 8],
      [80, 6, 'failure', 10],
    ]);
    const tm = push.entries[1] as CardioEntry;
    expect(tm).toMatchObject({ kind: 'cardio', activity: 'treadmill', distanceKm: 2.1, lastAtMin: 20, finished: true });

    const pull = sessions[0].entries[0] as StrengthEntry;
    expect(pull.sets[0]).toMatchObject({ weight: null, reps: 10 });
  });

  it('handles pound exports and rejects other files', () => {
    const lb = parseHevyCsv('title,start_time,exercise_title,weight_lbs,reps\nLegs,1 Apr 2024 08:00,Squat,225,5');
    expect((lb[0].entries[0] as StrengthEntry).sets[0]).toMatchObject({ weight: 225, unit: 'lb' });
    expect(() => parseHevyCsv('name,amount\nfoo,1')).toThrow(/Hevy/);
  });
});
