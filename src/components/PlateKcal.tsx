import { ingredientsNutrients, plateKcalText, sameShares } from '../lib/portions';
import { useCatalog, usePlateShares } from '../state/hooks';
import { RECIPE_SERVINGS } from '../types';

/**
 * kcal pro Teller für ein ganzes Rezept (Mengen für RECIPE_SERVINGS Portionen), aufgeteilt wie unter
 * „Personen“ eingestellt. Entfällt, wenn ein Teller genau eine Portion ist (zwei Personen, gleich viel).
 */
export function PlateKcal({ ingredients }: { ingredients: { ingredientId: string; amount: number }[] }) {
  const catalog = useCatalog();
  const plates = usePlateShares();
  // Wie im Plan: Rezept auf die Zahl der Personen umgerechnet, dann nach Anteil verteilt
  const scale = plates.length ? plates.length / RECIPE_SERVINGS : 1 / RECIPE_SERVINGS;
  const total = ingredientsNutrients(ingredients, catalog).kcal * scale;
  if (plates.length === RECIPE_SERVINGS && sameShares(plates)) return null;
  return <p className="muted small">Pro Teller: {plateKcalText(total, plates)}</p>;
}
