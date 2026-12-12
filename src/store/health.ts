import {
  getMostRecentQuantitySample,
  isHealthDataAvailable,
  requestAuthorization,
  saveQuantitySample,
  saveWorkoutSample,
} from '@kingstinct/react-native-healthkit';
import { AppState, Platform } from 'react-native';

import { entryTotal } from '@/lib/food';
import { healthWorkout, newlyAdded } from '@/lib/health';

import { useGym } from './gym';

const SHARE = [
  'HKWorkoutTypeIdentifier',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierDietaryEnergyConsumed',
  'HKQuantityTypeIdentifierDietaryProtein',
  'HKQuantityTypeIdentifierDietaryCarbohydrates',
  'HKQuantityTypeIdentifierDietaryFatTotal',
  'HKQuantityTypeIdentifierBodyMass',
] as const;

const on = () => Platform.OS === 'ios' && !!useGym.getState().prefs.appleHealth;
const quiet = (p: Promise<unknown>) => p.catch(() => {});
// Weigh-ins we just read from Health, so they aren't written straight back.
const fromHealth = new Set<number>();

/** Ask for Apple Health access. Resolves false, with a reason, when this install can't use Health. */
export async function enableHealth(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS !== 'ios' || !isHealthDataAvailable()) return { ok: false, error: 'Apple Health isn’t available on this device.' };
  try {
    await requestAuthorization({ toShare: SHARE, toRead: ['HKQuantityTypeIdentifierBodyMass'] });
  } catch (err) {
    // Usually a signing profile without the HealthKit capability.
    return { ok: false, error: `Apple Health refused: ${(err as Error)?.message ?? err}. Your signing certificate’s profile needs the HealthKit capability.` };
  }
  useGym.getState().setPrefs({ appleHealth: true });
  pullWeight();
  return { ok: true };
}

/** Bring in a newer weigh-in from Health (a smart scale, say). Our own writes match our times, so they're skipped. */
async function pullWeight() {
  if (!on()) return;
  const sample = await getMostRecentQuantitySample('HKQuantityTypeIdentifierBodyMass', 'kg').catch(() => undefined);
  if (!sample) return;
  const at = new Date(sample.endDate).getTime();
  const { weights, logWeight } = useGym.getState();
  if (weights.some((w) => Math.abs(w.at - at) < 60_000) || at <= (weights.at(-1)?.at ?? 0)) return;
  if (sample.quantity < 20 || sample.quantity > 400) return;
  fromHealth.add(at);
  logWeight(Math.round(sample.quantity * 10) / 10, at);
}

/** Mirror new logs into Apple Health while the toggle is on. Call once at startup. */
export function initHealth() {
  if (Platform.OS !== 'ios') return;
  const start = () => {
    pullWeight();
    AppState.addEventListener('change', (state) => state === 'active' && pullWeight());
    useGym.subscribe((s, prev) => {
      if (!on()) return;
      // A session that just finished.
      if (s.sessions !== prev.sessions) {
        const was = new Map(prev.sessions.map((x) => [x.id, x.endedAt]));
        for (const x of s.sessions) {
          if (x.endedAt == null || was.get(x.id) !== null) continue;
          const w = healthWorkout(x, s.prefs.bodyWeightKg);
          if (w) quiet(saveWorkoutSample(w.activityType, [], w.start, w.end, { energyBurned: w.energy, distance: w.distance }));
        }
      }
      for (const e of newlyAdded(prev.foodLog, s.foodLog, (x) => x.id, 10)) {
        const t = entryTotal(e);
        const when = new Date(e.at);
        const meta = { HKFoodType: e.name };
        quiet(saveQuantitySample('HKQuantityTypeIdentifierDietaryEnergyConsumed', 'kcal', t.kcal, when, when, meta));
        if (t.protein) quiet(saveQuantitySample('HKQuantityTypeIdentifierDietaryProtein', 'g', t.protein, when, when, meta));
        if (t.carbs) quiet(saveQuantitySample('HKQuantityTypeIdentifierDietaryCarbohydrates', 'g', t.carbs, when, when, meta));
        if (t.fat) quiet(saveQuantitySample('HKQuantityTypeIdentifierDietaryFatTotal', 'g', t.fat, when, when, meta));
      }
      for (const w of newlyAdded(prev.weights, s.weights, (x) => x.at, 3)) {
        if (fromHealth.has(w.at)) continue;
        const when = new Date(w.at);
        quiet(saveQuantitySample('HKQuantityTypeIdentifierBodyMass', 'kg', w.kg, when, when));
      }
    });
  };
  if (useGym.persist.hasHydrated()) start();
  else useGym.persist.onFinishHydration(start);
}
