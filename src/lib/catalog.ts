import type { Ingredient, Recipe } from '../types';

/** Nachschlagewerk für Zutaten und Rezepte (Basisdaten + eigene Einträge). */
export interface Catalog {
  ingredients: Map<string, Ingredient>;
  recipes: Map<string, Recipe>;
}

export function buildCatalog(ingredients: Ingredient[], recipes: Recipe[]): Catalog {
  return {
    ingredients: new Map(ingredients.map((i) => [i.id, i])),
    recipes: new Map(recipes.map((r) => [r.id, r])),
  };
}

export function ingredientOf(catalog: Catalog, id: string): Ingredient | undefined {
  return catalog.ingredients.get(id);
}
