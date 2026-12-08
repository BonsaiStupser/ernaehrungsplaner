import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BASE_PLAN_START } from '../../data/defaults';
import { useStore } from '../../state/store';
import { BuilderView } from '../BuilderView';
import { DataView } from '../DataView';
import { IngredientsView } from '../IngredientsView';
import { MealPrepView } from '../MealPrepView';
import { PantryView } from '../PantryView';
import { PersonsView } from '../PersonsView';
import { RecipeDetail } from '../RecipeDetail';
import { RecipeEditor } from '../RecipeEditor';
import { RecipesView } from '../RecipesView';
import { ShoppingView } from '../ShoppingView';
import { WeekView } from '../WeekView';
import { IngredientDialog } from '../../components/IngredientDialog';
import { OffImportDialog } from '../../components/OffImportDialog';
import { offToIngredient } from '../../lib/off';
import { nutella } from '../../lib/__tests__/offFixtures';

const recipeId = Object.values(useStore.getState().plans[BASE_PLAN_START].days[0])[1]!.recipeId;

describe('Ansichten rendern ohne Fehler', () => {
  const cases: [string, () => React.ReactElement, string][] = [
    ['Wochenplan', () => <WeekView weekStart={BASE_PLAN_START} />, 'Wochenplan'],
    ['leere Woche', () => <WeekView weekStart="2027-03-01" />, 'wählen'],
    ['Einkauf', () => <ShoppingView weekStart={BASE_PLAN_START} />, 'Frischeinkauf'],
    ['Meal Prep', () => <MealPrepView weekStart={BASE_PLAN_START} />, 'Komplett vorkochen'],
    ['leere Meal-Prep-Woche', () => <MealPrepView weekStart="2027-03-01" />, 'noch nichts geplant'],
    ['Rezepte', () => <RecipesView />, 'Rezepte'],
    ['Rezept', () => <RecipeDetail id={recipeId} query={new URLSearchParams()} />, 'Zubereitung'],
    [
      'Rezept im Plan',
      () => <RecipeDetail id={recipeId} query={new URLSearchParams(`woche=${BASE_PLAN_START}&tag=0&slot=mittag`)} />,
      'Geplant für',
    ],
    ['Editor', () => <RecipeEditor id={recipeId} />, 'Rezept bearbeiten'],
    ['Neues Rezept', () => <RecipeEditor />, 'Neues Rezept'],
    ['Baukasten', () => <BuilderView />, 'Baukasten'],
    ['Vorrat', () => <PantryView />, 'Grundvorrat'],
    ['Personen', () => <PersonsView />, 'Berechnete Ziele'],
    ['Zutaten', () => <IngredientsView />, 'Zutaten'],
    ['Daten', () => <DataView />, 'Sicherung'],
    [
      'Open Food Facts',
      () => <OffImportDialog onClose={() => {}} onImport={() => {}} onExisting={() => {}} />,
      'Open Food Facts',
    ],
    [
      'Import ohne Vorlage',
      () => (
        <IngredientDialog initial={offToIngredient(nutella).ingredient} onClose={() => {}} note="Aus Open Food Facts" />
      ),
      'Nicht alle Nährstoffe sind bekannt',
    ],
  ];
  for (const [name, el, text] of cases) {
    it(name, () => {
      expect(renderToString(el())).toContain(text);
    });
  }
});
