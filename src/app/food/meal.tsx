import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountInput, FoodRow, PortionRow, macroLine } from '@/components/food-ui';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { MEAL_LABELS, MEALS, mealPer, portionOf, scale, type MealPart, type MealSlot } from '@/lib/food';
import { useGym } from '@/store/gym';

/** Build a custom meal from foods in "My foods"; with a meal to log to, also adds it to the diary. */
export default function MealEditor() {
  const params = useLocalSearchParams<{ id?: string; meal?: string; day?: string }>();
  const meal = MEALS.includes(params.meal as MealSlot) ? (params.meal as MealSlot) : undefined;
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const existing = useGym((s) => s.foods.find((f) => f.id === params.id));
  const foods = useGym((s) => s.foods);
  const saveFood = useGym((s) => s.saveFood);
  const deleteFood = useGym((s) => s.deleteFood);
  const logFood = useGym((s) => s.logFood);

  const [name, setName] = useState(existing?.name ?? '');
  const [parts, setParts] = useState<MealPart[]>(existing?.parts ?? []);
  const [picking, setPicking] = useState(!existing);
  const [query, setQuery] = useState('');
  const [servings, setServings] = useState<number | null>(1);
  const per = mealPer(parts);

  // Ingredients come from My foods; meals can't contain other meals.
  const choices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods.filter((f) => !f.parts && (!q || `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)));
  }, [foods, query]);

  const valid = name.trim() !== '' && parts.length > 0;
  const save = (andLog: boolean) => {
    if (!valid) return;
    const saved = saveFood({ id: existing?.id, name: name.trim(), serving: '1 meal', per, parts, usedAt: existing?.usedAt });
    if (andLog && meal && servings) {
      logFood(saved, servings, meal, Number(params.day) || undefined);
      router.dismissTo('/food');
    } else router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit meal' : 'New meal' }} />
      <ScrollView
        style={background}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
        <Card>
          <Field label="Meal name" value={name} onChangeText={setName} placeholder="e.g. Usual breakfast" />
          <ThemedText type="caption" themeColor="textSecondary">
            Whole meal: {macroLine(per)}
          </ThemedText>
        </Card>

        <SectionHeader title={`In this meal (${parts.length})`} right={picking ? null : <Button title="Add" kind="ghost" compact icon={{ ios: 'plus', web: 'add', android: 'add' }} onPress={() => setPicking(true)} />} />
        {parts.length ? (
          <Card style={styles.list}>
            {parts.map((p, i) => (
              <PortionRow
                key={`${i}-${p.name}`}
                portion={p}
                onChange={(s) => setParts(parts.map((x, j) => (j === i ? { ...x, servings: s } : x)))}
                onRemove={() => setParts(parts.filter((_, j) => j !== i))}
              />
            ))}
          </Card>
        ) : null}

        {picking ? (
          <Card>
            <ThemedText type="smallBold">Add from My foods</ThemedText>
            <Field placeholder="Search" value={query} onChangeText={setQuery} autoCorrect={false} accessibilityLabel="Search my foods" />
            {choices.map((f) => (
              <FoodRow key={f.id} food={f} onPress={() => setParts([...parts, portionOf(f, 1)])} />
            ))}
            {!choices.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                {foods.some((f) => !f.parts) ? 'No matches.' : 'My foods is empty. Add or scan the ingredients first, then build the meal from them.'}
              </ThemedText>
            ) : null}
            {parts.length ? <Button title="Done adding" kind="secondary" compact onPress={() => setPicking(false)} /> : null}
          </Card>
        ) : null}

        {meal ? (
          <>
            <SectionHeader title={`How much for ${MEAL_LABELS[meal].toLowerCase()}`} />
            <Card>
              <AmountInput portion={{ serving: 'the meal', servings: 1 }} onChange={setServings} />
              {servings ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  {macroLine(scale(per, servings))}
                </ThemedText>
              ) : null}
            </Card>
            <Button title={`Add to ${MEAL_LABELS[meal].toLowerCase()}`} disabled={!valid || !servings} onPress={() => save(true)} />
            <Button title="Just save to My foods" kind="ghost" disabled={!valid} onPress={() => save(false)} />
          </>
        ) : (
          <Button title="Save meal" disabled={!valid} onPress={() => save(false)} />
        )}
        {existing ? (
          <Button
            title="Delete meal"
            kind="danger"
            onPress={() =>
              confirm('Delete this meal?', 'Your diary keeps anything already logged.', () => {
                deleteFood(existing.id);
                router.back();
              })
            }
          />
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  list: { paddingVertical: Spacing.one },
});
