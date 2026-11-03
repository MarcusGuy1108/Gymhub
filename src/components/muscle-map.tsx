import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';

import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MUSCLE_LABELS, MUSCLES, WEEKLY_TARGET, type Muscle, type MuscleSets } from '@/lib/muscles';

import { ThemedText } from './themed-text';

// Bins for the sequential ramp: 1–4, 5–9, 10–20 (target), 20+.
const BINS: { min: number; color: ThemeColor; label: string }[] = [
  { min: 20.5, color: 'heat4', label: '20+' },
  { min: 9.5, color: 'heat3', label: '10–20' },
  { min: 4.5, color: 'heat2', label: '5–9' },
  { min: 0.25, color: 'heat1', label: '1–4' },
];

const FONT = Platform.select({ web: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', default: undefined });

type Shape = { m?: Muscle; kind: 'rect' | 'circle'; x: number; y: number; w?: number; h?: number; r?: number };

const LIMBS: Shape[] = [
  { kind: 'circle', x: 50, y: 18, r: 12 },
  { kind: 'rect', x: 45, y: 29, w: 10, h: 8 },
  { kind: 'rect', x: 15, y: 78, w: 9, h: 24 },
  { kind: 'rect', x: 76, y: 78, w: 9, h: 24 },
];
const FRONT: Shape[] = [
  ...LIMBS,
  { m: 'shoulders', kind: 'circle', x: 30, y: 46, r: 9 },
  { m: 'shoulders', kind: 'circle', x: 70, y: 46, r: 9 },
  { m: 'chest', kind: 'rect', x: 37, y: 40, w: 12.5, h: 20 },
  { m: 'chest', kind: 'rect', x: 50.5, y: 40, w: 12.5, h: 20 },
  { m: 'biceps', kind: 'rect', x: 18, y: 55, w: 9, h: 21 },
  { m: 'biceps', kind: 'rect', x: 73, y: 55, w: 9, h: 21 },
  { m: 'core', kind: 'rect', x: 39, y: 62, w: 22, h: 34 },
  { m: 'quads', kind: 'rect', x: 37, y: 100, w: 12.5, h: 44 },
  { m: 'quads', kind: 'rect', x: 50.5, y: 100, w: 12.5, h: 44 },
  { m: 'calves', kind: 'rect', x: 38, y: 148, w: 10.5, h: 40 },
  { m: 'calves', kind: 'rect', x: 51.5, y: 148, w: 10.5, h: 40 },
];
const BACK: Shape[] = [
  ...LIMBS,
  { m: 'shoulders', kind: 'circle', x: 30, y: 46, r: 9 },
  { m: 'shoulders', kind: 'circle', x: 70, y: 46, r: 9 },
  { m: 'back', kind: 'rect', x: 36, y: 40, w: 28, h: 48 },
  { m: 'triceps', kind: 'rect', x: 18, y: 55, w: 9, h: 21 },
  { m: 'triceps', kind: 'rect', x: 73, y: 55, w: 9, h: 21 },
  { m: 'glutes', kind: 'rect', x: 37, y: 90, w: 26, h: 18 },
  { m: 'hamstrings', kind: 'rect', x: 37, y: 110, w: 12.5, h: 34 },
  { m: 'hamstrings', kind: 'rect', x: 50.5, y: 110, w: 12.5, h: 34 },
  { m: 'calves', kind: 'rect', x: 38, y: 148, w: 10.5, h: 40 },
  { m: 'calves', kind: 'rect', x: 51.5, y: 148, w: 10.5, h: 40 },
];

function binFor(sets: number) {
  return BINS.find((b) => sets >= b.min);
}

function Figure({ shapes, sets, label }: { shapes: Shape[]; sets: MuscleSets; label: string }) {
  const theme = useTheme();
  const fill = (m?: Muscle) => {
    const bin = m ? binFor(sets[m]) : undefined;
    return bin ? theme[bin.color] : theme.grid;
  };
  return (
    <Svg width={110} height={222} viewBox="0 0 100 202">
      {shapes.map((s, i) =>
        s.kind === 'circle' ? (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={fill(s.m)} stroke={theme.card} strokeWidth={1.5} />
        ) : (
          <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={4} fill={fill(s.m)} stroke={theme.card} strokeWidth={1.5} />
        ),
      )}
      <SvgText x={50} y={200} fontSize={10} fontFamily={FONT} fill={theme.textSecondary} textAnchor="middle">
        {label}
      </SvgText>
    </Svg>
  );
}

/**
 * Front and back body figures shaded by hard sets per muscle, with the
 * exact numbers listed beside them so nothing relies on colour alone.
 */
export function MuscleMap({ sets, weekly }: { sets: MuscleSets; weekly?: boolean }) {
  const theme = useTheme();
  const summary = MUSCLES.filter((m) => sets[m] > 0)
    .map((m) => `${MUSCLE_LABELS[m]} ${Math.round(sets[m])}`)
    .join(', ');
  return (
    <View>
      <View style={styles.figures} accessible accessibilityLabel={`Hard sets per muscle: ${summary || 'none yet'}`}>
        <Figure shapes={FRONT} sets={sets} label="Front" />
        <Figure shapes={BACK} sets={sets} label="Back" />
      </View>
      <View style={styles.legend}>
        <ThemedText type="caption" themeColor="textSecondary">
          Sets:
        </ThemedText>
        {[...BINS].reverse().map((b) => (
          <View key={b.label} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: theme[b.color] }]} />
            <ThemedText type="caption" themeColor="textSecondary">
              {b.label}
            </ThemedText>
          </View>
        ))}
      </View>
      <View style={styles.list}>
        {MUSCLES.map((m) => {
          const n = Math.round(sets[m]);
          const flag = weekly && n > WEEKLY_TARGET.high ? ' · high' : weekly && n > 0 && n < WEEKLY_TARGET.low ? ' · low' : '';
          return (
            <View key={m} style={styles.row}>
              <View style={[styles.swatch, { backgroundColor: binFor(sets[m]) ? theme[binFor(sets[m])!.color] : theme.grid }]} />
              <ThemedText type="small" style={styles.flex}>
                {MUSCLE_LABELS[m]}
              </ThemedText>
              <ThemedText type="smallBold" themeColor={flag ? 'accent' : 'text'} numberOfLines={1}>
                {n}
                {flag}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  figures: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.three },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, marginTop: Spacing.one },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  list: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: 4, marginTop: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '46%' },
});
