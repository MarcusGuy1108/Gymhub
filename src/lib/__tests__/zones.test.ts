import { PROGRAMS, cueText, programLength, stepAt } from '../programs';
import type { CardioEntry } from '../types';
import { DriftWatch, addHeartRate, describeZones, zoneOf, zoneRange } from '../zones';

const entry: CardioEntry = { id: 'c', kind: 'cardio', activity: 'treadmill', segments: [], lastAtMin: 0, lastAtTime: 0, startedAt: 0, finished: false };

describe('heart-rate zones', () => {
  it('buckets bpm by % of max', () => {
    expect([90, 100, 120, 140, 160, 175].map((b) => zoneOf(b, 190))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(zoneRange(2, 190)).toEqual([114, 132]);
  });
  it('adds up time in zone and a running average', () => {
    let e = entry;
    for (let i = 0; i < 120; i++) e = addHeartRate(e, 125, 1, 190);
    for (let i = 0; i < 60; i++) e = addHeartRate(e, 145, 1, 190);
    expect(e.zoneSec).toEqual([0, 120, 60, 0, 0]);
    expect(e.avgHeartRate).toBe(132);
    expect(describeZones(e.zoneSec)).toBe('Z2 2:00 · Z3 1:00');
  });
  it('nudges after a minute out of zone, then not again for three', () => {
    const w = new DriftWatch();
    expect(w.update(150, 2, 190, 0)).toBeNull();
    expect(w.update(150, 2, 190, 61_000)).toBe('high');
    expect(w.update(150, 2, 190, 120_000)).toBeNull();
    expect(w.update(125, 2, 190, 130_000)).toBeNull();
    expect(w.update(100, 2, 190, 300_000)).toBeNull();
    expect(w.update(100, 2, 190, 361_000)).toBe('low');
  });
});

describe('treadmill programs', () => {
  const pyramid = PROGRAMS.find((p) => p.id === 'hill-pyramid')!;
  it('knows which step is running and how long is left', () => {
    expect(programLength(pyramid)).toBe(22);
    expect(stepAt(pyramid, 0)).toEqual({ index: 0, leftSec: 120 });
    expect(stepAt(pyramid, 3.5)).toEqual({ index: 1, leftSec: 30 });
    expect(stepAt(pyramid, 22).index).toBe(-1);
  });
  it('calls out only what changed', () => {
    const [a, b] = pyramid.steps;
    expect(cueText(a, { distanceUnit: 'km' })).toBe('speed 5.5 km/h, incline 2% for 2 minutes.');
    expect(cueText(b, { distanceUnit: 'km' }, a)).toBe('incline 4% for 2 minutes.');
    expect(cueText(PROGRAMS[0].steps[0], { distanceUnit: 'mi' })).toBe('speed 3 mph, incline 12% for 30 minutes.');
  });
});
