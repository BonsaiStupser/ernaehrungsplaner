import type { Ingredient, IngredientGroup, ProteinCategory, Recipe, Role } from '../types';

export const MEAL_LABEL: Record<Recipe['mealType'], string> = {
  fruehstueck: 'Frühstück',
  hauptgericht: 'Hauptgericht',
  snack: 'Snack',
};

export const ROLE_LABEL: Record<Role, string> = {
  protein: 'Protein',
  carb: 'Beilage',
  veg: 'Gemüse',
  fat: 'Fett',
  extra: 'Würze & Extras',
};

export const CATEGORY_LABEL: Record<string, string> = {
  gefluegel: 'Geflügel',
  rind: 'Rind',
  lamm: 'Lamm',
  schwein: 'Schwein',
  fettfisch: 'Fettfisch',
  magerfisch: 'Magerer Fisch',
  meeresfruechte: 'Meeresfrüchte',
  vegetarisch: 'Vegetarisch',
};

export const GROUP_LABEL: Record<IngredientGroup, string> = {
  gefluegel: 'Geflügel',
  rind: 'Rind',
  lamm: 'Lamm',
  schwein: 'Schwein',
  fettfisch: 'Fettfisch',
  magerfisch: 'Magerer Fisch',
  meeresfruechte: 'Meeresfrüchte',
  sojaprotein: 'Tofu & Tempeh',
  ei: 'Ei',
  milchprodukt: 'Milchprodukte',
  kaese: 'Käse',
  proteinpulver: 'Proteinpulver',
  huelsenfrucht: 'Hülsenfrüchte',
  getreide: 'Getreide & Nudeln',
  kartoffel: 'Kartoffeln',
  brot: 'Brot',
  gemuese: 'Gemüse',
  blattsalat: 'Blattsalat',
  obst: 'Obst',
  'nuss-saat': 'Nüsse & Saaten',
  'oel-fett': 'Öle & Fette',
  kraeuter: 'Kräuter',
  gewuerz: 'Gewürze',
  wuerzsauce: 'Saucen & Würzmittel',
  backzutat: 'Backzutaten',
  sonstiges: 'Sonstiges',
};

const GROUP_CATEGORY: Partial<Record<IngredientGroup, ProteinCategory>> = {
  gefluegel: 'gefluegel',
  rind: 'rind',
  lamm: 'lamm',
  schwein: 'schwein',
  fettfisch: 'fettfisch',
  magerfisch: 'magerfisch',
  meeresfruechte: 'meeresfruechte',
};

/** Proteinquelle eines Rezepts aus seiner Protein-Zutat (alles ohne Fleisch und Fisch: vegetarisch). */
export function categoryFor(ing: Ingredient): ProteinCategory {
  return GROUP_CATEGORY[ing.group] ?? 'vegetarisch';
}
