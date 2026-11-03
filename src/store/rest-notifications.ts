import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { useGym } from './gym';

let scheduled: string | null = null;
let asked = false;

async function reschedule(rest: { until: number; exercise: string } | null) {
  if (scheduled) {
    Notifications.cancelScheduledNotificationAsync(scheduled).catch(() => {});
    scheduled = null;
  }
  const seconds = rest ? Math.round((rest.until - Date.now()) / 1000) : 0;
  if (!rest || seconds < 1) return;
  if (!asked) {
    asked = true;
    await Notifications.requestPermissionsAsync().catch(() => null);
  }
  // A newer rest may have started while we waited for permission.
  if (useGym.getState().rest !== rest) return;
  scheduled = await Notifications.scheduleNotificationAsync({
    content: { title: 'Rest over', body: `Time for your next set of ${rest.exercise}.`, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds },
  }).catch(() => null);
}

/** Alert when a rest ends, even with the phone locked. Call once at startup. */
export function initRestNotifications() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  useGym.subscribe((s, prev) => {
    if (s.rest !== prev.rest) reschedule(s.rest);
  });
}
