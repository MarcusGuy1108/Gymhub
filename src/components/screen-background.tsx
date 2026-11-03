import { useMemo } from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { backgroundCss } from '@/lib/backgrounds';
import { useGym } from '@/store/gym';

// A new random design each launch; stable while the app is open.
const SEED = Math.floor(Math.random() * 2 ** 31);

/**
 * Screen fill plus the decorative gradient, for a screen's root ScrollView `style`.
 * On a ScrollView it paints the non-scrolling frame, so the design stays put while content scrolls.
 */
export function useScreenBackground(): ViewStyle {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const style = useGym((s) => s.background);
  return useMemo(() => {
    const css = backgroundCss(style, [theme.accent, theme.cardio, theme.heat1, theme.success], SEED, dark ? 1.5 : 1);
    if (!css) return { backgroundColor: theme.background };
    // Native draws CSS gradients via experimental_backgroundImage; the web build takes plain CSS.
    const image = Platform.OS === 'web' ? { backgroundImage: css } : { experimental_backgroundImage: css };
    return { backgroundColor: theme.background, ...image } as ViewStyle;
  }, [style, theme, dark]);
}
