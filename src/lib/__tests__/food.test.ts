import {
  describeAmount,
  entriesOn,
  foodScore,
  logTime,
  mealForTime,
  mealPer,
  offCountry,
  offSearchQuery,
  parseOffProduct,
  parseOffSearch,
  shiftDay,
  startOfDay,
  totalOf,
} from '../food';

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

describe('health rating', () => {
  const rated = (extra: object) => parseOffProduct({ status: 1, product: { product_name: 'X', nutriments: { 'energy-kcal_100g': 100 }, ...extra } }, '1')?.food.rating;

  it('reads Nutri-Score, NOVA, additives and nutrient levels', () => {
    const twix = rated({
      nutriscore_grade: 'e',
      nova_group: 4,
      additives_tags: ['en:e150a', 'en:e322', 'en:e322i', 'en:e407', 'en:e410', 'en:e412', 'en:e471', 'en:e492', 'en:e503'],
      nutrient_levels: { fat: 'moderate', salt: 'low', 'saturated-fat': 'high', sugars: 'high', bogus: 'high' },
    });
    expect(twix).toEqual({
      nutriscore: 'e',
      nova: 4,
      additives: ['E150a', 'E322', 'E407', 'E410', 'E412', 'E471', 'E492', 'E503'],
      levels: { fat: 'moderate', salt: 'low', 'saturated-fat': 'high', sugars: 'high' },
    });
    expect(rated({ nutriscore_grade: 'unknown', nova_group: 9 })).toBeUndefined();
    expect(rated({ additives_tags: [] })).toEqual({ additives: [] });
  });

  it('scores 0–100 from Nutri-Score, processing and additives', () => {
    expect(foodScore({ nutriscore: 'e', nova: 4, additives: ['E150a', 'E322'] })).toEqual({ score: 9, label: 'Bad' }); // Coca-Cola
    expect(foodScore({ nutriscore: 'a', nova: 3, additives: [] })).toEqual({ score: 88, label: 'Excellent' }); // Weetabix
    expect(foodScore({ nutriscore: 'b', nova: 1 })).toEqual({ score: 82, label: 'Excellent' });
    expect(foodScore({ nutriscore: 'c', nova: 3, additives: ['E330'] })).toEqual({ score: 55, label: 'Good' });
    expect(foodScore({ nutriscore: 'd' })).toEqual({ score: 25, label: 'Poor' });
    expect(foodScore({ nova: 1, additives: [] })).toBeNull();
    expect(foodScore(undefined)).toBeNull();
  });
});

describe('search by name', () => {
  it('reads search hits, cleaning brands and skipping unusable ones', () => {
    const json = {
      hits: [
        { code: '4056489148739', product_name: 'Creamy Greek Style Natural Yogurt', brands: ['xx:milbona'], quantity: '1kg', nutriscore_grade: 'c' },
        { code: '5000462416772', product_name: ' ', product_name_en: 'Greek Style Yogurt', brands: 'Tesco, Tesco Finest', nutriscore_grade: 'unknown' },
        { code: '2000000085748', product_name: '' },
        { code: 'not-a-code', product_name: 'Bad' },
        'junk',
      ],
    };
    expect(parseOffSearch(json)).toEqual([
      { code: '4056489148739', name: 'Creamy Greek Style Natural Yogurt', brand: 'milbona', quantity: '1kg', nutriscore: 'c' },
      { code: '5000462416772', name: 'Greek Style Yogurt', brand: 'Tesco', quantity: undefined, nutriscore: undefined },
    ]);
    expect(parseOffSearch({ errors: [] })).toEqual([]);
  });

  it('builds a safe query, local to the device country when known', () => {
    expect(offSearchQuery('  Greek   yogurt ', 'united-kingdom')).toBe('greek yogurt countries:"en:united-kingdom"');
    expect(offSearchQuery('M&S "high protein" OR yoghurt: 0%')).toBe('m s high protein or yoghurt 0%');
    expect(offCountry('en-GB')).toBe('united-kingdom');
    expect(offCountry('en_US')).toBe('united-states');
    expect(offCountry('zh-Hans-CN')).toBeUndefined();
    expect(offCountry('en')).toBeUndefined();
  });
});
