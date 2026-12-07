import { NUTRIENT_KEYS, type Ingredient, type NutrientKey, type Nutrients } from '../types';

export function zeroNutrients(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as Nutrients;
}

/** Nährstoffe einer Zutatenmenge (g). */
export function nutrientsFor(ingredient: Ingredient, grams: number): Nutrients {
  const out = zeroNutrients();
  const f = grams / 100;
  for (const k of NUTRIENT_KEYS) out[k] = (ingredient.nutrients[k] ?? 0) * f;
  return out;
}

export function addInto(target: Nutrients, add: Nutrients, factor = 1): Nutrients {
  for (const k of NUTRIENT_KEYS) target[k] += add[k] * factor;
  return target;
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const out = zeroNutrients();
  for (const n of list) addInto(out, n);
  return out;
}

export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const out = zeroNutrients();
  return addInto(out, n, factor);
}

export interface NutrientMeta {
  key: NutrientKey;
  label: string;
  unit: string;
  group: 'Energie & Makros' | 'Mineralstoffe' | 'Spurenelemente' | 'Vitamine' | 'Fettsäuren';
  decimals: number;
}

export const NUTRIENT_META: Record<NutrientKey, NutrientMeta> = {
  kcal: {
    key: 'kcal',
    label: 'Energie',
    unit: 'kcal',
    group: 'Energie & Makros',
    decimals: 0,
  },
  protein: {
    key: 'protein',
    label: 'Protein',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  fat: {
    key: 'fat',
    label: 'Fett',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  satFat: {
    key: 'satFat',
    label: 'gesättigte Fettsäuren',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  carbs: {
    key: 'carbs',
    label: 'Kohlenhydrate',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  sugar: {
    key: 'sugar',
    label: 'Zucker (gesamt)',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  fiber: {
    key: 'fiber',
    label: 'Ballaststoffe',
    unit: 'g',
    group: 'Energie & Makros',
    decimals: 0,
  },
  sodium: {
    key: 'sodium',
    label: 'Natrium',
    unit: 'mg',
    group: 'Mineralstoffe',
    decimals: 0,
  },
  potassium: {
    key: 'potassium',
    label: 'Kalium',
    unit: 'mg',
    group: 'Mineralstoffe',
    decimals: 0,
  },
  calcium: {
    key: 'calcium',
    label: 'Calcium',
    unit: 'mg',
    group: 'Mineralstoffe',
    decimals: 0,
  },
  magnesium: {
    key: 'magnesium',
    label: 'Magnesium',
    unit: 'mg',
    group: 'Mineralstoffe',
    decimals: 0,
  },
  phosphorus: {
    key: 'phosphorus',
    label: 'Phosphor',
    unit: 'mg',
    group: 'Mineralstoffe',
    decimals: 0,
  },
  iron: {
    key: 'iron',
    label: 'Eisen',
    unit: 'mg',
    group: 'Spurenelemente',
    decimals: 1,
  },
  zinc: {
    key: 'zinc',
    label: 'Zink',
    unit: 'mg',
    group: 'Spurenelemente',
    decimals: 1,
  },
  copper: {
    key: 'copper',
    label: 'Kupfer',
    unit: 'mg',
    group: 'Spurenelemente',
    decimals: 1,
  },
  manganese: {
    key: 'manganese',
    label: 'Mangan',
    unit: 'mg',
    group: 'Spurenelemente',
    decimals: 1,
  },
  selenium: {
    key: 'selenium',
    label: 'Selen',
    unit: 'µg',
    group: 'Spurenelemente',
    decimals: 0,
  },
  iodine: {
    key: 'iodine',
    label: 'Jod (Schätzwert)',
    unit: 'µg',
    group: 'Spurenelemente',
    decimals: 0,
  },
  vitA: {
    key: 'vitA',
    label: 'Vitamin A (RAE)',
    unit: 'µg',
    group: 'Vitamine',
    decimals: 0,
  },
  vitD: {
    key: 'vitD',
    label: 'Vitamin D',
    unit: 'µg',
    group: 'Vitamine',
    decimals: 1,
  },
  vitE: {
    key: 'vitE',
    label: 'Vitamin E',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 1,
  },
  vitK: {
    key: 'vitK',
    label: 'Vitamin K',
    unit: 'µg',
    group: 'Vitamine',
    decimals: 0,
  },
  vitC: {
    key: 'vitC',
    label: 'Vitamin C',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 0,
  },
  thiamin: {
    key: 'thiamin',
    label: 'Vitamin B1',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 1,
  },
  riboflavin: {
    key: 'riboflavin',
    label: 'Vitamin B2',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 1,
  },
  niacin: {
    key: 'niacin',
    label: 'Niacin (B3)',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 0,
  },
  pantothenic: {
    key: 'pantothenic',
    label: 'Pantothensäure (B5)',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 1,
  },
  vitB6: {
    key: 'vitB6',
    label: 'Vitamin B6',
    unit: 'mg',
    group: 'Vitamine',
    decimals: 1,
  },
  folate: {
    key: 'folate',
    label: 'Folat',
    unit: 'µg',
    group: 'Vitamine',
    decimals: 0,
  },
  vitB12: {
    key: 'vitB12',
    label: 'Vitamin B12',
    unit: 'µg',
    group: 'Vitamine',
    decimals: 1,
  },
  ala: {
    key: 'ala',
    label: 'Omega-3 ALA',
    unit: 'g',
    group: 'Fettsäuren',
    decimals: 1,
  },
  epaDha: {
    key: 'epaDha',
    label: 'Omega-3 EPA + DHA',
    unit: 'mg',
    group: 'Fettsäuren',
    decimals: 0,
  },
};

const numberFormats = new Map<number, Intl.NumberFormat>();
export function formatNumber(value: number, decimals = 0): string {
  let f = numberFormats.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', {
      maximumFractionDigits: decimals,
      minimumFractionDigits: 0,
    });
    numberFormats.set(decimals, f);
  }
  return f.format(value);
}

export function formatNutrient(key: NutrientKey, value: number): string {
  const meta = NUTRIENT_META[key];
  return `${formatNumber(value, meta.decimals)} ${meta.unit}`;
}

const euro = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
});
export function formatEuro(value: number): string {
  return euro.format(value);
}
