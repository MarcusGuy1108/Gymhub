import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { BackgroundStyle } from '@/lib/backgrounds';
import { applyFoodAction } from '@/lib/food-log';
import { genericFoods } from '@/lib/generic-foods';
import { logTime, portionOf, startOfDay, type FoodItem, type FoodLogEntry, type MealSlot, type Portion } from '@/lib/food';
import { uid } from '@/lib/id';
import { PROGRAMS } from '@/lib/programs';
import { weeklyWeightChange, weightTrend, type WeighIn } from '@/lib/progress';
import { toKg } from '@/lib/units';
import { supersetNext, type Routine } from '@/lib/routines';
import { DEFAULT_MAX_HR, addHeartRate } from '@/lib/zones';
import type { Prefs, Session, SetKind, WorkoutState } from '@/lib/types';
import {
  activeSession,
  applyAction,
  deleteEntry,
  deleteSession,
  deleteSet,
  renameSession,
  setSessionTimes,
  setSuperset,
  setSetKind,
  type ApplyResult,
  type CoachAction,
  type LogChip,
} from '@/lib/workout';

import { liveHeartRate } from './heart-rate';

export type ModelId = 'apple' | 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';

export const MODELS: { id: ModelId; label: string; blurb: string }[] = [
  { id: 'apple', label: 'Apple Intelligence', blurb: 'On-device, free and private (default)' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', blurb: 'Smartest coaching · needs an API key' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', blurb: 'Faster, cheaper' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', blurb: 'Fastest, cheapest' },
];

export interface ChatMessage {
  id: string;
  role: 'user' | 'coach' | 'divider';
  text: string;
  at: number;
  chips?: LogChip[];
  /** Who wrote a coach message: Claude, Apple's on-device model, or the built-in offline parser */
  source?: 'claude' | 'apple' | 'offline';
  error?: boolean;
}

/** Sessions as they were before one change, so it can be undone. */
interface UndoStep {
  activeSessionId: string | null;
  before: { id: string; session: Session | null }[];
  /** The diary before a food log, when that's what changed */
  foodLog?: FoodLogEntry[];
  /** Body weights before a weigh-in */
  weights?: WeighIn[];
}

export interface GymState extends WorkoutState {
  prefs: Prefs;
  model: ModelId;
  speakReplies: boolean;
  /** Stream live heart rate from a Bluetooth strap (e.g. Whoop) */
  heartRateMonitor: boolean;
  chat: ChatMessage[];
  /** Claude conversation transcript (append-only, reset per gym visit) */
  apiMessages: BetaMessageParam[];
  undoStack: UndoStep[];
  background: BackgroundStyle;
  /** Rest timer length in seconds after each set; 0 turns it off */
  restSeconds: number;
  /** When the current rest ends (ms epoch), and what it's for */
  rest: { until: number; exercise: string; superset?: boolean } | null;
  /** Short-lived celebration, e.g. a new PB */
  toast: { text: string; at: number } | null;
  /** "My foods": scanned, typed-in and custom meals, most recently used first */
  foods: FoodItem[];
  foodLog: FoodLogEntry[];
  routines: Routine[];
  /** Body weight log, oldest first */
  weights: WeighIn[];
  /** Treadmill program in progress: steps up to `applied` have been logged */
  program: { id: string; startedAt: number; offsetMin: number; applied: number } | null;

  dispatch: (action: CoachAction, now?: number) => ApplyResult;
  undo: () => string;
  deleteSet: (sessionId: string, entryId: string, setId: string) => void;
  deleteEntry: (sessionId: string, entryId: string) => void;
  deleteSession: (sessionId: string) => void;
  renameSession: (sessionId: string, title: string) => void;
  setSetKind: (sessionId: string, entryId: string, setId: string, kind: SetKind | undefined) => void;
  setSessionTimes: (sessionId: string, startedAt: number, endedAt: number | null) => void;
  /** Join an exercise to the superset of the one above it, or take it out */
  setSuperset: (sessionId: string, entryId: string, on: boolean) => void;
  saveRoutine: (routine: Omit<Routine, 'id'> & { id?: string }) => Routine;
  deleteRoutine: (id: string) => void;
  startRoutine: (routine: Routine) => void;
  /** Add strap readings ([bpm, seconds] pairs) to a cardio entry's zones and average */
  recordHeartRate: (entryId: string, samples: [number, number][]) => void;
  setTargetZone: (entryId: string, zone: number | undefined) => void;
  startProgram: (id: string, now?: number) => void;
  stopProgram: () => void;
  /** Log a weigh-in and keep prefs.bodyWeightKg at the smoothed trend */
  logWeight: (kg: number, at?: number) => void;
  deleteWeight: (at: number) => void;
  /** Merge sessions from a backup or another app; returns how many were new */
  importSessions: (incoming: Session[]) => number;
  setRestSeconds: (s: number) => void;
  setBackground: (b: BackgroundStyle) => void;
  extendRest: (seconds: number) => void;
  skipRest: () => void;
  clearToast: () => void;

  /** Add or update a food (matched by id, then barcode) and return it as saved */
  saveFood: (food: Omit<FoodItem, 'id'> & { id?: string }) => FoodItem;
  deleteFood: (id: string) => void;
  /** Log to `day` (local midnight), today if omitted */
  logFood: (food: FoodItem, servings: number, meal: MealSlot, day?: number) => void;
  updateFoodEntry: (id: string, patch: Partial<Pick<FoodLogEntry, 'servings' | 'meal'>>) => void;
  deleteFoodEntry: (id: string) => void;
  /** Merge foods and diary entries from a backup; returns how many diary entries were new */
  importFood: (foods: FoodItem[], log: FoodLogEntry[]) => number;
  /** Merge routines (by id) and weigh-ins (by time) from a backup */
  importExtras: (routines: Routine[], weights: WeighIn[]) => void;

  addChat: (msg: Omit<ChatMessage, 'id' | 'at'> & { at?: number }) => string;
  setApiMessages: (messages: BetaMessageParam[]) => void;
  newConversation: () => void;
  clearChat: () => void;

  setPrefs: (p: Partial<Prefs>) => void;
  setModel: (m: ModelId) => void;
  setSpeakReplies: (v: boolean) => void;
  setHeartRateMonitor: (v: boolean) => void;
  resetAll: () => void;
}

const DEFAULT_PREFS: Prefs = { weightUnit: 'kg', distanceUnit: 'km', bodyWeightKg: 75 };

function snapshot(prev: WorkoutState, next: WorkoutState): UndoStep | null {
  const before: UndoStep['before'] = [];
  const prevById = new Map(prev.sessions.map((s) => [s.id, s]));
  for (const s of next.sessions) {
    const old = prevById.get(s.id);
    if (old !== s) before.push({ id: s.id, session: old ?? null });
  }
  for (const s of prev.sessions) {
    if (!next.sessions.some((n) => n.id === s.id)) before.push({ id: s.id, session: s });
  }
  if (!before.length && prev.activeSessionId === next.activeSessionId) return null;
  return { activeSessionId: prev.activeSessionId, before };
}

function workout(s: GymState): WorkoutState {
  return { sessions: s.sessions, activeSessionId: s.activeSessionId };
}

export const useGym = create<GymState>()(
  persist(
    (set, get) => {
      const commit = (next: WorkoutState) => {
        const prev = workout(get());
        const step = snapshot(prev, next);
        set({
          sessions: next.sessions,
          activeSessionId: next.activeSessionId,
          undoStack: step ? [...get().undoStack, step].slice(-30) : get().undoStack,
        });
      };

      return {
        sessions: [],
        activeSessionId: null,
        prefs: DEFAULT_PREFS,
        model: 'apple',
        speakReplies: false,
        heartRateMonitor: false,
        chat: [],
        apiMessages: [],
        undoStack: [],
        restSeconds: 120,
        background: 'random',
        rest: null,
        toast: null,
        foods: [],
        foodLog: [],
        routines: [],
        weights: [],
        program: null,

        dispatch: (action, now = Date.now()) => {
          if (action.type === 'log_weight') {
            const kg = Math.round(toKg(action.weight, action.unit ?? get().prefs.weightUnit) * 10) / 10;
            if (!(kg > 20 && kg < 400)) return { state: workout(get()), ok: false, message: `${action.weight} doesn't look like a body weight.` };
            const s = get();
            set({ undoStack: [...s.undoStack, { activeSessionId: s.activeSessionId, before: [], weights: s.weights }].slice(-30) });
            get().logWeight(kg, now);
            const change = weeklyWeightChange(get().weights, now);
            const trend = get().prefs.bodyWeightKg;
            const shown = `${action.weight} ${action.unit ?? s.prefs.weightUnit}`;
            return {
              state: workout(get()),
              ok: true,
              message: `Logged body weight ${shown}. Trend ${trend} kg${change != null ? `, ${change >= 0 ? '+' : ''}${change} kg over the last week` : ''}.`,
              chip: { kind: 'weight', text: `Body weight · ${shown}` },
            };
          }
          if (action.type === 'log_food') {
            const s = get();
            const r = applyFoodAction(s, action, { now, prefs: s.prefs, generic: genericFoods() });
            if (r.ok) {
              const step: UndoStep = { activeSessionId: s.activeSessionId, before: [], foodLog: s.foodLog };
              set({ foodLog: r.foodLog, foods: r.foods, undoStack: [...s.undoStack, step].slice(-30) });
            }
            return { state: workout(s), ok: r.ok, message: r.message, chip: r.chip };
          }
          // Stamp the strap's live reading onto cardio updates that don't carry one.
          const bpm = liveHeartRate(now);
          if (bpm && action.type === 'cardio_update' && action.heartRate == null) action = { ...action, heartRate: bpm };
          const result = applyAction(workout(get()), action, { now, prefs: get().prefs });
          if (!result.ok) return result;
          commit(result.state);
          if (result.highlight) set({ toast: { text: result.highlight, at: now } });
          if (action.type === 'log_sets' && get().restSeconds > 0 && action.sets.some((s) => s.kind !== 'warmup')) {
            const session = activeSession(get());
            // Mid-superset there's no rest: go straight to the next exercise.
            const next = session && supersetNext(session, action.exercise);
            set({ rest: next ? { until: now, exercise: next, superset: true } : { until: now + get().restSeconds * 1000, exercise: action.exercise } });
          }
          return result;
        },

        undo: () => {
          const step = get().undoStack.at(-1);
          if (!step) return 'Nothing to undo.';
          if (step.weights) {
            const latest = weightTrend(step.weights).at(-1);
            set({ weights: step.weights, undoStack: get().undoStack.slice(0, -1), ...(latest ? { prefs: { ...get().prefs, bodyWeightKg: latest.trend } } : {}) });
            return 'Undone: removed that weigh-in.';
          }
          if (step.foodLog) {
            set({ foodLog: step.foodLog, undoStack: get().undoStack.slice(0, -1) });
            return 'Undone: took that food back off the diary.';
          }
          let sessions = [...get().sessions];
          for (const { id, session } of step.before) {
            const idx = sessions.findIndex((s) => s.id === id);
            if (session == null) sessions = sessions.filter((s) => s.id !== id);
            else if (idx >= 0) sessions[idx] = session;
            else sessions = [session, ...sessions];
          }
          sessions.sort((a, b) => b.startedAt - a.startedAt);
          set({ sessions, activeSessionId: step.activeSessionId, undoStack: get().undoStack.slice(0, -1) });
          const active = activeSession({ sessions, activeSessionId: step.activeSessionId });
          return active ? `Undone. Current session "${active.title}" has ${active.entries.length} entr${active.entries.length === 1 ? 'y' : 'ies'}.` : 'Undone.';
        },

        deleteSet: (sessionId, entryId, setId) => commit(deleteSet(workout(get()), sessionId, entryId, setId)),
        deleteEntry: (sessionId, entryId) => commit(deleteEntry(workout(get()), sessionId, entryId)),
        deleteSession: (sessionId) => commit(deleteSession(workout(get()), sessionId)),
        renameSession: (sessionId, title) => commit(renameSession(workout(get()), sessionId, title)),
        setSetKind: (sessionId, entryId, setId, kind) => commit(setSetKind(workout(get()), sessionId, entryId, setId, kind)),
        setSessionTimes: (sessionId, startedAt, endedAt) => commit(setSessionTimes(workout(get()), sessionId, startedAt, endedAt)),
        setSuperset: (sessionId, entryId, on) => commit(setSuperset(workout(get()), sessionId, entryId, on)),
        saveRoutine: (routine) => {
          const saved: Routine = { ...routine, id: routine.id ?? uid() };
          set({ routines: [saved, ...get().routines.filter((r) => r.id !== saved.id)] });
          return saved;
        },
        deleteRoutine: (id) => set({ routines: get().routines.filter((r) => r.id !== id) }),
        recordHeartRate: (entryId, samples) => {
          const maxHr = get().prefs.maxHr ?? DEFAULT_MAX_HR;
          set({
            sessions: get().sessions.map((s) =>
              s.entries.some((e) => e.id === entryId)
                ? {
                    ...s,
                    entries: s.entries.map((e) => (e.id === entryId && e.kind === 'cardio' ? samples.reduce((x, [bpm, sec]) => addHeartRate(x, bpm, sec, maxHr), e) : e)),
                  }
                : s,
            ),
          });
        },
        setTargetZone: (entryId, zone) =>
          set({
            sessions: get().sessions.map((s) => ({
              ...s,
              entries: s.entries.map((e) => (e.id === entryId && e.kind === 'cardio' ? { ...e, targetZone: zone } : e)),
            })),
          }),
        startProgram: (id, now = Date.now()) => {
          const p = PROGRAMS.find((x) => x.id === id);
          if (!p) return;
          // Joining a treadmill that's already running: program time starts from where it is now.
          const running = activeSession(get())?.entries.find((e) => e.kind === 'cardio' && e.activity === 'treadmill' && !e.finished);
          const offsetMin = running && running.kind === 'cardio' ? Math.round((running.lastAtMin + (now - running.lastAtTime) / 60000) * 10) / 10 : 0;
          const first = p.steps[0];
          const r = get().dispatch({ type: 'cardio_update', activity: 'treadmill', atMin: offsetMin, speed: first.speedKmh, speedUnit: 'km/h', incline: first.incline }, now);
          if (!r.ok) return;
          const entry = activeSession(get())?.entries.find((e) => e.kind === 'cardio' && e.activity === 'treadmill' && !e.finished);
          if (entry && p.targetZone) get().setTargetZone(entry.id, p.targetZone);
          set({ program: { id, startedAt: now, offsetMin, applied: 0 } });
        },
        stopProgram: () => set({ program: null }),
        logWeight: (kg, at = Date.now()) => {
          const weights = [...get().weights, { at, kg }].sort((a, b) => a.at - b.at);
          set({ weights, prefs: { ...get().prefs, bodyWeightKg: weightTrend(weights).at(-1)!.trend } });
        },
        deleteWeight: (at) => {
          const weights = get().weights.filter((w) => w.at !== at);
          const latest = weightTrend(weights).at(-1);
          set({ weights, ...(latest ? { prefs: { ...get().prefs, bodyWeightKg: latest.trend } } : {}) });
        },
        startRoutine: (routine) => {
          get().dispatch({ type: 'start_session', title: routine.name, plan: routine.exercises });
          set({ routines: get().routines.map((r) => (r.id === routine.id ? { ...r, usedAt: Date.now() } : r)) });
        },
        importSessions: (incoming) => {
          const existing = get().sessions;
          // Skip anything already here: same id, or same title starting within a minute.
          const fresh = incoming.filter(
            (n) => !existing.some((e) => e.id === n.id || (e.title === n.title && Math.abs(e.startedAt - n.startedAt) < 60_000)),
          );
          const finished = fresh.map((s) => (s.endedAt == null ? { ...s, endedAt: s.startedAt } : s));
          if (finished.length) commit({ ...workout(get()), sessions: [...existing, ...finished].sort((a, b) => b.startedAt - a.startedAt) });
          return finished.length;
        },
        setRestSeconds: (restSeconds) => set({ restSeconds, ...(restSeconds === 0 ? { rest: null } : {}) }),
        extendRest: (seconds) => {
          const r = get().rest;
          if (r) set({ rest: { ...r, until: Math.max(r.until, Date.now()) + seconds * 1000 } });
        },
        skipRest: () => set({ rest: null }),
        setBackground: (background) => set({ background }),
        clearToast: () => set({ toast: null }),

        saveFood: (food) => {
          const foods = get().foods;
          const existing = foods.find((f) => (food.id && f.id === food.id) || (food.barcode && f.barcode === food.barcode));
          const saved: FoodItem = { ...food, id: existing?.id ?? food.id ?? uid() };
          set({ foods: [saved, ...foods.filter((f) => f.id !== saved.id)] });
          return saved;
        },
        deleteFood: (id) => set({ foods: get().foods.filter((f) => f.id !== id) }),
        logFood: (food, servings, meal, day) => {
          const now = Date.now();
          const portion: Portion = portionOf(food, servings);
          set({
            foodLog: [...get().foodLog, { ...portion, id: uid(), at: logTime(day ?? startOfDay(now), meal, now), meal, itemId: food.id }],
            foods: get().foods.map((f) => (f.id === food.id ? { ...f, usedAt: now } : f)),
          });
        },
        updateFoodEntry: (id, patch) => set({ foodLog: get().foodLog.map((e) => (e.id === id ? { ...e, ...patch } : e)) }),
        deleteFoodEntry: (id) => set({ foodLog: get().foodLog.filter((e) => e.id !== id) }),
        importFood: (foods, log) => {
          const haveFood = new Set(get().foods.map((f) => f.id));
          const haveLog = new Set(get().foodLog.map((e) => e.id));
          const freshLog = log.filter((e) => !haveLog.has(e.id));
          set({ foods: [...get().foods, ...foods.filter((f) => !haveFood.has(f.id))], foodLog: [...get().foodLog, ...freshLog] });
          return freshLog.length;
        },

        importExtras: (routines, weights) => {
          const haveRoutine = new Set(get().routines.map((r) => r.id));
          const haveWeight = new Set(get().weights.map((w) => w.at));
          const merged = [...get().weights, ...weights.filter((w) => !haveWeight.has(w.at))].sort((a, b) => a.at - b.at);
          set({ routines: [...get().routines, ...routines.filter((r) => !haveRoutine.has(r.id))], weights: merged });
        },

        addChat: (msg) => {
          const id = uid();
          set({ chat: [...get().chat, { ...msg, id, at: msg.at ?? Date.now() }].slice(-300) });
          return id;
        },
        setApiMessages: (apiMessages) => set({ apiMessages }),
        newConversation: () => {
          const chat = get().chat;
          const needsDivider = chat.length > 0 && chat[chat.length - 1].role !== 'divider';
          set({
            apiMessages: [],
            chat: needsDivider ? [...chat, { id: uid(), role: 'divider', text: 'New conversation', at: Date.now() }] : chat,
          });
        },
        clearChat: () => set({ chat: [], apiMessages: [] }),

        setPrefs: (p) => set({ prefs: { ...get().prefs, ...p } }),
        setModel: (model) => set({ model }),
        setSpeakReplies: (speakReplies) => set({ speakReplies }),
        setHeartRateMonitor: (heartRateMonitor) => set({ heartRateMonitor }),
        resetAll: () =>
          set({ sessions: [], activeSessionId: null, chat: [], apiMessages: [], undoStack: [], prefs: DEFAULT_PREFS, foods: [], foodLog: [], routines: [], weights: [], program: null }),
      };
    },
    {
      name: 'gymhub',
      version: 2,
      // v1 defaulted to Claude; Apple's on-device model is the default from v2.
      migrate: (state, version) => (version < 2 ? { ...(state as object), model: 'apple' } : state) as GymState,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        sessions: s.sessions,
        activeSessionId: s.activeSessionId,
        prefs: s.prefs,
        model: s.model,
        speakReplies: s.speakReplies,
        heartRateMonitor: s.heartRateMonitor,
        restSeconds: s.restSeconds,
        background: s.background,
        foods: s.foods,
        foodLog: s.foodLog,
        routines: s.routines,
        weights: s.weights,
        program: s.program,
        chat: s.chat,
        apiMessages: s.apiMessages,
      }),
    },
  ),
);

export function useActiveSession(): Session | undefined {
  return useGym((s) => activeSession(s));
}
