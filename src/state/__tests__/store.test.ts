import { beforeEach, describe, expect, it } from 'vitest';
import { BASE_PLAN_START } from '../../data/defaults';
import { exportData, isAppData, useStore } from '../store';

beforeEach(() => useStore.getState().reset());

describe('Speicher', () => {
  it('startet mit dem 4-Wochen-Plan', () => {
    expect(Object.keys(useStore.getState().plans)).toHaveLength(4);
    expect(useStore.getState().plans[BASE_PLAN_START].days[0].mittag).toBeDefined();
  });

  it('bucht Vorrat nach Ablaufdatum aus und fasst Zugänge zusammen', () => {
    const s = useStore.getState();
    s.upsertPantry({ ingredientId: 'tofu', amount: 200, expires: '2026-12-20' });
    s.upsertPantry({ ingredientId: 'tofu', amount: 200, expires: '2026-12-10' });
    s.upsertPantry({ ingredientId: 'tofu', amount: 100, expires: '2026-12-10' });
    expect(useStore.getState().pantry).toHaveLength(2);
    s.consume([{ ingredientId: 'tofu', amount: 350 }]);
    const left = useStore.getState().pantry;
    expect(left).toEqual([{ ingredientId: 'tofu', amount: 150, expires: '2026-12-20' }]);
  });

  it('verschiebt und kopiert Mahlzeiten', () => {
    const s = useStore.getState();
    const lunch = s.plans[BASE_PLAN_START].days[0].mittag!.recipeId;
    const dinner = s.plans[BASE_PLAN_START].days[0].abend!.recipeId;
    s.moveEntry(BASE_PLAN_START, [0, 'mittag'], [0, 'abend']);
    expect(useStore.getState().plans[BASE_PLAN_START].days[0].abend!.recipeId).toBe(lunch);
    expect(useStore.getState().plans[BASE_PLAN_START].days[0].mittag!.recipeId).toBe(dinner);
    s.patchEntry(BASE_PLAN_START, 0, 'abend', { locked: true, cooked: true });
    s.copyWeek(BASE_PLAN_START, '2027-01-04');
    const copy = useStore.getState().plans['2027-01-04'].days[0].abend!;
    expect(copy).toMatchObject({ recipeId: lunch, locked: false, cooked: false });
  });

  it('exportiert und importiert alle Daten', () => {
    const s = useStore.getState();
    s.toggleFavorite('x');
    const data = JSON.parse(JSON.stringify(exportData()));
    expect(isAppData(data)).toBe(true);
    s.reset();
    expect(useStore.getState().favorites).toEqual([]);
    useStore.getState().importData(data);
    expect(useStore.getState().favorites).toEqual(['x']);
  });

  it('hat alle Rezepte und Zutaten in der Speicherdatei', () => {
    const data = exportData();
    expect(Object.keys(data.recipes).length).toBeGreaterThan(100);
    expect(data.ingredients.ei.name).toBeDefined();
  });

  it('blendet Basisrezepte aus, löscht eigene und setzt geänderte zurück', () => {
    const s = useStore.getState();
    const base = Object.values(s.recipes)[0];
    s.deleteRecipe(base.id);
    expect(useStore.getState().hiddenRecipes).toContain(base.id);
    expect(useStore.getState().recipes[base.id]).toBeDefined();
    s.restoreRecipe(base.id);
    expect(useStore.getState().hiddenRecipes).not.toContain(base.id);

    s.saveRecipe({ ...base, name: 'Geändert' });
    expect(useStore.getState().recipes[base.id]).toMatchObject({ name: 'Geändert', modified: true, origin: 'basis' });
    s.resetRecipe(base.id);
    expect(useStore.getState().recipes[base.id]).toEqual(base);

    s.saveRecipe({ ...base, id: 'eigen-1', origin: 'eigen' });
    s.deleteRecipe('eigen-1');
    expect(useStore.getState().recipes['eigen-1']).toBeUndefined();
  });

  it('ändert, setzt zurück und löscht Zutaten', () => {
    const s = useStore.getState();
    const ei = s.ingredients.ei;
    s.saveIngredient({ ...ei, shelfDays: 99 });
    expect(useStore.getState().ingredients.ei).toMatchObject({ shelfDays: 99, modified: true, custom: false });
    s.deleteIngredient('ei');
    expect(useStore.getState().ingredients.ei).toBeDefined();
    s.resetIngredient('ei');
    expect(useStore.getState().ingredients.ei).toEqual(ei);
    s.saveIngredient({ ...ei, id: 'mein-ei', custom: true });
    s.deleteIngredient('mein-ei');
    expect(useStore.getState().ingredients['mein-ei']).toBeUndefined();
  });
});
