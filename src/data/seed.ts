import type { Ingredient, Recipe } from '../types';
import ingredients from './ingredients.json';
import recipes from './recipes.json';

/**
 * Startdaten für den allerersten Start und „Zurücksetzen“. Danach liegen alle Rezepte und Zutaten
 * in der Speicherdatei (localStorage bzw. Export) und werden nur noch dort geändert.
 *
 * - ingredients.json: erzeugt von scripts/build_ingredients.py (Nährwerte je 100 g)
 * - recipes.json: mitgelieferte Basisrezepte
 */
export const SEED_INGREDIENTS = ingredients as Ingredient[];
export const SEED_RECIPES = recipes as Recipe[];

const recipeById = new Map(SEED_RECIPES.map((r) => [r.id, r]));
const ingredientById = new Map(SEED_INGREDIENTS.map((i) => [i.id, i]));

export function seedRecipe(id: string): Recipe | undefined {
  const r = recipeById.get(id);
  return r && structuredClone(r);
}

export function seedIngredient(id: string): Ingredient | undefined {
  const i = ingredientById.get(id);
  return i && structuredClone(i);
}

export function seedRecipeMap(): Record<string, Recipe> {
  return Object.fromEntries(SEED_RECIPES.map((r) => [r.id, structuredClone(r)]));
}

export function seedIngredientMap(): Record<string, Ingredient> {
  return Object.fromEntries(SEED_INGREDIENTS.map((i) => [i.id, structuredClone(i)]));
}
