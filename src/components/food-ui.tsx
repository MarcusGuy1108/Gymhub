import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing, type ThemeColor } from '@/constants/theme';
import {
  NOVA_LABELS,
  describeAmount,
  entryTotal,
  foodScore,
  tidy,
  type FoodItem,
  type FoodRating,
  type Level,
  type Nutrients,
  type Portion,
} from '@/lib/food';
import { formatNumber } from '@/lib/format';

import { ThemedText } from './themed-text';
import { Button, Card, Field, Segmented } from './ui';

export function macroLine(n: Nutrients): string {
  const t = tidy(n);
  return `${t.kcal} kcal · P ${formatNumber(t.protein)} g · C ${formatNumber(t.carbs)} g · F ${formatNumber(t.fat)} g`;
}

const scoreTone = (score: number): ThemeColor => (score >= 50 ? 'success' : score >= 25 ? 'accent' : 'danger');
const LEVEL_TONE: Record<Level, ThemeColor> = { low: 'success', moderate: 'textSecondary', high: 'danger' };
const LEVEL_NAMES = { sugars: 'sugar', 'saturated-fat': 'saturated fat', fat: 'fat', salt: 'salt' } as const;

/** How healthy a scanned product is: GymHub's score plus what it's made from. */
export function RatingCard({ rating }: { rating?: FoodRating }) {
  if (!rating) return null;
  const s = foodScore(rating);
  const levels = Object.entries(rating.levels ?? {}) as [keyof typeof LEVEL_NAMES, Level][];
  return (
    <Card>
      {s ? (
        <View style={styles.score}>
          <ThemedText type="title" themeColor={scoreTone(s.score)}>
            {s.score}
          </ThemedText>
          <ThemedText type="heading" themeColor={scoreTone(s.score)}>
            /100 · {s.label}
          </ThemedText>
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Not enough data for a health score (no Nutri-Score yet).
        </ThemedText>
      )}
      {rating.nutriscore ? <Fact label="Nutrition" value={`Nutri-Score ${rating.nutriscore.toUpperCase()}`} /> : null}
      {rating.nova ? <Fact label="Processing" value={`${NOVA_LABELS[rating.nova]} (NOVA ${rating.nova})`} /> : null}
      {rating.additives ? <Fact label="Additives" value={rating.additives.length ? `${rating.additives.length}: ${rating.additives.join(', ')}` : 'None'} /> : null}
      {levels.length ? (
        <ThemedText type="small">
          {levels.map(([k, v], i) => (
            <ThemedText key={k} type="smallBold" themeColor={LEVEL_TONE[v]}>
              {i ? ' · ' : ''}
              {v === 'moderate' ? 'Some' : v === 'high' ? 'High' : 'Low'} {LEVEL_NAMES[k]}
            </ThemedText>
          ))}
        </ThemedText>
      ) : null}
      <ThemedText type="caption" themeColor="textSecondary">
        GymHub’s score from Open Food Facts data: 60% Nutri-Score, 25% processing, 15% additives.
      </ThemedText>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <ThemedText type="small">
      <ThemedText type="small" themeColor="textSecondary">
        {label}:{' '}
      </ThemedText>
      {value}
    </ThemedText>
  );
}

/** A food in "My foods": name, brand, serving, health label and calories. */
export function FoodRow({ food, onPress, onLongPress, selected }: { food: FoodItem; onPress: () => void; onLongPress?: () => void; selected?: boolean }) {
  const detail = [food.brand, food.parts ? `${food.parts.length} items` : food.serving].filter(Boolean).join(' · ');
  const s = foodScore(food.rating);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {food.parts ? '🍽 ' : ''}
          {food.name}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
          {detail}
          {s ? (
            <ThemedText type="caption" themeColor={scoreTone(s.score)}>
              {' · ● '}
              {s.label}
            </ThemedText>
          ) : null}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" themeColor={selected ? 'accent' : 'text'}>
        {Math.round(food.per.kcal)} kcal
      </ThemedText>
    </Pressable>
  );
}

/**
 * How much of a food: a number of servings, or a weight when the serving size is known.
 * Calls `onChange` with the number of servings, or null while the text isn't a valid amount.
 */
export function AmountInput({ portion, onChange }: { portion: Pick<Portion, 'serving' | 'servingSize' | 'unit' | 'servings'>; onChange: (servings: number | null) => void }) {
  const size = portion.servingSize;
  const unit = portion.unit ?? 'g';
  const [byWeight, setByWeight] = useState(!!size);
  const [text, setText] = useState(String(byWeight && size ? Math.round(portion.servings * size * 10) / 10 : portion.servings));

  const report = (t: string, weight: boolean) => {
    const v = parseFloat(t.replace(',', '.'));
    onChange(v > 0 ? (weight && size ? v / size : v) : null);
  };
  const switchMode = (mode: 'weight' | 'servings') => {
    const weight = mode === 'weight';
    if (weight === byWeight || !size) return;
    const v = parseFloat(text.replace(',', '.'));
    const next = v > 0 ? String(Math.round((weight ? v * size : v / size) * 100) / 100) : text;
    setByWeight(weight);
    setText(next);
    report(next, weight);
  };

  return (
    <View style={styles.amount}>
      {size ? (
        <Segmented
          value={byWeight ? 'weight' : 'servings'}
          onChange={switchMode}
          options={[
            { value: 'weight', label: unit === 'ml' ? 'Millilitres' : 'Grams' },
            { value: 'servings', label: 'Servings' },
          ]}
        />
      ) : null}
      <Field
        label={byWeight ? `Amount (${unit})` : `Servings of ${portion.serving}`}
        value={text}
        onChangeText={(t) => {
          setText(t);
          report(t, byWeight);
        }}
        keyboardType="decimal-pad"
        selectTextOnFocus
      />
    </View>
  );
}

/** A logged portion or meal ingredient. Tap to change the amount or remove it. */
export function PortionRow({ portion, onChange, onRemove }: { portion: Portion; onChange: (servings: number) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const [servings, setServings] = useState<number | null>(portion.servings);
  const total = tidy(entryTotal(portion));
  return (
    <View>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityHint="Change amount" style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <ThemedText type="small" numberOfLines={1}>
            {portion.name}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {describeAmount(portion)}
          </ThemedText>
        </View>
        <ThemedText type="smallBold">{total.kcal} kcal</ThemedText>
      </Pressable>
      {open ? (
        <View style={styles.editor}>
          <AmountInput portion={portion} onChange={setServings} />
          <View style={styles.buttons}>
            <Button title="Remove" kind="danger" compact onPress={onRemove} />
            <Button
              title="Save"
              compact
              disabled={servings == null}
              style={styles.flex}
              onPress={() => {
                if (servings != null) onChange(servings);
                setOpen(false);
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two, minHeight: 44 },
  pressed: { opacity: 0.6 },
  amount: { gap: Spacing.two },
  score: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one },
  editor: { gap: Spacing.two, paddingBottom: Spacing.two },
  buttons: { flexDirection: 'row', gap: Spacing.two },
});
