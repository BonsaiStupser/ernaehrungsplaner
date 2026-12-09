import { ingredientsNutrients, plateKcalText } from '../lib/portions';
import { useCatalog, usePlateShares } from '../state/hooks';
import { RECIPE_SERVINGS } from '../types';

/**
 * kcal pro Teller für ein ganzes Rezept (Mengen für RECIPE_SERVINGS Portionen), aufgeteilt wie unter
 * „Personen“ eingestellt; bei gleicher Aufteilung eine Zahl.
 */
export function PlateKcal({ ingredients }: { ingredients: { ingredientId: string; amount: number }[] }) {
  const catalog = useCatalog();
  const plates = usePlateShares();
  // Wie im Plan: Rezept auf die Zahl der Personen umgerechnet, dann nach Anteil verteilt
  const scale = plates.length ? plates.length / RECIPE_SERVINGS : 1 / RECIPE_SERVINGS;
  const total = ingredientsNutrients(ingredients, catalog).kcal * scale;
  return <span className="plate-kcal">Pro Teller: {plateKcalText(total, plates)}</span>;
}
