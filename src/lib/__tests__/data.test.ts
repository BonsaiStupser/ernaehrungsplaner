import { describe, expect, it } from 'vitest';
import { buildBasePlan } from '../../data/basePlan';
import { SEED_RECIPES } from '../../data/seed';
import { addDays } from '../dates';
import { catalog } from './fixtures';

describe('Basisdaten', () => {
  it('verwendet nur bekannte Zutaten', () => {
    const missing = SEED_RECIPES.flatMap((r) =>
      r.ingredients.filter((i) => !catalog.ingredients.has(i.ingredientId)).map((i) => `${r.id}: ${i.ingredientId}`),
    );
    expect(missing).toEqual([]);
  });

  it('hat eindeutige Rezept-IDs, Kochschritte und eine Proteinkomponente', () => {
    const ids = SEED_RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of SEED_RECIPES) {
      expect(r.steps.length, r.id).toBeGreaterThan(0);
      expect(
        r.ingredients.some((i) => i.role === 'protein'),
        r.id,
      ).toBe(true);
    }
  });

  it('plant vier vollständige Wochen mit vorhandenen Rezepten', () => {
    const plans = buildBasePlan('2026-12-07', addDays);
    expect(plans).toHaveLength(4);
    for (const p of plans) {
      for (const d of p.days) {
        expect(Object.keys(d)).toHaveLength(4);
        for (const e of Object.values(d)) expect(catalog.recipes.has(e!.recipeId), e!.recipeId).toBe(true);
      }
    }
  });
});
