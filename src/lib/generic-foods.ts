/**
 * Everyday foods that work offline, from the UK government's composition of
 * foods dataset (McCance and Widdowson's CoFID 2021, Open Government Licence
 * v3.0). Per 100 g; trimmed to name, kcal, protein, carbs and fat.
 */
import data from '@/data/cofid.json';

import type { FoodItem } from './food';

export const GENERIC_SOURCE = 'UK CoFID 2021 (Open Government Licence)';

let cache: FoodItem[] | null = null;

export function genericFoods(): FoodItem[] {
  cache ??= (data as [string, number, number, number, number][]).map(([name, kcal, protein, carbs, fat], i) => ({
    id: `cofid-${i}`,
    name,
    serving: '100 g',
    servingSize: 100,
    unit: 'g' as const,
    per: { kcal, protein, carbs, fat },
  }));
  return cache;
}

/** Words that describe the usual form of a food, so "banana" finds "Bananas, flesh only" before "Banana chips". */
export const PLAIN_WORDS = new Set(['flesh', 'only', 'fresh', 'average', 'boiled', 'cooked', 'unsalted', 'water', 'in', 'without', 'meat', 'whole', 'plain', 'grilled', 'skin', 'eating', 'chicken', 'white', 'pasteurised']);

// shortcut: a handful of countable foods; "2 eggs" otherwise means 200 g. Add more as they come up.
const EACH_G: [RegExp, number, string][] = [
  [/^eggs?\b/i, 60, 'egg'],
  [/^bananas?\b/i, 100, 'banana'],
  [/^apples?\b/i, 150, 'apple'],
  [/^oranges?\b/i, 130, 'orange'],
  [/^bread\b/i, 40, 'slice'],
  [/^potato(es)?\b/i, 180, 'potato'],
];

// shortcut: the usual form of foods whose plain name is ambiguous in CoFID; extend when a match comes out wrong.
const USUAL: Record<string, string> = {
  rice: 'Rice, white, long grain, boiled in unsalted water',
  oats: 'Porridge oats, unfortified',
  porridge: 'Porridge oats, unfortified, cooked, made up with semi-skimmed milk',
  potato: 'Potatoes, old, boiled in unsalted water, flesh only',
  potatoes: 'Potatoes, old, boiled in unsalted water, flesh only',
  milk: 'Milk, semi-skimmed, pasteurised, average',
  pasta: 'Pasta, white, dried, boiled in unsalted water',
  spaghetti: 'Pasta, white, spaghetti, dried, boiled in unsalted water',
  eggs: 'Eggs, chicken, whole, boiled',
  egg: 'Eggs, chicken, whole, boiled',
  tea: 'Tea, black, infusion, average',
  coffee: 'Coffee, infusion, average, with semi-skimmed milk',
  'beans on toast': 'Baked beans, canned in tomato sauce',
  'baked beans': 'Baked beans, canned in tomato sauce',
  'chicken breast': 'Chicken, breast, grilled without skin, meat only',
  chicken: 'Chicken, breast, grilled without skin, meat only',
  bacon: 'Bacon rashers, back, dry-fried',
  apple: 'Apples, eating, raw, flesh and skin',
  apples: 'Apples, eating, raw, flesh and skin',
  tuna: 'Tuna, canned in brine, drained',
};

export function usualGeneric(name: string, generic: FoodItem[]): FoodItem | undefined {
  const target = USUAL[name.trim().toLowerCase()];
  return target ? generic.find((f) => f.name === target) : undefined;
}

/** Weight of one, for foods people count rather than weigh. */
export function eachWeight(name: string): { grams: number; what: string } | undefined {
  const hit = EACH_G.find(([re]) => re.test(name));
  return hit ? { grams: hit[1], what: hit[2] } : undefined;
}

/** Up to `limit` generic foods containing every word typed, shortest names first. */
export function searchGeneric(query: string, limit = 8): FoodItem[] {
  const said = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!said.length) return [];
  return genericFoods()
    .filter((f) => {
      const name = f.name.toLowerCase();
      return said.every((w) => name.includes(w));
    })
    .sort((a, b) => a.name.length - b.name.length)
    .slice(0, limit);
}
