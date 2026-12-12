import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { formatMinutes } from '@/lib/format';
import { PROGRAMS, cueText, programLength, stepAt } from '@/lib/programs';
import { useGym } from '@/store/gym';

import { ThemedText } from './themed-text';
import { Button, Card, Chip, SectionHeader, confirm } from './ui';

/** The running treadmill program, or a list to start one from. */
export function TreadmillPrograms() {
  const theme = useTheme();
  const run = useGym((s) => s.program);
  const prefs = useGym((s) => s.prefs);
  const start = useGym((s) => s.startProgram);
  const stop = useGym((s) => s.stopProgram);
  const now = useNow(!!run);
  const p = run && PROGRAMS.find((x) => x.id === run.id);

  if (!run || !p) {
    return (
      <>
        <SectionHeader title="Treadmill programs" />
        <View style={styles.chips}>
          {PROGRAMS.map((x) => (
            <Chip
              key={x.id}
              label={x.name}
              tone="cardio"
              onPress={() => confirm(`Start ${x.name}?`, `${x.blurb}. GymHub calls out each change and logs it for you.`, () => start(x.id), 'Start')}
            />
          ))}
        </View>
      </>
    );
  }

  const elapsed = (now - run.startedAt) / 60000;
  const { index, leftSec } = stepAt(p, elapsed);
  const step = p.steps[Math.max(0, index)];
  const next = index >= 0 ? p.steps[index + 1] : undefined;
  const total = programLength(p);
  return (
    <Card style={{ backgroundColor: theme.cardioSoft }}>
      <View style={styles.row}>
        <ThemedText type="heading" themeColor="cardio" style={styles.flex}>
          {p.name}
        </ThemedText>
        <ThemedText type="stat" themeColor="cardio">
          {formatMinutes(leftSec / 60)}
        </ThemedText>
      </View>
      <ThemedText type="smallBold">Now · {cueText(step, prefs)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {next ? `Next · ${cueText(next, prefs, step)}` : 'Last step.'}
      </ThemedText>
      <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View style={[styles.fill, { width: `${Math.min(100, (elapsed / total) * 100)}%`, backgroundColor: theme.cardio }]} />
      </View>
      <View style={styles.row}>
        <ThemedText type="caption" themeColor="textSecondary" style={styles.flex}>
          {formatMinutes(elapsed)} of {formatMinutes(total)}
        </ThemedText>
        <Button title="Stop program" kind="ghost" compact onPress={() => confirm('Stop the program?', 'The treadmill keeps running in your log; finish it from its card.', stop, 'Stop')} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  track: { height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
