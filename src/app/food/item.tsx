import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountInput, RatingCard, macroLine } from '@/components/food-ui';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, Segmented, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { MEAL_LABELS, MEALS, scale, tidy, type FoodItem, type FoodRating, type MealSlot } from '@/lib/food';
import { canScan, lookupBarcode, scanBarcode } from '@/store/barcode';
import { useGym } from '@/store/gym';

type Form = Record<'name' | 'brand' | 'barcode' | 'serving' | 'size' | 'kcal' | 'protein' | 'carbs' | 'fat', string>;

const EMPTY: Form = { name: '', brand: '', barcode: '', serving: '1 serving', size: '', kcal: '', protein: '', carbs: '', fat: '' };

function toForm(f: Omit<FoodItem, 'id'>): Form {
  return {
    name: f.name,
    brand: f.brand ?? '',
    barcode: f.barcode ?? '',
    serving: f.serving,
    size: f.servingSize ? String(f.servingSize) : '',
    kcal: String(f.per.kcal),
    protein: String(f.per.protein),
    carbs: String(f.per.carbs),
    fat: String(f.per.fat),
  };
}

const n = (s: string) => parseFloat(s.replace(',', '.'));
const LOOKING = { text: 'Looking it up on Open Food Facts…' };

/** Add or edit a food in "My foods", by hand or from a barcode; with a meal to log to, also adds it to the diary. */
export default function FoodEditor() {
  const params = useLocalSearchParams<{ id?: string; barcode?: string; meal?: string; day?: string }>();
  const meal = MEALS.includes(params.meal as MealSlot) ? (params.meal as MealSlot) : undefined;
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const existing = useGym((s) => s.foods.find((f) => f.id === params.id));
  const saveFood = useGym((s) => s.saveFood);
  const deleteFood = useGym((s) => s.deleteFood);
  const logFood = useGym((s) => s.logFood);

  const [form, setForm] = useState<Form>(() => (existing ? toForm(existing) : { ...EMPTY, barcode: params.barcode ?? '' }));
  const [unit, setUnit] = useState<'g' | 'ml'>(existing?.unit ?? 'g');
  const [rating, setRating] = useState<FoodRating | undefined>(existing?.rating);
  const [basis, setBasis] = useState<'serving' | '100'>('serving');
  const [servings, setServings] = useState<number | null>(1);
  // Arriving from a scan: the product is fetched straight away.
  const scanned = !existing && params.barcode ? params.barcode : null;
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(scanned ? LOOKING : null);
  const [busy, setBusy] = useState(!!scanned);
  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const showResult = (code: string, found: Awaited<ReturnType<typeof lookupBarcode>>) => {
    setBusy(false);
    if (!found) {
      setForm((f) => ({ ...f, barcode: code }));
      setStatus({ text: 'Not in Open Food Facts yet. Fill it in from the label and it’ll be remembered next time you scan it.' });
      return;
    }
    setForm(toForm(found.food));
    setUnit(found.food.unit ?? 'g');
    setRating(found.food.rating);
    setBasis('serving');
    setStatus(found.complete ? { text: 'Found it. Check the numbers against the pack, then save.' } : { text: 'Found it, but there’s no nutrition info. Fill it in from the label.', error: true });
  };
  const showError = (e: unknown) => {
    setBusy(false);
    setStatus({ text: String((e as Error)?.message ?? e), error: true });
  };
  const lookup = (code: string) => {
    const c = code.trim();
    if (!c) return;
    setBusy(true);
    setStatus(LOOKING);
    lookupBarcode(c).then((found) => showResult(c, found), showError);
  };

  useEffect(() => {
    if (scanned) lookupBarcode(scanned).then((found) => showResult(scanned, found), showError);
    // Runs once per scanned code.
  }, [scanned]);

  const size = n(form.size);
  const vals = { kcal: n(form.kcal), protein: n(form.protein) || 0, carbs: n(form.carbs) || 0, fat: n(form.fat) || 0 };
  const needsSize = basis === '100' && !(size > 0);
  const valid = form.name.trim() !== '' && vals.kcal >= 0 && !needsSize;
  const per = tidy(basis === '100' ? scale(vals, size / 100) : vals);

  const save = (andLog: boolean) => {
    if (!valid) return;
    const saved = saveFood({
      id: existing?.id,
      name: form.name.trim(),
      brand: form.brand.trim() || undefined,
      barcode: form.barcode.trim() || undefined,
      serving: form.serving.trim() || (size > 0 ? `${size} ${unit}` : '1 serving'),
      servingSize: size > 0 ? size : undefined,
      unit: size > 0 ? unit : undefined,
      per,
      rating,
      usedAt: existing?.usedAt,
    });
    if (andLog && meal && servings) {
      logFood(saved, servings, meal, Number(params.day) || undefined);
      router.dismissTo('/food');
    } else router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit food' : 'New food' }} />
      <ScrollView
        style={background}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
        {status ? (
          <ThemedText type="small" themeColor={status.error ? 'danger' : 'textSecondary'}>
            {status.text}
          </ThemedText>
        ) : null}

        <RatingCard rating={rating} />

        <Card>
          <Field label="Name" value={form.name} onChangeText={set('name')} placeholder="e.g. Chicken breast" />
          <Field label="Brand (optional)" value={form.brand} onChangeText={set('brand')} />
          <View style={styles.row}>
            <Field label="Barcode (optional)" value={form.barcode} onChangeText={set('barcode')} keyboardType="number-pad" containerStyle={styles.flex} />
            <Button title="Look up" kind="secondary" compact disabled={busy || !form.barcode.trim()} onPress={() => lookup(form.barcode)} style={styles.inline} />
            {canScan ? (
              <Button
                title="Scan"
                kind="secondary"
                compact
                disabled={busy}
                onPress={() => scanBarcode(lookup).then((err) => err && setStatus({ text: err, error: true }))}
                style={styles.inline}
              />
            ) : null}
          </View>
        </Card>

        <SectionHeader title="Serving" />
        <Card>
          <View style={styles.row}>
            <Field label="Serving name" value={form.serving} onChangeText={set('serving')} placeholder="1 bar, 1 slice, 1 scoop" containerStyle={styles.flex} />
            <Field label={`Size (${unit})`} value={form.size} onChangeText={set('size')} keyboardType="decimal-pad" placeholder="optional" containerStyle={styles.small} />
          </View>
          <Segmented
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'g', label: 'Grams' },
              { value: 'ml', label: 'Millilitres' },
            ]}
          />
        </Card>

        <SectionHeader title="Nutrition" />
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            Values on the label are per
          </ThemedText>
          <Segmented
            value={basis}
            onChange={setBasis}
            options={[
              { value: 'serving', label: 'Serving' },
              { value: '100', label: `100 ${unit}` },
            ]}
          />
          {needsSize ? (
            <ThemedText type="small" themeColor="danger">
              Enter the serving size above to convert from per 100 {unit}.
            </ThemedText>
          ) : null}
          <View style={styles.row}>
            <Field label="Calories (kcal)" value={form.kcal} onChangeText={set('kcal')} keyboardType="decimal-pad" containerStyle={styles.flex} />
            <Field label="Protein (g)" value={form.protein} onChangeText={set('protein')} keyboardType="decimal-pad" containerStyle={styles.flex} />
          </View>
          <View style={styles.row}>
            <Field label="Carbs (g)" value={form.carbs} onChangeText={set('carbs')} keyboardType="decimal-pad" containerStyle={styles.flex} />
            <Field label="Fat (g)" value={form.fat} onChangeText={set('fat')} keyboardType="decimal-pad" containerStyle={styles.flex} />
          </View>
          {valid ? (
            <ThemedText type="caption" themeColor="textSecondary">
              One serving: {macroLine(per)}
            </ThemedText>
          ) : null}
        </Card>

        {meal ? (
          <>
            <SectionHeader title={`How much for ${MEAL_LABELS[meal].toLowerCase()}`} />
            <Card>
              <AmountInput key={`${form.serving}|${size}`} portion={{ serving: form.serving, servingSize: size > 0 ? size : undefined, unit, servings: 1 }} onChange={setServings} />
              {valid && servings ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  {macroLine(scale(per, servings))}
                </ThemedText>
              ) : null}
            </Card>
            <Button title={`Add to ${MEAL_LABELS[meal].toLowerCase()}`} disabled={!valid || !servings || busy} onPress={() => save(true)} />
            <Button title="Just save to My foods" kind="ghost" disabled={!valid || busy} onPress={() => save(false)} />
          </>
        ) : (
          <Button title="Save" disabled={!valid || busy} onPress={() => save(false)} />
        )}
        {existing ? (
          <Button
            title="Delete from My foods"
            kind="danger"
            onPress={() =>
              confirm('Delete this food?', 'Your diary keeps anything already logged.', () => {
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
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-end' },
  small: { width: 110 },
  inline: { marginBottom: 2 },
});
