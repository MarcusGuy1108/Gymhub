import { describeAmount, entriesOn, logTime, mealForTime, mealPer, parseOffProduct, shiftDay, startOfDay, totalOf } from '../food';

// Trimmed from real Open Food Facts responses.
const twix = {
  status: 1,
  product: {
    product_name: 'Twix glacé',
    brands: 'Twix, Mars',
    serving_size: '43.1 gram',
    serving_quantity: 43.1,
    serving_quantity_unit: 'g',
    nutriments: { 'energy-kcal_100g': 280.74, energy_100g: 1179.8, proteins_100g: 2.78, carbohydrates_100g: 34.8, fat_100g: 14.62 },
  },
};
const coke = {
  status: 1,
  product: {
    product_name: 'Coca-Cola Original',
    serving_size: '1 portion (330 ml)',
    serving_quantity: '330',
    nutriments: { 'energy-kcal_100g': 44, proteins_100g: 0, carbohydrates_100g: 10.9, fat_100g: 0 },
  },
};

describe('parseOffProduct', () => {
  it('works out one serving from the per-100 g values', () => {
    expect(parseOffProduct(twix, '5000159484695')).toEqual({
      complete: true,
      food: {
        name: 'Twix glacé',
        brand: 'Twix',
        barcode: '5000159484695',
        serving: '43.1 gram',
        servingSize: 43.1,
        unit: 'g',
        per: { kcal: 121, protein: 1.2, carbs: 15, fat: 6.3 },
      },
    });
  });

  it('handles drinks, string numbers, kJ-only labels and missing serving info', () => {
    expect(parseOffProduct(coke, '5449000000996')?.food).toMatchObject({ unit: 'ml', servingSize: 330, per: { kcal: 145, carbs: 36 } });
    const kjOnly = { status: 1, product: { product_name: 'Oats', nutriments: { energy_100g: 1569, proteins_100g: '11' } } };
    expect(parseOffProduct(kjOnly, '1')?.food).toMatchObject({ serving: '100 g', servingSize: 100, per: { kcal: 375, protein: 11 } });
  });

  it('flags products with no calories and returns null for unknown barcodes', () => {
    expect(parseOffProduct({ status: 1, product: { product_name: 'Mystery', nutriments: {} } }, '2')).toMatchObject({ complete: false, food: { per: { kcal: 0 } } });
    expect(parseOffProduct({ status: 0, status_verbose: 'product not found' }, '3')).toBeNull();
    expect(parseOffProduct('<html>', '4')).toBeNull();
  });
});

describe('food diary', () => {
  const day = new Date(2026, 11, 3).getTime();
  const egg = { name: 'Egg', serving: '1 egg', servingSize: 50, unit: 'g' as const, per: { kcal: 70, protein: 6, carbs: 0.5, fat: 5 } };

  it('totals portions and custom meals', () => {
    expect(totalOf([{ ...egg, servings: 3 }])).toEqual({ kcal: 210, protein: 18, carbs: 1.5, fat: 15 });
    expect(mealPer([{ ...egg, servings: 2 }, { name: 'Toast', serving: '1 slice', servings: 1, per: { kcal: 80, protein: 3, carbs: 15, fat: 1 } }])).toEqual({ kcal: 220, protein: 15, carbs: 16, fat: 11 });
  });

  it('describes amounts by weight when the serving size is known', () => {
    expect(describeAmount({ ...egg, servings: 3 })).toBe('150 g');
    expect(describeAmount({ serving: '1 scoop', servings: 1.5 })).toBe('1.5 × 1 scoop');
    expect(describeAmount({ serving: '1 scoop', servings: 1 })).toBe('1 scoop');
  });

  it('groups entries by local day and times past-day entries by meal', () => {
    const at = (h: number) => new Date(2026, 11, 3, h).getTime();
    const log = [at(8), at(23), shiftDay(day, 1) + 1].map((t, i) => ({ id: String(i), at: t, meal: 'snacks' as const, ...egg, servings: 1 }));
    expect(entriesOn(log, day).map((e) => e.id)).toEqual(['0', '1']);
    expect(startOfDay(at(23))).toBe(day);
    expect(logTime(day, 'dinner', at(21) + 86_400_000 * 2)).toBe(at(19));
    expect(logTime(day, 'dinner', at(10))).toBe(at(10));
    expect([at(8), at(13), at(16), at(19)].map(mealForTime)).toEqual(['breakfast', 'lunch', 'snacks', 'dinner']);
  });
});
