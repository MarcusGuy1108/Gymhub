import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { formatDate, formatNumber } from '@/lib/format';
import { weeklyWeightChange, weightTrend } from '@/lib/progress';
import { convertWeight } from '@/lib/units';
import { useGym } from '@/store/gym';

import { ThemedText } from './themed-text';
import { TrendChart } from './trend-chart';
import { Button, Card, Field, SectionHeader, confirm } from './ui';

/** Log a weigh-in and see the smoothed trend. */
export function BodyWeightCard() {
  const weights = useGym((s) => s.weights);
  const unit = useGym((s) => s.prefs.weightUnit);
  const logWeight = useGym((s) => s.logWeight);
  const deleteWeight = useGym((s) => s.deleteWeight);
  const [draft, setDraft] = useState('');
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const latest = trend.at(-1);
  const change = useMemo(() => (latest ? weeklyWeightChange(weights, latest.at) : undefined), [weights, latest]);
  const show = (kg: number) => formatNumber(convertWeight(kg, 'kg', unit));

  const log = () => {
    const v = parseFloat(draft.replace(',', '.'));
    const kg = convertWeight(v, unit, 'kg');
    if (!(kg > 20 && kg < 400)) return;
    logWeight(Math.round(kg * 10) / 10);
    setDraft('');
  };

  const recent = trend.slice(-60);
  return (
    <>
      <SectionHeader title="Body weight" />
      <Card>
        {latest ? (
          <ThemedText type="small" themeColor="textSecondary">
            Trend {show(latest.trend)} {unit}
            {change != null ? ` · ${change >= 0 ? '+' : ''}${show(change)} ${unit} this week` : ''} · last weigh-in {show(latest.kg)} {unit}, {formatDate(latest.at)}
          </ThemedText>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Weigh in a few mornings a week. The trend smooths out day-to-day swings, and keeps calorie estimates up to date. You can also tell the coach “weighed 82.4”.
          </ThemedText>
        )}
        <View style={styles.row}>
          <Field label={`Weight (${unit})`} value={draft} onChangeText={setDraft} keyboardType="decimal-pad" placeholder={latest ? show(latest.kg) : unit === 'kg' ? '80' : '176'} containerStyle={styles.flex} onSubmitEditing={log} />
          <Button title="Log" compact onPress={log} disabled={!draft.trim()} style={styles.btn} />
        </View>
        {recent.length >= 2 ? (
          <TrendChart points={recent.map((p) => ({ x: p.at, y: Number(show(p.trend)), detail: `${formatDate(p.at)}: trend ${show(p.trend)}, scale ${show(p.kg)} ${unit}` }))} unit={unit} />
        ) : null}
        {latest ? (
          <Button
            title="Remove last weigh-in"
            kind="ghost"
            compact
            onPress={() => confirm('Remove weigh-in?', `${show(latest.kg)} ${unit} on ${formatDate(latest.at)}.`, () => deleteWeight(latest.at), 'Remove')}
          />
        ) : null}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  btn: { minHeight: 44 },
});
