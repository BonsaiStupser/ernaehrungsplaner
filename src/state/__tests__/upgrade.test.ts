import { describe, expect, it } from 'vitest';
import { DATA_VERSION, upgrade } from '../store';
import { DEFAULT_SHOPPING } from '../../data/defaults';
import { SEED_INGREDIENTS, SEED_RECIPES } from '../../data/seed';
import type { Ingredient, Person, Recipe } from '../../types';

describe('Ältere Daten', () => {
  it('verlegt den Haupteinkauf von Sonntag auf Samstag und benennt Rezepte um', () => {
    const old = upgrade({
      shopping: { ...DEFAULT_SHOPPING, mainTripDay: -1 },
      favorites: ['lamm-koefte-couscous', 'putenhack-chili'],
      plans: {
        '2026-12-07': {
          weekStart: '2026-12-07',
          days: [{ abend: { recipeId: 'lamm-koefte-couscous', locked: true } }, {}, {}, {}, {}, {}, {}],
        },
      },
    });
    expect(old.shopping!.mainTripDay).toBe(-2);
    expect(old.favorites).toEqual(['rinder-koefte-couscous', 'haehnchen-chili']);
    expect(old.plans!['2026-12-07'].days[0].abend).toEqual({ recipeId: 'rinder-koefte-couscous', locked: true });
    expect(upgrade({ shopping: { ...DEFAULT_SHOPPING, mainTripDay: 1 } }).shopping!.mainTripDay).toBe(1);
  });

  it('Version 3: übernimmt alle Startdaten und behält eigene und geänderte Rezepte und Zutaten', () => {
    const base = SEED_RECIPES[0];
    const changed: Recipe = { ...base, ingredients: [{ ingredientId: 'ei', amount: 999, role: 'protein' }] };
    const own: Recipe = { ...base, id: 'eigen-abc', name: 'Mein Rezept', origin: 'eigen' };
    const ing = SEED_INGREDIENTS.find((i) => i.id === 'gurke')!;
    const changedIng: Ingredient = { ...ing, shelfDays: 3, custom: false };
    const ownIng: Ingredient = { ...ing, id: 'z-sahne', name: 'Sahne', custom: true };
    const out = upgrade({
      version: 2,
      recipes: { [base.id]: changed, [own.id]: own },
      ingredients: { gurke: changedIng, 'z-sahne': ownIng },
      hiddenRecipes: [SEED_RECIPES[1].id],
    });
    expect(out.version).toBe(DATA_VERSION);
    expect(Object.keys(out.recipes!)).toHaveLength(SEED_RECIPES.length + 1);
    // Version 4 verdoppelt eigene und geänderte Mengen (2 Portionen)
    expect(out.recipes![base.id]).toEqual({
      ...changed,
      ingredients: [{ ingredientId: 'ei', amount: 1998, role: 'protein' }],
      origin: 'basis',
      modified: true,
    });
    expect(out.recipes![own.id]).toEqual({
      ...own,
      ingredients: own.ingredients.map((i) => ({ ...i, amount: Math.round(i.amount * 200) / 100 })),
    });
    expect(out.recipes![SEED_RECIPES[1].id]).toEqual(SEED_RECIPES[1]);
    expect(out.hiddenRecipes).toEqual([SEED_RECIPES[1].id]);
    expect(Object.keys(out.ingredients!)).toHaveLength(SEED_INGREDIENTS.length + 1);
    expect(out.ingredients!.gurke).toEqual({ ...changedIng, modified: true });
    expect(out.ingredients!['z-sahne']).toEqual(ownIng);
  });

  it('Version 4: verdoppelt Mengen, außer was schon für zwei eingetragen war', () => {
    const r = (id: string, ings: [string, number][]): Recipe => ({
      ...SEED_RECIPES[0],
      id,
      origin: 'basis',
      modified: true,
      ingredients: ings.map(([ingredientId, amount]) => ({ ingredientId, amount, role: 'protein' })),
    });
    const out = upgrade({
      version: 3,
      recipes: {
        'schweinefilet-senf-joghurt-rosenkohl': r('schweinefilet-senf-joghurt-rosenkohl', [
          ['schweinefilet', 620],
          ['z-sahne', 200],
          ['kartoffeln', 250],
        ]),
        'rinderhack-linsen-bolognese': r('rinderhack-linsen-bolognese', [
          ['rinderhack', 250],
          ['vknudeln', 125],
        ]),
        [SEED_RECIPES[2].id]: { ...SEED_RECIPES[2], ingredients: [{ ingredientId: 'ei', amount: 1, role: 'protein' }] },
      },
    });
    const all = out.recipes as Record<string, Recipe>;
    const amounts = (id: string) => all[id].ingredients.map((i) => i.amount);
    expect(amounts('schweinefilet-senf-joghurt-rosenkohl')).toEqual([620, 200, 500]);
    expect(amounts('rinderhack-linsen-bolognese')).toEqual([500, 250]);
    // unverändertes Basisrezept kommt aus den Startdaten
    expect(all[SEED_RECIPES[2].id]).toEqual(SEED_RECIPES[2]);
  });

  it('Version 5: Couscous statt Bulgur, normale Salzmengen und ganze Packungen auch in geänderten Rezepten', () => {
    const seedIng = (id: string) => SEED_INGREDIENTS.find((i) => i.id === id)!;
    const bulgur: Ingredient = { ...seedIng('couscous'), id: 'bulgur', name: 'Bulgur' };
    const recipe: Recipe = {
      ...SEED_RECIPES[0],
      id: 'gefuellte-paprika-linsen-bulgur-feta',
      name: 'Gefüllte Paprika mit Linsen, Bulgur und Feta',
      origin: 'basis',
      modified: true,
      steps: ['Bulgur mit der gleichen Menge kochendem Wasser 10 Minuten quellen lassen.'],
      tips: 'Schmeckt auch kalt. Salz sparen: Mehr Kräuter nehmen.',
      ingredients: [
        { ingredientId: 'bulgur', amount: 120, role: 'carb' },
        { ingredientId: 'jodsalz', amount: 1.2, role: 'extra' },
        { ingredientId: 'haehnchenbrust', amount: 300, role: 'protein' },
        { ingredientId: 'zucchini', amount: 400, role: 'veg' },
        { ingredientId: 'paprika', amount: 300, role: 'veg' },
      ],
    };
    const unchanged = SEED_RECIPES.find((r) => r.id === 'haehnchen-paella')!;
    const out = upgrade({
      version: 4,
      recipes: { [recipe.id]: recipe, 'haehnchen-paella': { ...unchanged, ingredients: [] } },
      ingredients: {
        bulgur,
        rinderhack: { ...seedIng('rinderhack'), name: 'Rinderhackfleisch (max. 10 % Fett)' },
        gurke: { ...seedIng('gurke'), shelfDays: 3, modified: true },
      },
      pantry: [{ ingredientId: 'bulgur', amount: 300 }],
      favorites: ['gefuellte-paprika-linsen-bulgur-feta'],
      plans: {
        '2026-12-07': {
          weekStart: '2026-12-07',
          days: [
            {
              abend: {
                recipeId: 'gefuellte-paprika-linsen-bulgur-feta',
                swaps: [{ from: 'bulgur', to: 'quinoa' }],
              },
            },
            {},
            {},
            {},
            {},
            {},
            {},
          ],
        },
      },
    });
    const id = 'gefuellte-paprika-linsen-couscous-feta';
    const r = out.recipes![id];
    expect(r.name).toBe('Gefüllte Paprika mit Linsen, Couscous und Feta');
    expect(r.steps).toEqual([
      'Couscous mit der gleichen Menge kochendem Wasser übergießen und zugedeckt 5 Minuten quellen lassen.',
    ]);
    expect(r.tips).toBe('Schmeckt auch kalt.');
    expect(r.ingredients.map((i) => [i.ingredientId, i.amount])).toEqual([
      ['couscous', 120], // Lagerware: bleibt
      ['jodsalz', 2], // gekürzte Startmenge → normal
      ['haehnchenbrust', 400], // Fleisch: ganze Packung, auch über 25 %
      ['zucchini', 500], // Frisches: ganze Packungen, höchstens ±25 %
      ['paprika', 300], // Rest wäre > 25 %: bleibt, im Plan je Mahlzeit anpassbar
    ]);
    // geändertes Basisrezept bleibt geändert, unverändertes kommt aus den neuen Startdaten
    expect(r.modified).toBe(true);
    expect(out.recipes!['haehnchen-paella']).toEqual(unchanged);
    expect(out.favorites).toEqual([id]);
    expect(out.plans!['2026-12-07'].days[0].abend).toEqual({
      recipeId: id,
      swaps: [{ from: 'couscous', to: 'quinoa' }],
    });
    expect(out.pantry).toEqual([{ ingredientId: 'couscous', amount: 300 }]);
    expect(out.ingredients!.bulgur).toBeUndefined();
    expect(out.ingredients!.rinderhack.name).toBe('Rinderhackfleisch');
    expect(out.ingredients!.gurke.shelfDays).toBe(3);
  });

  it('Version 6: normale statt Light-Produkte', () => {
    const seedIng = (id: string) => SEED_INGREDIENTS.find((i) => i.id === id)!;
    const pizza = SEED_RECIPES.find((r) => r.id === 'vollkornpizza-haehnchen')!;
    const mine: Recipe = { ...pizza, id: 'eigen-pizza', name: 'Pizza mit Mozzarella light', origin: 'eigen' };
    const out = upgrade({
      version: 5,
      ingredients: {
        mozzarella: { ...seedIng('mozzarella'), name: 'Mozzarella light' },
        gurke: { ...seedIng('gurke'), shelfDays: 3, modified: true },
      },
      recipes: {
        'huevos-rancheros-light': {
          ...SEED_RECIPES.find((r) => r.id === 'huevos-rancheros')!,
          id: 'huevos-rancheros-light',
        },
        [mine.id]: mine,
      },
      favorites: ['huevos-rancheros-light'],
    });
    expect(out.ingredients!.mozzarella.name).toBe('Mozzarella');
    expect(out.ingredients!.gurke.shelfDays).toBe(3);
    expect(out.recipes!['huevos-rancheros']).toEqual(SEED_RECIPES.find((r) => r.id === 'huevos-rancheros'));
    expect(out.recipes!['eigen-pizza'].name).toBe('Pizza mit Mozzarella');
    expect(out.favorites).toEqual(['huevos-rancheros']);
  });

  it('Version 7: ohne Märkte, Meal Prep, Teller-Gewicht und Gewichtsverlauf', () => {
    const gurke = SEED_INGREDIENTS.find((i) => i.id === 'gurke')!;
    const base = SEED_RECIPES[0];
    const mine: Recipe = { ...base, id: 'eigen-x', origin: 'eigen', tags: ['meal-prep', 'schnell'] };
    const old = {
      version: 6,
      ingredients: {
        gurke: {
          ...gurke,
          modified: true,
          packs: [
            { store: 'Aldi', amount: 400, price: 0.79 },
            { store: 'Lidl', amount: 400, price: 0.69 },
            { store: 'Rewe', amount: 200, price: 0.5 },
          ],
        },
      },
      recipes: { [mine.id]: mine },
      shopping: { ...DEFAULT_SHOPPING, store: 'Lidl', prepLateWeekEarly: true },
      persons: [{ id: 'p1', weightLog: [{ date: '2026-12-01', kg: 80 }], vegFactor: 1, extras: [] }],
      plans: {
        '2026-12-07': {
          weekStart: '2026-12-07',
          days: [{ abend: { recipeId: base.id, cookedWeight: 1400, potWeight: 300, cooked: true } }],
        },
      },
    } as unknown as Parameters<typeof upgrade>[0];
    const out = upgrade(old);
    expect(out.version).toBe(DATA_VERSION);
    expect(out.ingredients!.gurke.packs).toEqual([
      { amount: 200, price: 0.5 },
      { amount: 400, price: 0.69 },
    ]);
    expect(out.ingredients!.tomate.packs.every((p) => !('store' in p))).toBe(true);
    expect(out.recipes!['eigen-x'].tags).toEqual(['schnell']);
    expect(out.shopping).toEqual(DEFAULT_SHOPPING);
    expect(out.persons![0]).toEqual({ id: 'p1', extras: [] });
    expect(out.plans!['2026-12-07'].days[0].abend).toEqual({ recipeId: base.id, cooked: true });
  });

  it('Version 8: Pute und Hähnchen in 400-g-Packungen', () => {
    const seedIng = (id: string) => SEED_INGREDIENTS.find((i) => i.id === id)!;
    const wrap = SEED_RECIPES.find((r) => r.id === 'puten-wrap-hummus')!;
    const meat = (r: Recipe) =>
      r.ingredients.filter((i) => i.role === 'protein').map((i) => [i.ingredientId, i.amount]);
    const withMeat = (r: Recipe, amounts: [string, number][]): Recipe => ({
      ...r,
      ingredients: [
        ...amounts.map(([ingredientId, amount]) => ({ ingredientId, amount, role: 'protein' as const })),
        ...r.ingredients.filter((i) => i.role !== 'protein'),
      ],
    });
    const out = upgrade({
      version: 7,
      ingredients: {
        putenbrust: { ...seedIng('putenbrust'), packs: [{ amount: 800, price: 7.19 }] },
        haehnchenbrust: { ...seedIng('haehnchenbrust'), packs: [{ amount: 500, price: 5 }], modified: true },
      },
      recipes: {
        // unverändertes Basisrezept mit alter Menge → aus den Startdaten
        [wrap.id]: withMeat(wrap, [['putenbrust', 800]]),
        // geändert: alte Packungsmengen werden 400 g, andere Mengen bleiben
        'mein-wrap': withMeat({ ...wrap, id: 'mein-wrap', origin: 'eigen' }, [
          ['putenbrust', 800],
          ['haehnchenbrust', 600],
        ]),
        'mein-anderer': withMeat({ ...wrap, id: 'mein-anderer', origin: 'eigen' }, [['putenbrust', 500]]),
      },
      plans: {
        '2026-12-07': {
          weekStart: '2026-12-07',
          days: [{ abend: { recipeId: wrap.id, amounts: { putenbrust: 700 } } }],
        },
      },
    });
    expect(out.ingredients!.putenbrust.packs).toEqual([{ amount: 400, price: 4.99 }]);
    expect(out.ingredients!.haehnchenbrust.packs).toEqual([{ amount: 500, price: 5 }]);
    expect(out.recipes![wrap.id]).toEqual(wrap);
    expect(meat(wrap)).toEqual([['putenbrust', 400]]);
    expect(meat(out.recipes!['mein-wrap'])).toEqual([
      ['putenbrust', 400],
      ['haehnchenbrust', 400],
    ]);
    expect(meat(out.recipes!['mein-anderer'])).toEqual([['putenbrust', 500]]);
    expect(out.plans!['2026-12-07'].days[0].abend!.amounts).toEqual({ putenbrust: 700 });
  });

  it('Version 9: Hähnchen statt Putenhack', () => {
    const seedIng = (id: string) => SEED_INGREDIENTS.find((i) => i.id === id)!;
    const chili = SEED_RECIPES.find((r) => r.id === 'haehnchen-chili')!;
    const putenhack: Ingredient = { ...seedIng('haehnchenbrust'), id: 'putenhack', name: 'Putenhackfleisch' };
    const oldChili: Recipe = {
      ...chili,
      id: 'putenhack-chili',
      name: 'Chili mit Putenhack, Kidneybohnen, Mais und Joghurt-Topping',
      steps: ['Öl in einem Topf erhitzen, Putenhack krümelig anbraten (5 Minuten).'],
      ingredients: chili.ingredients.map((i) =>
        i.ingredientId === 'haehnchenbrust' ? { ...i, ingredientId: 'putenhack' } : i,
      ),
    };
    const old: Parameters<typeof upgrade>[0] = {
      version: 8,
      ingredients: { putenhack },
      recipes: {
        'putenhack-chili': oldChili,
        'mein-chili': { ...oldChili, id: 'mein-chili', origin: 'eigen' },
      },
      pantry: [{ ingredientId: 'putenhack', amount: 200 }],
      favorites: ['putenhack-chili'],
      plans: {
        '2026-12-07': {
          weekStart: '2026-12-07',
          days: [
            {
              mittag: { recipeId: 'putenhack-chili', amounts: { putenhack: 500 } },
              abend: { recipeId: 'mein-chili', swaps: [{ from: 'putenhack', to: 'tofu' }] },
            },
          ],
        },
      },
    };
    const out = upgrade(old);
    expect(out.ingredients!.putenhack).toBeUndefined();
    expect(out.recipes!['putenhack-chili']).toBeUndefined();
    expect(out.recipes!['haehnchen-chili']).toEqual(chili);
    const mine = out.recipes!['mein-chili'];
    expect(mine.name).toBe('Chili mit Hähnchen, Kidneybohnen, Mais und Joghurt-Topping');
    expect(mine.steps).toEqual(['Öl in einem Topf erhitzen, Hähnchenwürfel rundum anbraten (5 Minuten).']);
    expect(mine.ingredients.some((i) => i.ingredientId === 'putenhack')).toBe(false);
    expect(out.pantry).toEqual([{ ingredientId: 'haehnchenbrust', amount: 200 }]);
    expect(out.favorites).toEqual(['haehnchen-chili']);
    expect(out.plans!['2026-12-07'].days[0]).toEqual({
      mittag: { recipeId: 'haehnchen-chili', amounts: { haehnchenbrust: 500 } },
      abend: { recipeId: 'mein-chili', swaps: [{ from: 'haehnchenbrust', to: 'tofu' }] },
    });

    // selbst geänderter Putenhack bleibt als eigene Zutat
    const kept = upgrade({ ...old, ingredients: { putenhack: { ...putenhack, modified: true } } });
    expect(kept.ingredients!.putenhack).toMatchObject({ custom: true, modified: false });
    expect(kept.recipes!['mein-chili'].ingredients.some((i) => i.ingredientId === 'putenhack')).toBe(true);
  });

  it('Version 9: eigene Aktivitätswerte werden zur nächsten Stufe', () => {
    const person = (id: string, pal: number) => ({ id, pal, extras: [] }) as unknown as Person;
    const out = upgrade({ version: 8, persons: [person('p1', 1.55), person('p2', 1.75), person('p3', 1.68)] });
    expect(out.persons!.map((p) => p.pal)).toEqual([1.5, 1.75, 1.75]);
  });

  it('Version 10: griechischer Joghurt im 150-g-Becher', () => {
    const seedIng = (id: string) => SEED_INGREDIENTS.find((i) => i.id === id)!;
    const snack = SEED_RECIPES.find((r) => r.id === 'griech-joghurt-apfel-zimt')!;
    const yogurt = (r: Recipe) => r.ingredients.find((i) => i.ingredientId === 'griechjoghurt')!.amount;
    const withYogurt = (r: Recipe, amount: number): Recipe => ({
      ...r,
      ingredients: r.ingredients.map((i) => (i.ingredientId === 'griechjoghurt' ? { ...i, amount } : i)),
    });
    const gyros = SEED_RECIPES.find((r) => r.id === 'puten-gyros-tzatziki')!;
    const out = upgrade({
      version: 9,
      ingredients: {
        griechjoghurt: { ...seedIng('griechjoghurt'), packs: [{ amount: 500, price: 1.99 }], modified: true },
      },
      recipes: {
        // unverändert → aus den Startdaten
        [snack.id]: withYogurt(snack, 500),
        // geändert: alte Startmenge wird angepasst, eigene Menge bleibt
        [gyros.id]: { ...withYogurt(gyros, 200), modified: true },
        'mein-snack': { ...withYogurt(snack, 500), id: 'mein-snack', origin: 'eigen' },
        'shakshuka-feta': {
          ...withYogurt(
            SEED_RECIPES.find((r) => r.id === 'shakshuka-feta')!,
            250,
          ),
          modified: true,
        },
      },
    });
    expect(out.ingredients!.griechjoghurt.packs).toEqual([
      { amount: 150, price: 0.59 },
      { amount: 500, price: 1.99 },
    ]);
    expect(yogurt(snack)).toBe(300);
    expect(out.recipes![snack.id]).toEqual(snack);
    expect(yogurt(out.recipes![gyros.id])).toBe(150);
    expect(yogurt(out.recipes!['mein-snack'])).toBe(500);
    expect(yogurt(out.recipes!['shakshuka-feta'])).toBe(250);
  });

  it('lässt Daten in der aktuellen Version unverändert', () => {
    const recipes = {
      x: {
        ...SEED_RECIPES[0],
        id: 'x',
        ingredients: [{ ingredientId: 'putenbrust', amount: 800, role: 'protein' as const }],
      },
    };
    expect(upgrade({ version: DATA_VERSION, recipes }).recipes).toEqual(recipes);
  });
});
