import { formatNumber } from '../lib/nutrition';
import { ingredientsNutrients } from '../lib/portions';
import { useCatalog, usePlateShares } from '../state/hooks';
import { RECIPE_SERVINGS } from '../types';

/**
 * Teller-kcal je Person für ein ganzes Rezept (Mengen für RECIPE_SERVINGS Portionen), aufgeteilt nach
 * Kalorienbedarf wie im Wochenplan. Bei nur einer Person: nichts (dann gilt „pro Portion“).
 */
export function PlateKcal({ ingredients }: { ingredients: { ingredientId: string; amount: number }[] }) {
  const catalog = useCatalog();
  const plates = usePlateShares();
  if (plates.length < 2) return null;
  // Wie im Plan: Rezept auf die Zahl der Personen umgerechnet, dann nach Anteil verteilt
  const total = ingredientsNutrients(ingredients, catalog).kcal * (plates.length / RECIPE_SERVINGS);
  return (
    <span className="plate-kcal">
      Auf dem Teller:{' '}
      {plates.map(({ person, share }, i) => (
        <span key={person.id}>
          {i > 0 && ' · '}
          {person.name} {Math.round(share * 100)} % ≈ {formatNumber(total * share)} kcal
        </span>
      ))}
    </span>
  );
}
