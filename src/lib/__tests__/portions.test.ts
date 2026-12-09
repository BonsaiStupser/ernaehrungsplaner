import { describe, expect, it } from 'vitest';
import { buildBasePlan } from '../../data/basePlan';
import { addDays } from '../dates';
import { computeDay, computeWeek, plateKcalText, plateShares } from '../portions';
import { catalog, persons } from './fixtures';

const plan = buildBasePlan('2026-12-07', addDays)[0];

describe('Portionierung mit festen Rezeptmengen', () => {
  it('kocht das Rezept genau wie angegeben (2 Portionen für 2 Personen)', () => {
    const day = computeDay(plan.days[0], '2026-12-07', persons, catalog);
    for (const e of day.entries) {
      const recipe = catalog.recipes.get(e.recipeId)!;
      expect(e.lines.map((l) => [l.ingredientId, l.amount])).toEqual(
        recipe.ingredients.map((i) => [i.ingredientId, i.amount]),
      );
    }
  });

  it('teilt jedes Gericht vollständig auf die Personen auf', () => {
    const day = computeDay(plan.days[0], '2026-12-07', persons, catalog);
    for (const e of day.entries) {
      expect(e.portions.map((p) => p.personId)).toEqual(persons.map((p) => p.id));
      expect(e.portions.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1, 6);
      expect(e.portions.reduce((s, p) => s + p.nutrients.kcal, 0)).toBeCloseTo(e.nutrients.kcal, 6);
      const [a, b] = e.portions;
      // Mengen auf dem Teller verhalten sich wie die Anteile – keine Zutat wird einzeln umverteilt
      for (let i = 0; i < e.lines.length; i++)
        expect(a.lines[i].amount * b.share).toBeCloseTo(b.lines[i].amount * a.share, 6);
    }
  });

  it('teilt ohne Einstellung gleich auf, auch bei unterschiedlichem Bedarf', () => {
    const day = computeDay(plan.days[0], '2026-12-07', persons, catalog);
    const [a, b] = day.persons;
    expect(a.targets.kcal).toBeGreaterThan(b.targets.kcal);
    expect(a.share).toBe(0.5);
    expect(b.share).toBe(0.5);
  });

  it('übernimmt die eingestellte Aufteilung', () => {
    const split = [
      { ...persons[0], plateShare: 60 },
      { ...persons[1], plateShare: 40 },
    ];
    const day = computeDay(plan.days[0], '2026-12-07', split, catalog);
    expect(day.persons.map((p) => p.share)).toEqual([0.6, 0.4]);
  });

  it('misst auch bei 2–3 Mahlzeiten am vollen Tagesziel', () => {
    const day = computeDay({ mittag: plan.days[0].mittag, abend: plan.days[0].abend }, '2026-12-07', persons, catalog);
    const pd = day.persons[0];
    expect(pd.goalKcal).toBe(pd.targets.kcal);
    expect(pd.plannedSlots).toEqual(['mittag', 'abend']);
  });

  it('zählt Tage mit Hauptmahlzeit für den Wochenschnitt', () => {
    const week = computeWeek(
      { ...plan, days: [{ abend: plan.days[0].abend }, { snack: plan.days[0].snack }, {}, {}, {}, {}, {}] },
      persons,
      catalog,
    );
    expect(week.plannedDays[persons[0].id]).toBe(1);
  });

  it('übernimmt nur für diese Mahlzeit angepasste Mengen', () => {
    const entry = plan.days[0].abend!;
    const recipe = catalog.recipes.get(entry.recipeId)!;
    const first = recipe.ingredients[0];
    const day = computeDay(
      { abend: { ...entry, amounts: { [first.ingredientId]: first.amount + 100 } } },
      '2026-12-07',
      persons,
      catalog,
    );
    expect(day.entries[0].lines[0].amount).toBe(first.amount + 100);
    expect(day.entries[0].lines[1].amount).toBe(recipe.ingredients[1].amount);
  });

  it('rechnet bei mehr Personen das Rezept hoch', () => {
    const three = [...persons, { ...persons[1], id: 'p3' }];
    const day = computeDay({ abend: plan.days[0].abend }, '2026-12-07', three, catalog);
    const recipe = catalog.recipes.get(plan.days[0].abend!.recipeId)!;
    expect(day.entries[0].lines[0].amount).toBeCloseTo(recipe.ingredients[0].amount * 1.5, 6);
  });
});

describe('Telleranteile', () => {
  it('normiert die eingestellten Anteile', () => {
    expect(plateShares([{}, {}])).toEqual([0.5, 0.5]);
    expect(plateShares([{ plateShare: 60 }, { plateShare: 40 }])).toEqual([0.6, 0.4]);
    expect(plateShares([{ plateShare: 3 }, { plateShare: 1 }])).toEqual([0.75, 0.25]);
    expect(plateShares([{ plateShare: 50 }])).toEqual([1]);
    expect(plateShares([])).toEqual([]);
    const s3 = plateShares([{}, {}, { plateShare: 0 }]);
    expect(s3.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it('zeigt kcal pro Teller kurz an', () => {
    expect(
      plateKcalText(1460, [
        { name: 'A', share: 0.5 },
        { name: 'B', share: 0.5 },
      ]),
    ).toBe('730 kcal');
    expect(
      plateKcalText(1000, [
        { name: 'A', share: 0.6 },
        { name: 'B', share: 0.4 },
      ]),
    ).toBe('A: 600 · B: 400 kcal');
    expect(plateKcalText(1000, [])).toBe('1.000 kcal');
  });
});
