import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyWeightCard } from '@/components/body-weight';
import { PortionRow } from '@/components/food-ui';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionHeader, Stat, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { MEALS, MEAL_LABELS, entriesOn, mealPer, shiftDay, startOfDay, tidy, totalOf, type FoodLogEntry, type MealSlot } from '@/lib/food';
import { formatDate, formatNumber } from '@/lib/format';
import { caloriesBurned } from '@/lib/stats';
import { useGym } from '@/store/gym';

export default function FoodScreen() {
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const now = useNow(true, 60_000);
  const today = startOfDay(now);
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked ?? today;
  const log = useGym((s) => s.foodLog);
  const entries = useMemo(() => entriesOn(log, day), [log, day]);

  const add = (meal: MealSlot) => router.push({ pathname: '/food/add', params: { meal, day: String(day) } });

  return (
    <ScrollView
      style={background}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
      <View style={styles.dayRow}>
        <Button title="‹" kind="secondary" compact onPress={() => setPicked(shiftDay(day, -1))} />
        <ThemedText type="heading" style={styles.dayLabel} onPress={() => setPicked(null)}>
          {day === today ? 'Today' : day === shiftDay(today, -1) ? 'Yesterday' : formatDate(day)}
        </ThemedText>
        <Button title="›" kind="secondary" compact disabled={day >= today} onPress={() => setPicked(shiftDay(day, 1) >= today ? null : shiftDay(day, 1))} />
      </View>

      <Summary entries={entries} day={day} />

      {MEALS.map((meal) => (
        <MealSection key={meal} meal={meal} day={day} entries={entries.filter((e) => e.meal === meal)} onAdd={() => add(meal)} />
      ))}

      <BodyWeightCard />
    </ScrollView>
  );
}

function Summary({ entries, day }: { entries: FoodLogEntry[]; day: number }) {
  const theme = useTheme();
  const prefs = useGym((s) => s.prefs);
  const sessions = useGym((s) => s.sessions);
  const goal = prefs.kcalGoal;
  const t = tidy(totalOf(entries));
  const left = goal ? goal - t.kcal : 0;
  const burned = useMemo(() => caloriesBurned(sessions, day, shiftDay(day, 1), prefs.bodyWeightKg), [sessions, day, prefs.bodyWeightKg]);
  const protein = prefs.proteinGoal;
  return (
    <Card>
      <View style={styles.kcalRow}>
        <ThemedText type="title">{t.kcal}</ThemedText>
        <ThemedText themeColor="textSecondary">{goal ? `/ ${goal} kcal` : 'kcal'}</ThemedText>
      </View>
      {goal ? (
        <>
          <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
            <View style={[styles.fill, { width: `${Math.min(100, (t.kcal / goal) * 100)}%`, backgroundColor: left < 0 ? theme.danger : theme.accent }]} />
          </View>
          <ThemedText type="small" themeColor={left < 0 ? 'danger' : 'textSecondary'}>
            {left >= 0 ? `${left} kcal left` : `${-left} kcal over`}
          </ThemedText>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary" onPress={() => router.navigate('/settings')}>
          Set a daily calorie goal in Settings →
        </ThemedText>
      )}
      {burned ? (
        <ThemedText type="small" themeColor="textSecondary">
          Cardio burned ≈{formatNumber(burned)} kcal · net {formatNumber(t.kcal - burned)} kcal
        </ThemedText>
      ) : null}
      {protein ? (
        <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.fill, { width: `${Math.min(100, (t.protein / protein) * 100)}%`, backgroundColor: theme.success }]} />
        </View>
      ) : null}
      <View style={styles.grid}>
        <Stat label={protein ? `Protein (of ${protein} g)` : 'Protein (g)'} value={formatNumber(t.protein)} />
        <Stat label="Carbs (g)" value={formatNumber(t.carbs)} />
        <Stat label="Fat (g)" value={formatNumber(t.fat)} />
      </View>
    </Card>
  );
}

function MealSection({ meal, day, entries, onAdd }: { meal: MealSlot; day: number; entries: FoodLogEntry[]; onAdd: () => void }) {
  const update = useGym((s) => s.updateFoodEntry);
  const remove = useGym((s) => s.deleteFoodEntry);
  const saveFood = useGym((s) => s.saveFood);
  const kcal = tidy(totalOf(entries)).kcal;

  const saveAsMeal = () => {
    const parts = entries.map(({ name, serving, servingSize, unit, servings, per }) => ({ name, serving, servingSize, unit, servings, per }));
    const saved = saveFood({ name: `${MEAL_LABELS[meal]}, ${formatDate(day)}`, serving: '1 meal', per: mealPer(parts), parts });
    router.push({ pathname: '/food/meal', params: { id: saved.id } });
  };

  return (
    <View style={styles.section}>
      <SectionHeader
        title={`${MEAL_LABELS[meal]}${kcal ? ` · ${kcal} kcal` : ''}`}
        right={<Button title="Add" kind="ghost" compact icon={{ ios: 'plus', web: 'add', android: 'add' }} onPress={onAdd} />}
      />
      {entries.length ? (
        <Card style={styles.list}>
          {entries.map((e) => (
            <PortionRow
              key={e.id}
              portion={e}
              onChange={(servings) => update(e.id, { servings })}
              onRemove={() => confirm('Remove this?', `${e.name} will be taken off ${MEAL_LABELS[meal].toLowerCase()}.`, () => remove(e.id), 'Remove')}
            />
          ))}
        </Card>
      ) : null}
      {entries.length >= 2 ? <Button title="Save as a custom meal" kind="ghost" compact onPress={saveAsMeal} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dayLabel: { flex: 1, textAlign: 'center' },
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  track: { height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
  grid: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.one },
  section: { gap: Spacing.two },
  list: { paddingVertical: Spacing.one },
});
