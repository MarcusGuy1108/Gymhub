import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import { AppState, Platform } from 'react-native';

import { PROGRAMS, cueText, programLength, stepAt } from '@/lib/programs';
import type { CardioEntry } from '@/lib/types';
import { activeSession } from '@/lib/workout';
import { DEFAULT_MAX_HR, DriftWatch, driftMessage } from '@/lib/zones';

import { useGym } from './gym';
import { useHeartRate } from './heart-rate';

/** Gaps longer than this (strap dropped out) aren't counted as time in zone. */
const MAX_GAP_SEC = 5;
const FLUSH_MS = 15_000;

function runningCardio(): CardioEntry | undefined {
  return activeSession(useGym.getState())?.entries.find((e): e is CardioEntry => e.kind === 'cardio' && !e.finished);
}

function say(text: string) {
  if (Platform.OS === 'web') return;
  Speech.stop();
  Speech.speak(text);
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

// ---------- heart-rate zones ----------

let buffer: { entryId: string; samples: [number, number][] } | null = null;
let lastAt = 0;
const drift = new DriftWatch();

function flush() {
  if (buffer?.samples.length) useGym.getState().recordHeartRate(buffer.entryId, buffer.samples);
  buffer = null;
}

function onReading(bpm: number, at: number) {
  const entry = runningCardio();
  const gap = lastAt ? (at - lastAt) / 1000 : 0;
  lastAt = at;
  if (!entry) return flush();
  if (buffer && buffer.entryId !== entry.id) flush();
  if (gap > 0 && gap <= MAX_GAP_SEC) {
    buffer ??= { entryId: entry.id, samples: [] };
    buffer.samples.push([bpm, gap]);
  }
  if (entry.targetZone) {
    const maxHr = useGym.getState().prefs.maxHr ?? DEFAULT_MAX_HR;
    const dir = drift.update(bpm, entry.targetZone, maxHr, at);
    if (dir) {
      const text = driftMessage(dir, bpm, entry.targetZone, maxHr, entry.activity === 'treadmill');
      useGym.setState({ toast: { text, at } });
      say(text);
    }
  }
}

// ---------- treadmill programs ----------

// Fixed ids, so scheduling again (e.g. after a relaunch) replaces cues rather than doubling them.
const cueId = (i: number) => `program-cue-${i}`;
const MAX_CUES = 40;

async function scheduleCues(programId: string, startedAt: number) {
  const p = PROGRAMS.find((x) => x.id === programId);
  if (!p || Platform.OS === 'web') return;
  await Notifications.requestPermissionsAsync().catch(() => null);
  const prefs = useGym.getState().prefs;
  const cues = [...p.steps.slice(1).map((s, i) => ({ at: s.startMin, body: cueText(s, prefs, p.steps[i]) })), { at: programLength(p), body: 'Program done. Nice work.' }];
  for (const [i, c] of cues.slice(0, MAX_CUES).entries()) {
    const seconds = Math.round((startedAt + c.at * 60_000 - Date.now()) / 1000);
    if (seconds < 1) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: cueId(i),
      content: { title: p.name, body: c.body, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds },
    }).catch(() => null);
  }
  // Stopped while we were scheduling.
  if (useGym.getState().program?.startedAt !== startedAt) cancelCues();
}

function cancelCues() {
  if (Platform.OS === 'web') return;
  for (let i = 0; i < MAX_CUES; i++) Notifications.cancelScheduledNotificationAsync(cueId(i)).catch(() => {});
}

/** Log every program step that has started, and finish the treadmill when it's over. */
export function advanceProgram(now = Date.now()) {
  const store = useGym.getState();
  const run = store.program;
  if (!run) return;
  const p = PROGRAMS.find((x) => x.id === run.id);
  const treadmill = runningCardio();
  // The user finished the treadmill or the workout themselves.
  if (!p || !treadmill || treadmill.activity !== 'treadmill') return store.stopProgram();
  const elapsed = (now - run.startedAt) / 60000;
  const { index } = stepAt(p, elapsed);
  const upTo = index < 0 ? p.steps.length : index + 1;
  for (let i = run.applied + 1; i < upTo; i++) {
    const s = p.steps[i];
    store.dispatch({ type: 'cardio_update', activity: 'treadmill', atMin: run.offsetMin + s.startMin, speed: s.speedKmh, speedUnit: 'km/h', incline: s.incline }, now);
    // Announce only a change that's just happened, not ones caught up on after the app was in the background.
    if (elapsed - s.startMin < 0.2 && AppState.currentState === 'active') say(cueText(s, store.prefs, p.steps[i - 1]));
  }
  if (index < 0) {
    store.dispatch({ type: 'cardio_update', activity: 'treadmill', atMin: run.offsetMin + programLength(p), finished: true }, now);
    store.stopProgram();
    if (AppState.currentState === 'active') say('Program done. Nice work.');
  } else if (upTo - 1 > run.applied) {
    useGym.setState({ program: { ...run, applied: upTo - 1 } });
  }
}

/** Record strap readings into cardio zones and run treadmill programs. Call once at startup. */
export function initCardioLive() {
  useHeartRate.subscribe((s, prev) => {
    if (s.bpm != null && s.at !== prev.at) onReading(s.bpm, s.at);
    if (s.status !== 'connected' && prev.status === 'connected') flush();
  });
  setInterval(flush, FLUSH_MS);
  setInterval(() => advanceProgram(), 1000);
  useGym.subscribe((s, prev) => {
    if (s.program?.startedAt === prev.program?.startedAt) return;
    cancelCues();
    if (s.program) scheduleCues(s.program.id, s.program.startedAt);
  });
  // A finished workout ends any program and banks the last heart-rate readings.
  useGym.subscribe((s, prev) => {
    if (s.activeSessionId !== prev.activeSessionId) flush();
  });
}
