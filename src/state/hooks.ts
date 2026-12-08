import { useMemo, useSyncExternalStore } from 'react';
import { buildCatalog, type Catalog } from '../lib/catalog';
import { computeWeek, personShares, type WeekResult } from '../lib/portions';
import { addDays, todayIso } from '../lib/dates';
import { emptyWeek, type PlannerContext } from '../lib/planner';
import type { Ingredient, Person, Recipe, WeekPlan } from '../types';
import { useStore } from './store';

/** Alle Zutaten aus der Speicherdatei, alphabetisch. */
export function useIngredients(): Ingredient[] {
  const all = useStore((s) => s.ingredients);
  return useMemo(() => Object.values(all).sort((a, b) => a.name.localeCompare(b.name, 'de')), [all]);
}

/** Alle sichtbaren Rezepte (Basisrezepte und eigene). */
export function useRecipes(includeHidden = false): Recipe[] {
  const all = useStore((s) => s.recipes);
  const hidden = useStore((s) => s.hiddenRecipes);
  return useMemo(() => {
    const list = Object.values(all);
    return includeHidden ? list : list.filter((r) => !hidden.includes(r.id));
  }, [all, hidden, includeHidden]);
}

/**
 * Katalog mit allen Rezepten (auch ausgeblendete, damit bestehende Pläne weiter rechnen)
 * und allen Zutaten.
 */
export function useCatalog(): Catalog {
  const ingredients = useIngredients();
  const recipes = useRecipes(true);
  return useMemo(() => buildCatalog(ingredients, recipes), [ingredients, recipes]);
}

export function useWeekPlan(weekStart: string): WeekPlan {
  const plan = useStore((s) => s.plans[weekStart]);
  return useMemo(() => plan ?? emptyWeek(weekStart), [plan, weekStart]);
}

export function useWeekResult(weekStart: string): {
  plan: WeekPlan;
  week: WeekResult;
  catalog: Catalog;
} {
  const plan = useWeekPlan(weekStart);
  const persons = useStore((s) => s.persons);
  const catalog = useCatalog();
  const week = useMemo(() => computeWeek(plan, persons, catalog), [plan, persons, catalog]);
  return { plan, week, catalog };
}

/** Kontext für Vorschläge und automatisches Füllen. */
export function usePlannerContext(weekStart: string): PlannerContext {
  const catalog = useCatalog();
  const persons = useStore((s) => s.persons);
  const pantry = useStore((s) => s.pantry);
  const plans = useStore((s) => s.plans);
  const hiddenRecipes = useStore((s) => s.hiddenRecipes);
  const favorites = useStore((s) => s.favorites);
  return useMemo(() => {
    const recentWeeks = [1, 2, 3].map((n) => {
      const p = plans[addDays(weekStart, -7 * n)];
      return p ? p.days.flatMap((d) => Object.values(d).map((e) => e!.recipeId)) : [];
    });
    return {
      catalog,
      persons,
      pantry,
      recentWeeks,
      hiddenRecipes,
      favorites,
      today: todayIso(),
    };
  }, [catalog, persons, pantry, plans, hiddenRecipes, favorites, weekStart]);
}

/** Handy und Tablet: bis 900 px zeigen Wochenplan und Navigation eine eigene Ansicht. */
export const PHONE_QUERY = '(max-width: 900px)';

/** true, solange die Media Query zutrifft (ohne Browser, z. B. in Tests: false). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches,
    () => false,
  );
}

/** Telleranteil jeder Person nach heutigem Kalorienbedarf (für Rezeptliste, Baukasten und Editor). */
export function usePlateShares(): { person: Person; share: number }[] {
  const persons = useStore((s) => s.persons);
  const catalog = useCatalog();
  return useMemo(() => {
    const { shares } = personShares(persons, todayIso(), catalog);
    return persons.map((person, i) => ({ person, share: shares[i] }));
  }, [persons, catalog]);
}
