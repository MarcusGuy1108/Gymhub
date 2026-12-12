import type { FoodItem, FoodLogEntry } from '../food';
import { applyFoodAction, findFood } from '../food-log';
import { genericFoods, searchGeneric, usualGeneric } from '../generic-foods';
import { parseMessage } from '../parser';
import type { Prefs } from '../types';

const prefs: Prefs = { weightUnit: 'kg', distanceUnit: 'km', bodyWeightKg: 80, kcalGoal: 2200, proteinGoal: 150 };
const NOON = new Date(2026, 11, 12, 12, 30).getTime();

const shake: FoodItem = { id: 'f1', name: 'Protein shake', serving: '1 scoop (30 g)', servingSize: 30, unit: 'g', per: { kcal: 120, protein: 24, carbs: 3, fat: 1.5 } };
const oats: FoodItem = { id: 'f2', name: 'Porridge oats', serving: '100 g', servingSize: 100, unit: 'g', per: { kcal: 375, protein: 11, carbs: 60, fat: 8 } };

describe('findFood', () => {
  it('matches exact names, then the closest name holding every word said', () => {
    expect(findFood('protein shake', [shake, oats])).toBe(shake);
    expect(findFood('shake', [shake, oats])).toBe(shake);
    expect(findFood('oats', [shake, oats])).toBe(oats);
    expect(findFood('chicken wrap', [shake, oats])).toBeUndefined();
  });
});

describe('applyFoodAction', () => {
  it('logs known foods by servings or grams, and estimates the rest', () => {
    const r = applyFoodAction(
      { foods: [shake, oats], foodLog: [] },
      { type: 'log_food', items: [{ name: 'protein shake', servings: 2 }, { name: 'oats', grams: 50 }, { name: 'chicken wrap', kcal: 450, protein: 30 }] },
      { now: NOON, prefs },
    );
    expect(r.ok).toBe(true);
    expect(r.foodLog.map((e) => [e.name, e.servings, e.meal])).toEqual([
      ['Protein shake', 2, 'lunch'],
      ['Porridge oats', 0.5, 'lunch'],
      ['Chicken wrap', 1, 'lunch'],
    ]);
    expect(r.foodLog[0].itemId).toBe('f1');
    expect(r.foodLog[2].per.kcal).toBe(450);
    expect(r.message).toContain('estimated');
    // 240 + 187.5 + 450
    expect(r.message).toContain('878 kcal of 2200');
    expect(r.foods.find((f) => f.id === 'f1')?.usedAt).toBe(NOON);
  });

  it('reuses something logged before and says what it could not find', () => {
    const before: FoodLogEntry = { id: 'e1', at: NOON - 3600_000, meal: 'breakfast', name: 'Flat white', serving: '1 cup', servings: 1, per: { kcal: 110, protein: 6, carbs: 9, fat: 6 } };
    const r = applyFoodAction({ foods: [], foodLog: [before] }, { type: 'log_food', items: [{ name: 'flat white' }, { name: 'mystery bar' }], meal: 'snacks' }, { now: NOON, prefs });
    expect(r.foodLog.at(-1)).toMatchObject({ name: 'Flat white', meal: 'snacks', per: { kcal: 110 } });
    expect(r.message).toContain('Don\'t know "mystery bar"');
  });

  it('fails cleanly when nothing is known', () => {
    const r = applyFoodAction({ foods: [], foodLog: [] }, { type: 'log_food', items: [{ name: 'mystery bar' }] }, { now: NOON, prefs });
    expect(r.ok).toBe(false);
    expect(r.foodLog).toEqual([]);
  });
});

describe('parser food rule', () => {
  const ctx = { prefs };
  it('reads foods, amounts and the meal', () => {
    expect(parseMessage('had 2 eggs and 200g of chicken for lunch', ctx).actions).toEqual([
      { type: 'log_food', items: [{ name: 'eggs', servings: 2 }, { name: 'chicken', grams: 200 }], meal: 'lunch' },
    ]);
    expect(parseMessage('just ate a protein shake', ctx).actions).toEqual([{ type: 'log_food', items: [{ name: 'protein shake' }] }]);
  });
  it('leaves workout chat alone', () => {
    expect(parseMessage('bench 80kg x 8', ctx).actions[0].type).toBe('log_sets');
  });
});

describe('generic foods', () => {
  const generic = genericFoods();
  it('finds the plain form of a food and counts eggs one by one', () => {
    const r = applyFoodAction({ foods: [], foodLog: [] }, { type: 'log_food', items: [{ name: 'banana' }, { name: 'eggs', servings: 2 }, { name: 'rice', grams: 150 }] }, { now: NOON, prefs, generic });
    const [banana, eggs, rice] = r.foodLog;
    expect(banana.name).toBe('Bananas, flesh only');
    expect(eggs).toMatchObject({ servings: 2, servingSize: 60 });
    expect(eggs.name).toMatch(/^Eggs, chicken/);
    expect(rice.name).toMatch(/^Rice/);
    expect(rice.servings).toBe(1.5);
    expect(r.message).toContain('typical values');
  });
  it('searches offline by every word typed', () => {
    expect(searchGeneric('greek yog')[0].name).toMatch(/Greek/);
  });
});

it('every usual generic food exists in the data', () => {
  const generic = genericFoods();
  for (const q of ['rice', 'oats', 'porridge', 'potato', 'milk', 'pasta', 'spaghetti', 'eggs', 'tea', 'coffee', 'baked beans', 'chicken', 'bacon', 'apple', 'tuna']) {
    expect(usualGeneric(q, generic)).toBeDefined();
  }
});

describe('parser weigh-ins', () => {
  it('reads body weight', () => {
    expect(parseMessage('weighed in at 82.4kg this morning', { prefs }).actions).toEqual([{ type: 'log_weight', weight: 82.4, unit: 'kg' }]);
    expect(parseMessage('body weight 181 lbs', { prefs }).actions).toEqual([{ type: 'log_weight', weight: 181, unit: 'lb' }]);
  });
});
