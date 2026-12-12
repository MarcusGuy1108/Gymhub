import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { formatMinutes } from '@/lib/format';
import { useGym } from '@/store/gym';

import { ThemedText } from './themed-text';
import { Button, Icon } from './ui';

/** Seconds left on the rest timer (0 when resting is over), re-rendering each second. */
export function useRestLeft(): { left: number; exercise?: string } {
  const rest = useGym((s) => s.rest);
  const now = useNow(!!rest);
  return { left: rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0, exercise: rest?.exercise };
}

export function RestTimer() {
  const theme = useTheme();
  const rest = useGym((s) => s.rest);
  const extend = useGym((s) => s.extendRest);
  const skip = useGym((s) => s.skipRest);
  const { left, exercise } = useRestLeft();
  const buzzed = useRef<number | null>(null);

  useEffect(() => {
    if (!rest || left > 0 || buzzed.current === rest.until) return;
    buzzed.current = rest.until;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [rest, left]);

  if (!rest) return null;
  const done = left === 0;
  return (
    <View style={[styles.box, { backgroundColor: done ? theme.accent : theme.accentSoft }]} accessibilityLiveRegion="polite">
      <Icon name={{ ios: 'timer', web: 'timer', android: 'timer' }} size={22} color={done ? 'accentText' : 'accent'} />
      <View style={styles.flex}>
        <ThemedText type="stat" themeColor={done ? 'accentText' : 'text'}>
          {done ? 'Go!' : formatMinutes(left / 60)}
        </ThemedText>
        <ThemedText type="caption" themeColor={done ? 'accentText' : 'textSecondary'} numberOfLines={1}>
          {rest.superset ? `Superset: straight on to ${exercise}` : done ? `Rest over — next set of ${exercise}` : `Rest · next: ${exercise}`}
        </ThemedText>
      </View>
      {done ? null : <Button title="+30s" kind="secondary" compact onPress={() => extend(30)} />}
      <Button title={done ? 'OK' : 'Skip'} kind={done ? 'secondary' : 'ghost'} compact onPress={skip} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.medium, padding: Spacing.three },
});
