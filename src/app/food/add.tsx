import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountInput, FoodRow, macroLine } from '@/components/food-ui';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing, type ThemeColor } from '@/constants/theme';
import { MEAL_LABELS, MEALS, scale, type FoodItem, type FoodSearchHit, type MealSlot } from '@/lib/food';
import { GENERIC_SOURCE, searchGeneric } from '@/lib/generic-foods';
import { canScan, scanBarcode, searchFoods } from '@/store/barcode';
import { useGym } from '@/store/gym';

/** Search "My foods" or Open Food Facts and add one to a meal, or scan / create a new one. */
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
  const [online, setOnline] = useState<{ query: string; hits: FoodSearchHit[] } | null>(null);
  const [searching, setSearching] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q ? foods.filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)) : foods;
    return [...hits].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0));
  }, [foods, query]);

  const common = useMemo(() => (query.trim().length >= 2 ? searchGeneric(query.trim()) : []), [query]);
  const next = { meal, ...(day ? { day: String(day) } : {}) };
  // A product code from the scanner or a search result: open the saved copy if there is one.
  const openCode = (code: string) => {
    const known = foods.find((f) => f.barcode === code);
    if (known) {
      setQuery('');
      setSelected(known.id);
    } else router.push({ pathname: '/food/item', params: { ...next, barcode: code } });
  };
  const scan = () => {
    setError(null);
    scanBarcode(openCode)
      .then(setError)
      .catch((e) => setError(String((e as Error)?.message ?? e)));
  };
  const q = query.trim();
  const searchOnline = () => {
    if (q.length < 2 || searching) return;
    setError(null);
    setSearching(true);
    searchFoods(q)
      .then((hits) => setOnline({ query: q, hits }))
      .catch((e) => setError(String((e as Error)?.message ?? e)))
      .finally(() => setSearching(false));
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

      <Field
        placeholder="Search foods, e.g. greek yogurt"
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={searchOnline}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
        accessibilityLabel="Search foods"
      />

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
          {foods.length ? 'Nothing in My foods matches.' : 'Nothing saved yet. Search, scan a barcode or add a food or meal, and it’ll be here next time.'}
        </ThemedText>
      )}

      {common.length ? (
        <>
          <SectionHeader title="Common foods (works offline)" />
          <Card style={styles.list}>
            {common.map((f) =>
              f.id === selected ? (
                <Picked key={f.id} food={f} meal={meal} day={day} onClose={() => setSelected(null)} />
              ) : (
                <FoodRow key={f.id} food={f} onPress={() => setSelected(f.id)} />
              ),
            )}
          </Card>
          <ThemedText type="caption" themeColor="textSecondary">
            Typical values per 100 g from {GENERIC_SOURCE}.
          </ThemedText>
        </>
      ) : null}

      {q.length >= 2 && online?.query !== q ? (
        <Button
          title={searching ? 'Searching…' : `Search Open Food Facts for “${q}”`}
          kind="secondary"
          icon={{ ios: 'magnifyingglass', web: 'search', android: 'search' }}
          disabled={searching}
          onPress={searchOnline}
        />
      ) : null}
      {online ? (
        <>
          <SectionHeader title={`Online results for “${online.query}”`} />
          {online.hits.length ? (
            <Card style={styles.list}>
              {online.hits.map((h) => (
                <SearchHitRow key={h.code} hit={h} onPress={() => openCode(h.code)} />
              ))}
            </Card>
          ) : (
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              Nothing found. Try fewer words, or add it yourself with New food.
            </ThemedText>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const NUTRI_TONE: Record<string, ThemeColor> = { a: 'success', b: 'success', c: 'textSecondary', d: 'danger', e: 'danger' };

/** A product found by name. Tapping it fetches the nutrition, like a scan. */
function SearchHitRow({ hit, onPress }: { hit: FoodSearchHit; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {hit.name}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
          {[hit.brand, hit.quantity].filter(Boolean).join(' · ') || ' '}
        </ThemedText>
      </View>
      {hit.nutriscore ? (
        <ThemedText type="caption" themeColor={NUTRI_TONE[hit.nutriscore]}>
          Nutri-Score {hit.nutriscore.toUpperCase()}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

/** The chosen food, opened up: pick an amount, then add it. */
function Picked({ food, meal, day, onClose }: { food: FoodItem; meal: MealSlot; day?: number; onClose: () => void }) {
  const logFood = useGym((s) => s.logFood);
  const saveFood = useGym((s) => s.saveFood);
  // A common food goes into My foods once it's used, so it comes up first next time.
  const generic = food.id.startsWith('cofid-');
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
        {generic ? null : <Button title="Edit" kind="secondary" compact onPress={edit} />}
        <Button
          title={`Add to ${MEAL_LABELS[meal].toLowerCase()}`}
          compact
          disabled={!servings}
          style={styles.flex}
          onPress={() => {
            if (!servings) return;
            const { id: _id, ...copy } = food;
            logFood(generic ? saveFood(copy) : food, servings, meal, day);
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
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two, minHeight: 44 },
  pressed: { opacity: 0.6 },
});
