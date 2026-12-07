import { RECIPE_SERVINGS, type Recipe } from '../types';
import type { Catalog } from './catalog';
import { ingredientsNutrients } from './portions';

export type TipLevel = 'gut' | 'hinweis' | 'warnung';

export interface Tip {
  id: string;
  level: TipLevel;
  title: string;
  text: string;
  /** Rezept-IDs, die das Problem beheben könnten */
  recipes?: string[];
}

/** Hinweise zu einem einzelnen Rezept (Editor und Baukasten). */
export function recipeTips(recipe: Recipe, catalog: Catalog): Tip[] {
  const tips: Tip[] = [];
  // Bewertet wird eine Portion (Rezeptmengen gelten für RECIPE_SERVINGS Portionen)
  const perPortion = recipe.ingredients.map((i) => ({ ...i, amount: i.amount / RECIPE_SERVINGS }));
  const n = ingredientsNutrients(perPortion, catalog);
  const byRole = (role: string) =>
    Math.round(perPortion.filter((i) => i.role === role).reduce((s, i) => s + i.amount, 0));
  const groups = recipe.ingredients.map((i) => catalog.ingredients.get(i.ingredientId)?.group);

  if (recipe.mealType === 'hauptgericht') {
    const veg = byRole('veg');
    if (veg < 200)
      tips.push({
        id: 'veg',
        level: 'hinweis',
        title: 'Wenig Gemüse',
        text: `Nur ${veg} g Gemüse pro Portion – Ziel sind 250–300 g pro Hauptmahlzeit (halber Teller).`,
      });
    if (n.protein < 35)
      tips.push({
        id: 'prot',
        level: 'hinweis',
        title: 'Wenig Protein',
        text: `${Math.round(n.protein)} g Protein pro Portion – 30–50 g pro Hauptmahlzeit sättigen gut und verteilen das Eiweiß über den Tag.`,
      });
    if (!recipe.ingredients.some((i) => i.role === 'carb'))
      tips.push({
        id: 'carb',
        level: 'hinweis',
        title: 'Keine Sättigungsbeilage',
        text: 'Ohne Brot, Reis, Kartoffeln oder Nudeln sättigt das Gericht oft weniger – eine Beilage ergänzen?',
      });
  }
  if (!recipe.ingredients.some((i) => i.role === 'protein'))
    tips.push({
      id: 'noprot',
      level: 'warnung',
      title: 'Keine Proteinkomponente markiert',
      text: 'Markiere die Hauptproteinquelle mit der Rolle „Protein“, damit der Wochenplan die Proteinquellen abwechseln kann.',
    });
  if (n.fiber < (recipe.mealType === 'hauptgericht' ? 8 : 4))
    tips.push({
      id: 'fiber',
      level: 'hinweis',
      title: 'Wenig Ballaststoffe',
      text: `${Math.round(n.fiber)} g – Vollkorn, Hülsenfrüchte oder mehr Gemüse ergänzen.`,
    });
  // Nur sehr salzige Gerichte erwähnen; normale Rezepte werden normal gesalzen
  if (n.sodium > 1500)
    tips.push({
      id: 'salt',
      level: 'hinweis',
      title: 'Salzig',
      text: `${Math.round(n.sodium)} mg Natrium pro Portion (≈ ${((n.sodium * 2.54) / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} g Salz) – deutlich über einer normal gesalzenen Portion.`,
    });
  const ironRich = n.iron > 4 && groups.some((g) => g === 'huelsenfrucht' || g === 'getreide' || g === 'blattsalat');
  if (ironRich && n.vitC < 25)
    tips.push({
      id: 'ironc',
      level: 'hinweis',
      title: 'Eisenaufnahme verbessern',
      text: 'Pflanzliches Eisen wird mit Vitamin C besser aufgenommen – Paprika, Zitrone oder Kiwi ergänzen.',
    });
  if (!recipe.ingredients.some((i) => i.role === 'fat') && n.vitA > 300)
    tips.push({
      id: 'fat',
      level: 'hinweis',
      title: 'Etwas Fett ergänzen',
      text: 'Fettlösliche Vitamine (A, D, E, K) brauchen etwas Öl, Nüsse oder Käse.',
    });
  if (!tips.length)
    tips.push({
      id: 'ok',
      level: 'gut',
      title: 'Ausgewogenes Rezept',
      text: 'Protein, Gemüse, Ballaststoffe und Salz liegen im empfohlenen Bereich.',
    });
  return tips;
}
