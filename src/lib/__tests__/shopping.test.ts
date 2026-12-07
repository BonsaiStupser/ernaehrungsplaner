import { describe, expect, it } from 'vitest';
import { buildBasePlan } from '../../data/basePlan';
import { addDays } from '../dates';
import { buildPrepPlan, cookDayLookup } from '../mealprep';
import { computeWeek } from '../portions';
import { buildShopping, packChoices, type CookDay } from '../shopping';
import { catalog, persons, shopping, weekWith } from './fixtures';

const plan = buildBasePlan('2026-12-07', addDays)[0];
const week = computeWeek(plan, persons, catalog);

describe('Einkaufsliste', () => {
  it('teilt Frisches mit kurzer Haltbarkeit auf den Frischeinkauf auf', () => {
    const res = buildShopping(plan, week, catalog, [], [], shopping);
    const [main, fresh] = res.trips;
    expect(main.trip).toBe('haupt');
    expect(fresh.trip).toBe('frisch');
    expect(fresh.lines.length).toBeGreaterThan(0);
    for (const l of fresh.lines) {
      expect(l.uses.every((u) => u.dayIndex >= shopping.freshTripDay)).toBe(true);
      expect(l.ingredient.shelfDays).toBeLessThan(10);
    }
    expect(main.lines.some((l) => l.ingredient.shelfDays >= 30)).toBe(true);
  });

  it('kauft Zutaten vorgekochter Gerichte zum Vorbereitungstag ein', () => {
    const p = weekWith(
      Array.from({ length: 7 }, (_, i) => (i === 3 ? { abend: { recipeId: 'putenhack-chili' } } : {})),
    );
    const w = computeWeek(p, persons, catalog);
    const fresh = (cookDay?: CookDay) =>
      buildShopping(p, w, catalog, [], [], shopping, cookDay).trips[1].lines.map((l) => l.ingredient.id);
    // Ohne Meal Prep: Frisches für Donnerstag kommt vom Frischeinkauf
    expect(fresh().length).toBeGreaterThan(0);
    // Am Sonntag vorgekocht und eingefroren: alles schon beim Haupteinkauf
    const cookDay = cookDayLookup(buildPrepPlan(p, w, catalog, { ...shopping, prepLateWeekEarly: true }));
    expect(cookDay(3, 'abend')).toBe(-1);
    expect(fresh(cookDay)).toEqual([]);
  });

  it('berücksichtigt die Uhrzeit des Einkaufs', () => {
    // Frischeinkauf Mittwoch (Tag 2): Lachs am Mittwochmittag
    const p = weekWith([{}, {}, { mittag: { recipeId: 'ofenlachs-zitronenkartoffeln-bohnen' } }]);
    const w = computeWeek(p, persons, catalog);
    const tripOfLachs = (s: typeof shopping) =>
      buildShopping(p, w, catalog, [], [], s)
        .trips.flatMap((t) => t.lines.map((l) => [l.ingredient.id, t.trip]))
        .find(([id]) => id === 'lachs')?.[1];
    expect(tripOfLachs({ ...shopping, freshTripDay: 2, freshTripTime: 'vor-mittag' })).toBe('frisch');
    // Erst vor dem Abendessen eingekauft: Das Mittagessen braucht den Lachs schon vorher
    expect(tripOfLachs({ ...shopping, freshTripDay: 2, freshTripTime: 'vor-abend' })).toBe('haupt');
  });

  it('weist auf Mahlzeiten vor dem Haupteinkauf hin', () => {
    const p = weekWith([{ mittag: { recipeId: 'putenhack-chili' }, abend: { recipeId: 'putenhack-chili' } }]);
    const w = computeWeek(p, persons, catalog);
    const res = buildShopping(p, w, catalog, [], [], { ...shopping, mainTripDay: 0, mainTripTime: 'vor-abend' });
    const hack = res.trips[0].lines.find((l) => l.ingredient.id === 'putenhack')!;
    expect(hack.hints.some((h) => h.includes('Mo Mittag'))).toBe(true);
    expect(hack.hints.some((h) => h.includes('Mo Abend'))).toBe(false);
    expect(res.trips[0].time).toBe('vor-abend');
  });

  it('legt ohne Frischeinkauf alles in den Haupteinkauf', () => {
    const res = buildShopping(plan, week, catalog, [], [], { ...shopping, freshTripEnabled: false });
    expect(res.trips).toHaveLength(1);
  });

  it('rechnet Vorrat an und ignoriert abgelaufene Posten', () => {
    const p = weekWith([{ abend: { recipeId: plan.days[0].abend!.recipeId } }]);
    const w = computeWeek(p, persons, catalog);
    const base = buildShopping(p, w, catalog, [], [], shopping);
    const line = base.trips[0].lines[0];
    const covered = buildShopping(p, w, catalog, [{ ingredientId: line.ingredient.id, amount: 10000 }], [], shopping);
    expect(covered.trips[0].lines.find((l) => l.ingredient.id === line.ingredient.id)!.toBuy).toBe(0);
    const expired = buildShopping(
      p,
      w,
      catalog,
      [{ ingredientId: line.ingredient.id, amount: 10000, expires: '2026-12-01' }],
      [],
      shopping,
    );
    expect(expired.trips[0].lines.find((l) => l.ingredient.id === line.ingredient.id)!.toBuy).toBe(line.toBuy);
  });

  it('nimmt Grundvorrat nur auf, wenn er fehlt', () => {
    const res = buildShopping(plan, week, catalog, [], [], shopping);
    expect(res.trips.flatMap((t) => t.lines).some((l) => l.ingredient.staple)).toBe(false);
    const missing = buildShopping(plan, week, catalog, [], ['jodsalz'], shopping);
    expect(missing.staples.map((s) => s.id)).toContain('jodsalz');
  });

  it('lässt gekochte Mahlzeiten weg', () => {
    const cooked = {
      ...plan,
      days: plan.days.map((d) => Object.fromEntries(Object.entries(d).map(([k, e]) => [k, { ...e!, cooked: true }]))),
    };
    const res = buildShopping(cooked, week, catalog, [], [], shopping);
    expect(res.trips.every((t) => t.lines.length === 0)).toBe(true);
  });

  it('wählt passende Packungsanzahl mit kleiner Toleranz', () => {
    const ing = {
      ...catalog.ingredients.get('magerquark')!,
      packs: [{ store: 'Aldi' as const, amount: 500, price: 1 }],
    };
    expect(packChoices(ing, 505)[0].count).toBe(1);
    expect(packChoices(ing, 600)[0].count).toBe(2);
  });
});
