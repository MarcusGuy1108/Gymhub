import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useGym } from '@/store/gym';

import { ThemedText } from './themed-text';
import { Icon } from './ui';

/** Top-of-screen celebration for new PBs; tap or wait 5 s to dismiss. */
export function Toast() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useGym((s) => s.toast);
  const clear = useGym((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const t = setTimeout(clear, 5000);
    return () => clearTimeout(t);
  }, [toast, clear]);

  if (!toast) return null;
  return (
    <Pressable
      onPress={clear}
      accessibilityRole="alert"
      style={[styles.toast, { top: insets.top + Spacing.two, backgroundColor: theme.accent, shadowColor: '#000' }]}>
      <Icon name={{ ios: 'trophy.fill', web: 'emoji_events', android: 'emoji_events' }} size={22} color="accentText" />
      <ThemedText type="smallBold" themeColor="accentText" style={styles.text}>
        {toast.text}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flex: 1 },
});
