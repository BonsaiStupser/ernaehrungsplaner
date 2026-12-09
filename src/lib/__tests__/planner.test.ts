import { describe, expect, it } from 'vitest';
import { autoFill, canMove, categoryCounts, emptyWeek, fitsSlot, suggestionsFor } from '../planner';
import { applySwaps, convertAmount, swapOptions } from '../swap';
import { catalog } from './fixtures';
import { SLOTS } from '../../types';

const ctx = { catalog, recentWeeks: [], hiddenRecipes: [] };

describe('Automatische Planung', () => {
  it('füllt standardmäßig Mittag und Abend ohne doppelte Hauptgerichte', () => {
    const plan = autoFill(emptyWeek('2026-12-07'), ctx, 42);
    const mains: string[] = [];
    for (const d of plan.days) {
      expect(Object.keys(d).sort()).toEqual(['abend', 'mittag']);
      for (const s of ['mittag', 'abend'] as const) {
        const r = catalog.recipes.get(d[s]!.recipeId)!;
        expect(r.mealType).toBe('hauptgericht');
        mains.push(r.id);
      }
    }
    expect(new Set(mains).size).toBe(14);
    const counts = categoryCounts(plan, catalog);
    expect(counts.fettfisch).toBeGreaterThanOrEqual(2);
    expect(counts.vegetarisch).toBeGreaterThanOrEqual(2);
  });

  it('füllt auf Wunsch alle Plätze; Frühstück und Snack sind austauschbar', () => {
    const plan = autoFill(emptyWeek('2026-12-07'), ctx, 42, false, SLOTS);
    for (const d of plan.days) {
      for (const s of SLOTS) {
        const r = catalog.recipes.get(d[s]!.recipeId)!;
        expect(fitsSlot(r, s), `${s}: ${r.id}`).toBe(true);
      }
    }
    const snack = [...catalog.recipes.values()].find((r) => r.mealType === 'snack')!;
    const breakfast = [...catalog.recipes.values()].find((r) => r.mealType === 'fruehstueck')!;
    expect(fitsSlot(breakfast, 'snack')).toBe(true);
    expect(fitsSlot(snack, 'fruehstueck')).toBe(true);
    expect(fitsSlot(snack, 'abend')).toBe(false);
  });

  it('lässt beim Neu-Vorschlagen andere Mahlzeiten stehen', () => {
    const start = emptyWeek('2026-12-07');
    const snack = [...catalog.recipes.values()].find((r) => r.mealType === 'snack')!.id;
    start.days[0].snack = { recipeId: snack };
    const plan = autoFill(start, ctx, 5, true);
    expect(plan.days[0].snack!.recipeId).toBe(snack);
  });

  it('meidet Rezepte der letzten Wochen', () => {
    const first = autoFill(emptyWeek('2026-12-07'), ctx, 42);
    const ids = first.days.flatMap((d) => Object.values(d).map((e) => e!.recipeId));
    const next = autoFill(emptyWeek('2026-12-14'), { ...ctx, recentWeeks: [ids] }, 42);
    const repeated = next.days
      .flatMap((d) => Object.values(d).map((e) => e!.recipeId))
      .filter((id) => ids.includes(id));
    expect(repeated.length).toBeLessThanOrEqual(2);
  });

  it('begründet Vorschläge mit fehlenden Proteinquellen', () => {
    const [best] = suggestionsFor(emptyWeek('2026-12-07'), 0, 'abend', ctx, 1, 1);
    expect(best.reasons.join(' ')).toMatch(/fehlt diese Woche noch/);
  });

  it('ersetzt gesperrte Einträge nicht', () => {
    const start = emptyWeek('2026-12-07');
    const locked = [...catalog.recipes.values()].find((r) => r.mealType === 'hauptgericht')!.id;
    start.days[2].abend = { recipeId: locked, locked: true };
    const plan = autoFill(start, ctx, 7, true);
    expect(plan.days[2].abend!.recipeId).toBe(locked);
  });
});

describe('Drag & Drop', () => {
  const first = (t: string) => [...catalog.recipes.values()].find((r) => r.mealType === t)!.id;
  const main = first('hauptgericht');
  const snack = first('snack');
  const days = [
    { mittag: { recipeId: main }, snack: { recipeId: snack }, abend: { recipeId: main, locked: true } },
    { abend: { recipeId: main, cooked: true } },
    {},
  ];

  it('tauscht passende Mahlzeiten und verschiebt auf freie Plätze', () => {
    expect(canMove(days, [0, 'mittag'], [2, 'abend'], catalog.recipes)).toBe(true);
    expect(canMove(days, [0, 'snack'], [2, 'fruehstueck'], catalog.recipes)).toBe(true);
  });

  it('lässt Gesperrtes, Gekochtes und unpassende Plätze aus', () => {
    expect(canMove(days, [0, 'mittag'], [0, 'abend'], catalog.recipes)).toBe(false);
    expect(canMove(days, [0, 'mittag'], [1, 'abend'], catalog.recipes)).toBe(false);
    expect(canMove(days, [0, 'abend'], [2, 'abend'], catalog.recipes)).toBe(false);
    expect(canMove(days, [0, 'mittag'], [0, 'snack'], catalog.recipes)).toBe(false);
    expect(canMove(days, [0, 'mittag'], [0, 'mittag'], catalog.recipes)).toBe(false);
    expect(canMove(days, [2, 'mittag'], [0, 'mittag'], catalog.recipes)).toBe(false);
  });
});

describe('Zutatentausch', () => {
  it('erhält die Proteinmenge beim Tausch einer Proteinquelle', () => {
    const from = catalog.ingredients.get('haehnchenbrust')!;
    const to = catalog.ingredients.get('tofu')!;
    const amount = convertAmount(from, to, 200, 'protein');
    expect(Math.abs((to.nutrients.protein * amount) / 100 - (from.nutrients.protein * 200) / 100)).toBeLessThan(3);
  });

  it('schlägt Zutaten aus derselben Familie vor und wendet Tausch an', () => {
    const recipe = [...catalog.recipes.values()].find((r) =>
      r.ingredients.some((i) => i.ingredientId === 'haehnchenbrust'),
    )!;
    const ri = recipe.ingredients.find((i) => i.ingredientId === 'haehnchenbrust')!;
    const opts = swapOptions(ri, catalog);
    expect(opts.length).toBeGreaterThan(3);
    const swapped = applySwaps(recipe, [{ from: 'haehnchenbrust', to: opts[0].ingredient.id }], catalog);
    expect(swapped.some((i) => i.ingredientId === opts[0].ingredient.id)).toBe(true);
    expect(swapped.some((i) => i.ingredientId === 'haehnchenbrust')).toBe(false);
  });
});
