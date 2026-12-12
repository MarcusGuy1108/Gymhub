/**
 * Logging food from a chat message ("had a chicken wrap and a protein shake"):
 * match what was said against the user's foods, fall back to the coach's
 * estimate, and write diary entries. Pure, like the workout rules.
 */
import { MEAL_LABELS, describeAmount, entriesOn, logTime, mealForTime, startOfDay, tidy, totalOf, type FoodItem, type FoodLogEntry, type MealSlot, type Nutrients, type Portion } from './food';
import { formatNumber } from './format';
import { PLAIN_WORDS, eachWeight, usualGeneric } from './generic-foods';
import { uid } from './id';
import type { Prefs } from './types';

/** One thing eaten, as the coach or the offline parser heard it. */
export interface FoodInput {
  name: string;
  /** Number of servings; 1 if neither this nor grams is given */
  servings?: number;
  /** Amount in g (or ml for drinks) */
  grams?: number;
  /** The coach's estimate for the whole amount, used when the food isn't in My foods */
  kcal?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}

export interface FoodAction {
  type: 'log_food';
  items: FoodInput[];
  /** Defaults to the meal for the time of day */
  meal?: MealSlot;
}

const STOP = new Set(['a', 'an', 'the', 'of', 'some', 'my', 'with', 'and', 'bit', 'piece', 'portion', 'serving', 'servings', 'bowl', 'cup', 'glass']);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    // Plurals: "potatoes" → "potato", "sandwiches" → "sandwich", "apples" → "apple".
    .map((w) => (w.length > 4 && /(o|x|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/**
 * The known food a spoken name means: an exact name first, then the closest one
 * containing every word that was said ("shake" finds "Protein shake").
 */
export function findFood<T extends { name: string }>(name: string, known: T[], plain?: Set<string>): T | undefined {
  const said = words(name);
  if (!said.length) return undefined;
  const key = said.join(' ');
  const exact = known.find((k) => words(k.name).join(' ') === key);
  if (exact) return exact;
  let best: T | undefined;
  let bestExtra = Infinity;
  for (const k of known) {
    const have = words(k.name);
    if (!said.every((w) => have.includes(w))) continue;
    // Generic names lead with the food ("Rice, white…"), so one that doesn't ("Flour, rice") is a worse match.
    const extra = have.filter((w) => !said.includes(w) && !plain?.has(w)).length + (plain && !said.includes(have[0]) ? 3 : 0);
    if (extra < bestExtra) {
      best = k;
      bestExtra = extra;
    }
  }
  return best;
}

export interface Resolved {
  portion: Portion;
  itemId?: string;
  /** From the coach's estimate rather than a known food */
  estimated: boolean;
  /** Typical values from the generic UK list */
  generic?: boolean;
}

const capitalise = (s: string) => s.trim().replace(/^\w/, (c) => c.toUpperCase());

/** Turn what was said into a diary portion, or null if there's nothing to go on. */
export function resolveFood(input: FoodInput, foods: FoodItem[], recent: Portion[], generic: FoodItem[] = []): Resolved | null {
  const item = findFood(input.name, foods);
  const known = item ?? findFood(input.name, recent);
  // The coach's estimate for a dish beats the nearest raw ingredient in the generic list.
  const plain = known || input.kcal != null ? undefined : (usualGeneric(input.name, generic) ?? findFood(input.name, generic, PLAIN_WORDS));
  const each = plain && !input.grams ? eachWeight(plain.name) : undefined;
  if (plain && each) {
    const servings = input.servings ?? 1;
    const per = tidy({ kcal: (plain.per.kcal * each.grams) / 100, protein: (plain.per.protein * each.grams) / 100, carbs: (plain.per.carbs * each.grams) / 100, fat: (plain.per.fat * each.grams) / 100 });
    return { portion: { name: plain.name, serving: `1 ${each.what} (${each.grams} g)`, servingSize: each.grams, unit: 'g', servings, per }, estimated: false, generic: true };
  }
  const match = known ?? plain;
  if (match) {
    const { name, serving, servingSize, unit, per } = match;
    const servings = input.grams && servingSize ? input.grams / servingSize : (input.servings ?? 1);
    return { portion: { name, serving, servingSize, unit, servings: Math.round(servings * 100) / 100, per }, itemId: item?.id, estimated: false, generic: !known };
  }
  if (input.kcal == null || !(input.kcal >= 0)) return null;
  const servings = input.servings && input.servings > 0 ? input.servings : 1;
  const total: Nutrients = { kcal: input.kcal, protein: input.protein ?? 0, carbs: input.carbs ?? 0, fat: input.fat ?? 0 };
  const per = tidy({ kcal: total.kcal / servings, protein: total.protein / servings, carbs: total.carbs / servings, fat: total.fat / servings });
  const size = input.grams ? Math.round((input.grams / servings) * 10) / 10 : undefined;
  return {
    portion: { name: capitalise(input.name), serving: size ? `${size} g` : '1 serving', ...(size ? { servingSize: size, unit: 'g' as const } : {}), servings, per },
    estimated: true,
  };
}

/** Most recent first, one per name, so "another coffee" finds the coffee from this morning. */
export function recentPortions(log: FoodLogEntry[], limit = 60): Portion[] {
  const seen = new Set<string>();
  const out: Portion[] = [];
  for (let i = log.length - 1; i >= 0 && out.length < limit; i--) {
    const key = log[i].name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(log[i]);
  }
  return out;
}

/** "1,450 kcal of 2,200 · protein 95 of 150 g" for a day's entries. */
export function dayTotals(entries: { per: Nutrients; servings: number }[], prefs: Pick<Prefs, 'kcalGoal' | 'proteinGoal'>): string {
  const t = tidy(totalOf(entries));
  const kcal = `${formatNumber(t.kcal)} kcal${prefs.kcalGoal ? ` of ${formatNumber(prefs.kcalGoal)}` : ''}`;
  const protein = `protein ${formatNumber(Math.round(t.protein))}${prefs.proteinGoal ? ` of ${prefs.proteinGoal}` : ''} g`;
  return `${kcal} · ${protein} · carbs ${formatNumber(Math.round(t.carbs))} g · fat ${formatNumber(Math.round(t.fat))} g`;
}

export interface FoodApplyResult {
  ok: boolean;
  foodLog: FoodLogEntry[];
  foods: FoodItem[];
  message: string;
  chip?: { kind: 'food'; text: string };
}

export function applyFoodAction(
  state: { foods: FoodItem[]; foodLog: FoodLogEntry[] },
  a: FoodAction,
  ctx: { now: number; prefs: Prefs; generic?: FoodItem[] },
): FoodApplyResult {
  const meal = a.meal ?? mealForTime(ctx.now);
  const recent = recentPortions(state.foodLog);
  const added: FoodLogEntry[] = [];
  const unknown: string[] = [];
  const notes: string[] = [];
  for (const input of a.items) {
    const r = input.name?.trim() ? resolveFood(input, state.foods, recent, ctx.generic) : null;
    if (!r) {
      if (input.name?.trim()) unknown.push(input.name.trim());
      continue;
    }
    added.push({ ...r.portion, id: uid(), at: logTime(startOfDay(ctx.now), meal, ctx.now) + added.length, meal, ...(r.itemId ? { itemId: r.itemId } : {}) });
    const kcal = tidy(totalOf([r.portion])).kcal;
    notes.push(`${r.portion.name} (${describeAmount(r.portion)}, ${kcal} kcal${r.estimated ? ', estimated' : r.generic ? ', typical values' : ''})`);
  }
  const missing = unknown.length
    ? `Don't know ${unknown.map((u) => `"${u}"`).join(', ')} yet: add ${unknown.length > 1 ? 'them' : 'it'} on the Food tab, or say roughly how many calories.`
    : '';
  if (!added.length) return { ok: false, foodLog: state.foodLog, foods: state.foods, message: missing || 'Nothing logged: say what you ate.' };

  const foodLog = [...state.foodLog, ...added];
  const used = new Set(added.map((e) => e.itemId).filter(Boolean));
  const foods = used.size ? state.foods.map((f) => (used.has(f.id) ? { ...f, usedAt: ctx.now } : f)) : state.foods;
  const today = dayTotals(entriesOn(foodLog, startOfDay(ctx.now)), ctx.prefs);
  const message = [`Logged to ${MEAL_LABELS[meal].toLowerCase()}: ${notes.join(', ')}.`, `Today: ${today}.`, missing].filter(Boolean).join(' ');
  const kcal = tidy(totalOf(added)).kcal;
  const chip = { kind: 'food' as const, text: `${MEAL_LABELS[meal]} · ${added.map((e) => e.name).join(', ')} · ${kcal} kcal` };
  return { ok: true, foodLog, foods, message, chip };
}
