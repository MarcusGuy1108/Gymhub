import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountInput, FoodRow, macroLine } from '@/components/food-ui';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { MEAL_LABELS, MEALS, scale, type FoodItem, type MealSlot } from '@/lib/food';
import { canScan, scanBarcode } from '@/store/barcode';
import { useGym } from '@/store/gym';

/** Search "My foods" and add one to a meal, or scan / create a new one. */
export default function AddFood() {
  const params = useLocalSearchParams<{ meal?: string; day?: string }>();
  const meal: MealSlot = MEALS.includes(params.meal as MealSlot) ? (params.meal as MealSlot) : 'snacks';
  const day = Number(params.day) || undefined;
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const foods = useGym((s) => s.foods);
  const deleteFood = useGym((s) => s.deleteFood);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q ? foods.filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)) : foods;
    return [...hits].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0));
  }, [foods, query]);

  const next = { meal, ...(day ? { day: String(day) } : {}) };
  const scan = () => {
    setError(null);
    scanBarcode((code) => {
      const known = foods.find((f) => f.barcode === code);
      if (known) {
        setQuery('');
        setSelected(known.id);
      } else router.push({ pathname: '/food/item', params: { ...next, barcode: code } });
    })
      .then(setError)
      .catch((e) => setError(String((e as Error)?.message ?? e)));
  };

  return (
    <ScrollView
      style={background}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
      <ThemedText type="small" themeColor="textSecondary">
        Adding to {MEAL_LABELS[meal].toLowerCase()}
      </ThemedText>
      {canScan ? <Button title="Scan barcode" icon={{ ios: 'barcode.viewfinder', web: 'qr_code_scanner', android: 'qr_code_scanner' }} onPress={scan} /> : null}
      <View style={styles.actions}>
        <Button title="New food" kind="secondary" onPress={() => router.push({ pathname: '/food/item', params: next })} style={styles.flex} />
        <Button title="New meal" kind="secondary" onPress={() => router.push({ pathname: '/food/meal', params: next })} style={styles.flex} />
      </View>
      {error ? <ThemedText type="small" themeColor="danger">{error}</ThemedText> : null}

      <Field placeholder="Search my foods" value={query} onChangeText={setQuery} autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search my foods" />

      {shown.length ? (
        <Card style={styles.list}>
          {shown.map((f) =>
            f.id === selected ? (
              <Picked key={f.id} food={f} meal={meal} day={day} onClose={() => setSelected(null)} />
            ) : (
              <FoodRow
                key={f.id}
                food={f}
                onPress={() => setSelected(f.id)}
                onLongPress={() => confirm('Delete from My foods?', `${f.name} won’t be suggested any more. Your diary keeps what you logged.`, () => deleteFood(f.id))}
              />
            ),
          )}
        </Card>
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          {foods.length ? 'No matches.' : 'Nothing saved yet. Scan a barcode or add a food or meal, and it’ll be here next time.'}
        </ThemedText>
      )}
    </ScrollView>
  );
}

/** The chosen food, opened up: pick an amount, then add it. */
function Picked({ food, meal, day, onClose }: { food: FoodItem; meal: MealSlot; day?: number; onClose: () => void }) {
  const logFood = useGym((s) => s.logFood);
  const [servings, setServings] = useState<number | null>(1);
  const edit = () => router.push({ pathname: food.parts ? '/food/meal' : '/food/item', params: { id: food.id } });
  return (
    <View style={styles.picked}>
      <FoodRow food={food} onPress={onClose} selected />
      <AmountInput portion={{ ...food, servings: 1 }} onChange={setServings} />
      {servings ? (
        <ThemedText type="caption" themeColor="textSecondary">
          {macroLine(scale(food.per, servings))}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <Button title="Edit" kind="secondary" compact onPress={edit} />
        <Button
          title={`Add to ${MEAL_LABELS[meal].toLowerCase()}`}
          compact
          disabled={!servings}
          style={styles.flex}
          onPress={() => {
            if (!servings) return;
            logFood(food, servings, meal, day);
            router.back();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  list: { paddingVertical: Spacing.one },
  picked: { gap: Spacing.two, paddingBottom: Spacing.two },
  empty: { textAlign: 'center', paddingVertical: Spacing.four },
});
