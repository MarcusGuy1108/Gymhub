/**
 * Guided treadmill sessions: a list of timed steps with speed and incline.
 * GymHub announces each change and logs it as a cardio update.
 */
import { formatNumber } from './format';
import type { Prefs } from './types';
import { KM_PER_MILE } from './units';

export interface ProgramStep {
  /** Minutes from the start of the program */
  startMin: number;
  min: number;
  speedKmh: number;
  incline: number;
  label?: string;
}

export interface Program {
  id: string;
  name: string;
  blurb: string;
  /** Zone to aim for, if the program is built around one */
  targetZone?: number;
  steps: ProgramStep[];
}

type Raw = [min: number, speedKmh: number, incline: number, label?: string];

function build(id: string, name: string, blurb: string, raw: Raw[], targetZone?: number): Program {
  let t = 0;
  const steps = raw.map(([min, speedKmh, incline, label]) => {
    const step = { startMin: t, min, speedKmh, incline, ...(label ? { label } : {}) };
    t += min;
    return step;
  });
  return { id, name, blurb, steps, ...(targetZone ? { targetZone } : {}) };
}

const repeat = <T,>(n: number, items: T[]): T[] => Array.from({ length: n }, () => items).flat();

export const PROGRAMS: Program[] = [
  build('12-3-30', '12-3-30', '30 min at 12% incline, 3 mph', [[30, 4.8, 12]], 2),
  build('zone2-incline', 'Zone 2 incline walk', '40 min: warm up, 30 min steady climb, cool down', [[5, 5, 2, 'Warm-up'], [30, 5.5, 8], [5, 4.5, 0, 'Cool-down']], 2),
  build('hill-pyramid', 'Hill pyramid', '22 min: incline up to 12% and back in 2-min steps', [2, 4, 6, 8, 10, 12, 10, 8, 6, 4, 2].map((i): Raw => [2, 5.5, i])),
  build('intervals-8x1', 'Run intervals 8 × 1 min', '25 min: 1 min fast, 1 min easy, 8 times', [[5, 6, 1, 'Warm-up'], ...repeat<Raw>(8, [[1, 11, 1, 'Fast'], [1, 6, 1, 'Easy']]), [4, 5, 0, 'Cool-down']]),
  build('fat-burn-rolling', 'Rolling hills walk', '30 min: alternate 3 min at 4% and 3 min at 10%', [[3, 5, 1, 'Warm-up'], ...repeat<Raw>(4, [[3, 5.5, 4], [3, 5.5, 10]]), [3, 4.5, 0, 'Cool-down']], 2),
];

export function programLength(p: Program): number {
  const last = p.steps[p.steps.length - 1];
  return last.startMin + last.min;
}

/** Which step is running `elapsedMin` into the program; index -1 once it's over. */
export function stepAt(p: Program, elapsedMin: number): { index: number; leftSec: number } {
  const i = p.steps.findIndex((s) => elapsedMin < s.startMin + s.min);
  if (i < 0) return { index: -1, leftSec: 0 };
  const s = p.steps[i];
  return { index: i, leftSec: Math.ceil((s.startMin + s.min - elapsedMin) * 60) };
}

/** Spoken and shown at each change, e.g. "Fast: speed 11 km/h, incline 1% for 1 minute". */
export function cueText(step: ProgramStep, prefs: Pick<Prefs, 'distanceUnit'>, prev?: ProgramStep): string {
  const speed = prefs.distanceUnit === 'mi' ? `${formatNumber(step.speedKmh / KM_PER_MILE)} mph` : `${formatNumber(step.speedKmh)} km/h`;
  const bits: string[] = [];
  if (!prev || prev.speedKmh !== step.speedKmh) bits.push(`speed ${speed}`);
  if (!prev || prev.incline !== step.incline) bits.push(`incline ${formatNumber(step.incline)}%`);
  const what = bits.length ? bits.join(', ') : 'keep going';
  return `${step.label ? `${step.label}: ` : ''}${what} for ${formatNumber(step.min)} minute${step.min === 1 ? '' : 's'}.`;
}
