import * as z from 'zod/v4';

export interface Nutrients {
  kcal: number;
  /** grams */
  protein: number;
  carbs: number;
  fat: number;
}

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type MealSlot = (typeof MEALS)[number];
export const MEAL_LABELS: Record<MealSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };

/** How much of a food: number of servings, with the serving's size when known. */
export interface Portion {
  name: string;
  serving: string;
  servingSize?: number;
  unit?: 'g' | 'ml';
  servings: number;
  /** Nutrition for one serving */
  per: Nutrients;
}

/** One ingredient of a custom meal: a copy of the food at the time it was added. */
export type MealPart = Portion;

export type Level = 'low' | 'moderate' | 'high';
export const LEVEL_NUTRIENTS = ['sugars', 'saturated-fat', 'fat', 'salt'] as const;
export type LevelNutrient = (typeof LEVEL_NUTRIENTS)[number];

/** What Open Food Facts knows about how healthy a product is. */
export interface FoodRating {
  /** Nutri-Score: a (best) to e */
  nutriscore?: 'a' | 'b' | 'c' | 'd' | 'e';
  /** NOVA group: 1 unprocessed … 4 ultra-processed */
  nova?: number;
  /** E-numbers, e.g. "E322" */
  additives?: string[];
  /** Per-100 g levels (UK traffic-light thresholds) */
  levels?: Partial<Record<LevelNutrient, Level>>;
}

export const NOVA_LABELS: Record<number, string> = {
  1: 'Unprocessed or minimally processed',
  2: 'Processed culinary ingredient',
  3: 'Processed',
  4: 'Ultra-processed',
};

export type ScoreLabel = 'Excellent' | 'Good' | 'Poor' | 'Bad';

const NUTRI_POINTS = { a: 100, b: 75, c: 50, d: 25, e: 0 };
const NOVA_POINTS: Record<number, number> = { 1: 100, 2: 80, 3: 50, 4: 0 };

/**
 * GymHub's 0–100 health score: 60% Nutri-Score, 25% processing (NOVA), 15% additives
 * (−20 each). Missing parts are left out and the rest re-weighted; without a
 * Nutri-Score there's no score, as nutrition is the backbone of it.
 */
export function foodScore(r?: FoodRating): { score: number; label: ScoreLabel } | null {
  if (!r?.nutriscore) return null;
  const parts: [points: number, weight: number][] = [[NUTRI_POINTS[r.nutriscore], 0.6]];
  if (r.nova && NOVA_POINTS[r.nova] != null) parts.push([NOVA_POINTS[r.nova], 0.25]);
  if (r.additives) parts.push([Math.max(0, 100 - 20 * r.additives.length), 0.15]);
  const weight = parts.reduce((a, [, w]) => a + w, 0);
  const score = Math.round(parts.reduce((a, [p, w]) => a + p * w, 0) / weight);
  return { score, label: score >= 75 ? 'Excellent' : score >= 50 ? 'Good' : score >= 25 ? 'Poor' : 'Bad' };
}

/** Something in "My foods": a scanned product, one typed in by hand, or a custom meal (has `parts`). */
export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  /** What one serving is, e.g. "1 bar", "1 portion (330 ml)", "100 g" */
  serving: string;
  /** Size of one serving in `unit`, when known — lets you log by weight */
  servingSize?: number;
  unit?: 'g' | 'ml';
  /** Nutrition for one serving */
  per: Nutrients;
  parts?: MealPart[];
  /** Health info, for scanned products */
  rating?: FoodRating;
  usedAt?: number;
}

/** A logged portion. Nutrition is copied in, so editing "My foods" later never rewrites your diary. */
export interface FoodLogEntry extends Portion {
  id: string;
  at: number;
  meal: MealSlot;
  itemId?: string;
}

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

const round1 = (n: number) => Math.round(n * 10) / 10;

export function scale(n: Nutrients, k: number): Nutrients {
  return { kcal: n.kcal * k, protein: n.protein * k, carbs: n.carbs * k, fat: n.fat * k };
}

export function add(a: Nutrients, b: Nutrients): Nutrients {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

/** Rounded for storage and display: whole kcal, macros to 0.1 g. */
export function tidy(n: Nutrients): Nutrients {
  return { kcal: Math.round(n.kcal), protein: round1(n.protein), carbs: round1(n.carbs), fat: round1(n.fat) };
}

export function entryTotal(e: { per: Nutrients; servings: number }): Nutrients {
  return scale(e.per, e.servings);
}

export function totalOf(entries: { per: Nutrients; servings: number }[]): Nutrients {
  return entries.reduce((sum, e) => add(sum, entryTotal(e)), ZERO);
}

/** Local midnight of the day containing `ms`. */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Midnight of the day `days` after the one starting at `day` (DST-safe). */
export function shiftDay(day: number, days: number): number {
  const d = new Date(day);
  d.setDate(d.getDate() + days);
  return startOfDay(d.getTime());
}

export function entriesOn(log: FoodLogEntry[], day: number): FoodLogEntry[] {
  const end = shiftDay(day, 1);
  return log.filter((e) => e.at >= day && e.at < end);
}

const MEAL_HOUR: Record<MealSlot, number> = { breakfast: 8, lunch: 13, snacks: 16, dinner: 19 };

/** Timestamp for a new entry: now when logging today, otherwise the meal's usual hour on that day. */
export function logTime(day: number, meal: MealSlot, now: number): number {
  if (day === startOfDay(now)) return now;
  const d = new Date(day);
  d.setHours(MEAL_HOUR[meal]);
  return d.getTime();
}

/** Breakfast before 11, lunch before 15, dinner from 17:30, snacks otherwise. */
export function mealForTime(ms: number): MealSlot {
  const d = new Date(ms);
  const h = d.getHours() + d.getMinutes() / 60;
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h >= 17.5 ? 'dinner' : 'snacks';
}

/** "1 bar", "1.5 × 1 bar", or by weight when the serving size is known, e.g. "150 g". */
export function describeAmount(p: Pick<Portion, 'servings' | 'serving' | 'servingSize' | 'unit'>): string {
  if (p.servingSize) return `${round1(p.servings * p.servingSize)} ${p.unit ?? 'g'}`;
  return p.servings === 1 ? p.serving : `${round1(p.servings)} × ${p.serving}`;
}

/** A portion of a food, copying what's needed so it stands on its own. */
export function portionOf(food: FoodItem, servings: number): Portion {
  const { name, serving, servingSize, unit, per } = food;
  return { name, serving, servingSize, unit, servings, per };
}

/** Nutrition per serving for a custom meal: the sum of its parts. */
export function mealPer(parts: MealPart[]): Nutrients {
  return tidy(totalOf(parts));
}

// Open Food Facts sends numbers as numbers or strings depending on the product.
const num = z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v), z.number().nonnegative()).optional().catch(undefined);

const OffResponse = z.object({
  status: z.number(),
  product: z
    .object({
      product_name: z.string().optional().catch(undefined),
      product_name_en: z.string().optional().catch(undefined),
      generic_name: z.string().optional().catch(undefined),
      brands: z.string().optional().catch(undefined),
      serving_size: z.string().optional().catch(undefined),
      serving_quantity: num,
      serving_quantity_unit: z.string().optional().catch(undefined),
      nutriments: z.record(z.string(), z.unknown()).optional().catch(undefined),
      nutriscore_grade: z.enum(['a', 'b', 'c', 'd', 'e']).optional().catch(undefined),
      nova_group: num,
      additives_tags: z.array(z.string()).optional().catch(undefined),
      nutrient_levels: z.record(z.string(), z.unknown()).optional().catch(undefined),
    })
    .optional(),
});

/** Fields to ask Open Food Facts for. */
export const OFF_FIELDS =
  'product_name,product_name_en,generic_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments,nutriscore_grade,nova_group,additives_tags,nutrient_levels';

/**
 * Turn an Open Food Facts product response into a food, per serving when the
 * pack says what a serving is, else per 100 g/ml. Returns null when the
 * product isn't in the database. `complete` is false when calories are missing,
 * so the form can ask for the label values.
 */
export function parseOffProduct(json: unknown, barcode: string): { food: Omit<FoodItem, 'id'>; complete: boolean } | null {
  const r = OffResponse.safeParse(json);
  if (!r.success || r.data.status !== 1 || !r.data.product) return null;
  const p = r.data.product;
  const n = p.nutriments ?? {};
  const get = (key: string) => num.parse(n[key]);

  const kJ = get('energy_100g');
  const kcal100 = get('energy-kcal_100g') ?? (kJ != null ? kJ / 4.184 : undefined);
  const per100: Nutrients = { kcal: kcal100 ?? 0, protein: get('proteins_100g') ?? 0, carbs: get('carbohydrates_100g') ?? 0, fat: get('fat_100g') ?? 0 };
  const unit = p.serving_quantity_unit === 'ml' || /\bml\b/i.test(p.serving_size ?? '') ? 'ml' : 'g';
  const size = p.serving_quantity && p.serving_quantity > 0 ? p.serving_quantity : undefined;

  let per: Nutrients;
  let serving: string;
  let servingSize: number;
  if (size && kcal100 != null) {
    per = scale(per100, size / 100);
    serving = p.serving_size?.trim() || `${size} ${unit}`;
    servingSize = size;
  } else {
    per = per100;
    serving = `100 ${unit}`;
    servingSize = 100;
  }
  const name = [p.product_name, p.product_name_en, p.generic_name].map((s) => s?.trim()).find(Boolean) ?? 'Unknown product';
  const brand = p.brands?.split(',')[0]?.trim() || undefined;
  const food: Omit<FoodItem, 'id'> = { name, brand, barcode, serving, servingSize, unit, per: tidy(per) };

  // Additive tags list sub-types too (e322 and e322i); keep the most general code.
  const codes = p.additives_tags?.map((t) => t.replace(/^en:e/i, 'E')).filter((c) => /^E\d/.test(c));
  const levels: FoodRating['levels'] = {};
  for (const k of LEVEL_NUTRIENTS) {
    const v = p.nutrient_levels?.[k];
    if (v === 'low' || v === 'moderate' || v === 'high') levels[k] = v;
  }
  const rating: FoodRating = {
    nutriscore: p.nutriscore_grade,
    nova: p.nova_group && p.nova_group >= 1 && p.nova_group <= 4 ? Math.round(p.nova_group) : undefined,
    additives: codes?.filter((c) => !codes.some((o) => o !== c && c.startsWith(o))),
    levels: Object.keys(levels).length ? levels : undefined,
  };
  if (Object.values(rating).some((v) => v !== undefined)) food.rating = rating;
  return { food, complete: kcal100 != null };
}

/** A product from a name search; open it by `code` to get its nutrition. */
export interface FoodSearchHit {
  code: string;
  name: string;
  brand?: string;
  /** Pack size, e.g. "500 g" */
  quantity?: string;
  nutriscore?: FoodRating['nutriscore'];
}

const OffHit = z.object({
  code: z.string().regex(/^\d{4,14}$/),
  product_name: z.string().optional().catch(undefined),
  product_name_en: z.string().optional().catch(undefined),
  brands: z.union([z.array(z.string()), z.string()]).optional().catch(undefined),
  quantity: z.string().optional().catch(undefined),
  nutriscore_grade: z.enum(['a', 'b', 'c', 'd', 'e']).optional().catch(undefined),
});

/** Fields to ask the Open Food Facts search for. */
export const OFF_SEARCH_FIELDS = 'code,product_name,product_name_en,brands,quantity,nutriscore_grade';

/** Read a search.openfoodfacts.org response, skipping hits with no name or barcode. */
export function parseOffSearch(json: unknown): FoodSearchHit[] {
  const hits = (json as { hits?: unknown })?.hits;
  if (!Array.isArray(hits)) return [];
  const out: FoodSearchHit[] = [];
  for (const raw of hits) {
    const h = OffHit.safeParse(raw);
    if (!h.success) continue;
    const name = [h.data.product_name, h.data.product_name_en].map((s) => s?.trim()).find(Boolean);
    if (!name) continue;
    const brands = typeof h.data.brands === 'string' ? h.data.brands.split(',') : (h.data.brands ?? []);
    // The search index tags brands with a language ("xx:Tesco").
    const brand = brands[0]?.replace(/^[a-z]{2}:/, '').trim() || undefined;
    out.push({ code: h.data.code, name, brand, quantity: h.data.quantity?.trim() || undefined, nutriscore: h.data.nutriscore_grade });
  }
  return out;
}

/** The user's words as a search query, with query syntax stripped, limited to a country when given. */
export function offSearchQuery(text: string, country?: string): string {
  // Lower case so AND/OR/NOT stay words, and drop characters the query language treats as operators.
  const words = text
    .toLowerCase()
    .replace(/[+\-!(){}[\]^"~*?:\\/&|<>=]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return country ? `${words} countries:"en:${country}"` : words;
}

// shortcut: a short list of countries; anywhere else searches worldwide. Add more if someone needs them.
const OFF_COUNTRIES: Record<string, string> = {
  GB: 'united-kingdom',
  IE: 'ireland',
  US: 'united-states',
  CA: 'canada',
  AU: 'australia',
  NZ: 'new-zealand',
  FR: 'france',
  DE: 'germany',
  ES: 'spain',
  IT: 'italy',
  NL: 'netherlands',
  BE: 'belgium',
  CH: 'switzerland',
};

/** Open Food Facts country for a device locale such as "en-GB", so local products come first. */
export function offCountry(locale: string): string | undefined {
  const region = locale.split(/[-_]/).slice(1).find((p) => /^[A-Z]{2}$/.test(p));
  return region ? OFF_COUNTRIES[region] : undefined;
}
