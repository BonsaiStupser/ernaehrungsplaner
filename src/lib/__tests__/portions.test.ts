import { describe, expect, it } from 'vitest';
import { buildBasePlan } from '../../data/basePlan';
import { addDays } from '../dates';
import { computeDay, computeWeek, plateGuide, plateShares } from '../portions';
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

  it('gibt der Person mit höherem Energiebedarf den größeren Teller', () => {
    const day = computeDay(plan.days[0], '2026-12-07', persons, catalog);
    const [a, b] = day.persons;
    expect(a.targets.kcal).toBeGreaterThan(b.targets.kcal);
    expect(a.share).toBeGreaterThan(b.share);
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
  it('verteilt nach Bedarf, auf 5 % gerundet und begrenzt', () => {
    expect(plateShares([2000, 2000]).shares).toEqual([0.5, 0.5]);
    expect(plateShares([2400, 1600]).shares).toEqual([0.6, 0.4]);
    const extreme = plateShares([3000, 1000]);
    expect(extreme.shares).toEqual([0.65, 0.35]);
    expect(extreme.limited).toEqual([true, true]);
    expect(plateShares([1800]).shares).toEqual([1]);
    const s3 = plateShares([2000, 1800, 1500]).shares;
    expect(s3.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
});

describe('Teller anrichten', () => {
  const entry = () => computeDay(plan.days[0], '2026-12-07', persons, catalog).entries[0];

  it('ohne Waage: Anteil, kcal und Faustregel in Kellen', () => {
    const e = entry();
    const guide = plateGuide(e);
    expect(guide.map((g) => g.share)).toEqual(e.portions.map((p) => p.share));
    expect(guide.map((g) => g.kcal)).toEqual(e.portions.map((p) => p.nutrients.kcal));
    expect(guide.every((g) => g.grams === undefined)).toBe(true);
    expect(guide.reduce((s, g) => s + g.ladles, 0)).toBe(10);
    expect(guide.every((g) => Number.isInteger(g.ladles * 2))).toBe(true);
  });

  it('mit gewogenem Gericht: Gramm je Teller, auf 5 g gerundet, Summe genau das Gewicht', () => {
    const e = entry();
    const guide = plateGuide(e, 1453);
    expect(guide.reduce((s, g) => s + g.grams!, 0)).toBe(1453);
    expect(guide[0].grams! % 5).toBe(0);
    expect(guide[0].grams!).toBeCloseTo(1453 * guide[0].share, -1);
  });

  it('eine Person bekommt alles', () => {
    const day = computeDay(plan.days[0], '2026-12-07', [persons[0]], catalog);
    expect(plateGuide(day.entries[0], 800)).toMatchObject([{ share: 1, grams: 800, ladles: 10 }]);
  });

  it('ignoriert ein Gewicht von 0', () => {
    expect(plateGuide(entry(), 0)[0].grams).toBeUndefined();
  });
});
