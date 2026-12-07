import type { Ingredient, IngredientGroup, IngredientSwap, PlanEntry, Recipe, RecipeIngredient, Role } from '../types';
import type { Catalog } from './catalog';

/** Gruppen, deren Zutaten sich gegenseitig ersetzen lassen. */
const SWAP_FAMILIES: IngredientGroup[][] = [
  ['gefluegel', 'rind', 'lamm', 'schwein', 'fettfisch', 'magerfisch', 'meeresfruechte', 'sojaprotein'],
  ['milchprodukt', 'proteinpulver'],
  ['ei'],
  ['kaese'],
  ['huelsenfrucht'],
  ['getreide', 'kartoffel', 'brot'],
  ['gemuese', 'blattsalat'],
  ['obst'],
  ['nuss-saat'],
  ['oel-fett'],
  ['kraeuter'],
  ['gewuerz'],
  ['wuerzsauce'],
  ['backzutat'],
];

export function swapFamily(group: IngredientGroup): IngredientGroup[] {
  return SWAP_FAMILIES.find((f) => f.includes(group)) ?? [group];
}

/**
 * Rechnet die Menge so um, dass die Funktion im Gericht erhalten bleibt:
 * Protein gleich viel Eiweiß, Beilage und Fett gleich viel Energie, Gemüse gleiches Gewicht.
 */
export function convertAmount(from: Ingredient, to: Ingredient, amount: number, role: Role): number {
  const fn = from.nutrients;
  const tn = to.nutrients;
  let factor = 1;
  if (role === 'protein' && fn.protein > 1 && tn.protein > 1) factor = fn.protein / tn.protein;
  else if ((role === 'carb' || role === 'fat') && fn.kcal > 10 && tn.kcal > 10) factor = fn.kcal / tn.kcal;
  const result = amount * factor;
  return Math.max(1, Math.round(result * 10) / 10);
}

/** Wendet Austausche auf die Zutatenliste eines Rezepts an. */
export function applySwaps(recipe: Recipe, swaps: IngredientSwap[] | undefined, catalog: Catalog): RecipeIngredient[] {
  if (!swaps?.length) return recipe.ingredients;
  return recipe.ingredients.map((ri) => {
    const swap = swaps.find((s) => s.from === ri.ingredientId);
    if (!swap) return ri;
    const from = catalog.ingredients.get(swap.from);
    const to = catalog.ingredients.get(swap.to);
    if (!from || !to) return ri;
    return {
      ...ri,
      ingredientId: to.id,
      amount: convertAmount(from, to, ri.amount, ri.role),
    };
  });
}

/** Zutatenliste einer geplanten Mahlzeit: Austausche und nur für diese Mahlzeit angepasste Mengen. */
export function applyEntry(
  recipe: Recipe,
  entry: Pick<PlanEntry, 'swaps' | 'amounts'> | undefined,
  catalog: Catalog,
): RecipeIngredient[] {
  const lines = applySwaps(recipe, entry?.swaps, catalog);
  const amounts = entry?.amounts;
  if (!amounts) return lines;
  return lines.map((ri, i) => {
    const amount = amounts[recipe.ingredients[i].ingredientId];
    return amount === undefined ? ri : { ...ri, amount };
  });
}

export interface SwapOption {
  ingredient: Ingredient;
  amount: number;
  /** 0 = sehr ähnlich, größer = unähnlicher */
  distance: number;
  note: string;
}

/** Profil pro 100 kcal (bzw. pro 100 g bei sehr energiearmen Zutaten) für den Ähnlichkeitsvergleich. */
function profile(i: Ingredient): number[] {
  const n = i.nutrients;
  const base = n.kcal > 40 ? 100 / n.kcal : 1;
  return [n.protein * base * 4, n.fat * base * 9, n.carbs * base * 4, n.fiber * base * 8];
}

export function swapOptions(ri: RecipeIngredient, catalog: Catalog, limit = 12): SwapOption[] {
  const from = catalog.ingredients.get(ri.ingredientId);
  if (!from) return [];
  const family = swapFamily(from.group);
  const p0 = profile(from);
  const options: SwapOption[] = [];
  for (const cand of catalog.ingredients.values()) {
    if (cand.id === from.id || !family.includes(cand.group)) continue;
    const p1 = profile(cand);
    const distance =
      Math.sqrt(p0.reduce((s, v, i) => s + (v - p1[i]) ** 2, 0)) / 100 + (cand.group === from.group ? 0 : 0.3);
    const amount = convertAmount(from, cand, ri.amount, ri.role);
    const d = cand.nutrients;
    const note =
      ri.role === 'protein'
        ? `gleiche Eiweißmenge (${Math.round((d.protein * amount) / 100)} g)`
        : ri.role === 'carb' || ri.role === 'fat'
          ? `gleiche Energie (${Math.round((d.kcal * amount) / 100)} kcal)`
          : 'gleiche Menge';
    options.push({ ingredient: cand, amount, distance, note });
  }
  return options.sort((a, b) => a.distance - b.distance).slice(0, limit);
}
