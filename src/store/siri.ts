import { removePendingInvocationAsync, useAppIntents, type AppIntentInvocation } from 'expo-app-intents';
import { router } from 'expo-router';

import { sendToCoach } from '@/coach';

// Delivery is at-least-once, so remember what we've already handed to the coach.
const handled = new Set<string>();

async function handle(inv: AppIntentInvocation) {
  if (handled.has(inv.id)) return;
  handled.add(inv.id);
  const text = typeof inv.params.text === 'string' ? inv.params.text.trim() : '';
  if (inv.name === 'logToCoach' && text) {
    router.navigate('/');
    await sendToCoach(text);
  }
  await removePendingInvocationAsync(inv.id).catch(() => {});
}

/** "Hey Siri, log a set in GymHub" → the answer goes to the coach as if typed. */
export function useSiriIntents() {
  useAppIntents(async (pending, next) => {
    for (const inv of next ? [next] : pending) await handle(inv);
  });
}
