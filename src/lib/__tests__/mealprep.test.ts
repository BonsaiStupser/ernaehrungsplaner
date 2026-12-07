import { describe, expect, it } from 'vitest';
import { buildBasePlan } from '../../data/basePlan';
import { addDays } from '../dates';
import { buildPrepPlan, eveningTask, hasFreshSeafood, prepKind } from '../mealprep';
import { computeWeek } from '../portions';
import type { DayPlan } from '../../types';
import { catalog, persons, shopping, weekWith } from './fixtures';

/** Plan aus einzelnen Tagen (Index 0 = Montag) */
const prep = (days: Record<number, DayPlan>, settings = shopping) => {
  const plan = weekWith(Array.from({ length: 7 }, (_, i) => days[i] ?? {}));
  return buildPrepPlan(plan, computeWeek(plan, persons, catalog), catalog, settings);
};

describe('Meal Prep', () => {
  it('kocht Meal-Prep-Gerichte am Einkaufstag davor vor und bündelt gleiche Rezepte', () => {
    const res = prep({
      0: { mittag: { recipeId: 'rinderhack-linsen-bolognese' } },
      1: { mittag: { recipeId: 'rinderhack-linsen-bolognese' } },
    });
    expect(res.entries.every((e) => e.verdict === 'lohnt')).toBe(true);
    const sunday = res.sessions[0];
    expect(sunday.dayOffset).toBe(-1);
    expect(sunday.dishes).toHaveLength(1);
    expect(sunday.dishes[0].uses).toHaveLength(2);
    expect(sunday.dishes[0].portions).toBe(persons.length * 2);
    expect(res.weekdaySaved).toBeGreaterThan(60);
    expect(res.rating).toBe('lohnt');
  });

  it('ordnet Gerichte ab Donnerstag dem Frischeinkauf zu und friert ein, was zu lange stehen müsste', () => {
    const res = prep({
      3: { abend: { recipeId: 'putenhack-chili' } },
      4: { abend: { recipeId: 'tofu-erdnuss-curry' } },
    });
    const [thu, fri] = res.entries;
    expect(thu.session).toBe(1);
    expect(fri.session).toBe(1);
    const noFresh = prep({ 4: { mittag: { recipeId: 'putenhack-chili' } } }, { ...shopping, freshTripEnabled: false });
    expect(noFresh.entries[0].freeze).toBe(true);
    const noFreezeNoFresh = prep(
      { 4: { mittag: { recipeId: 'tofu-erdnuss-curry' } } },
      { ...shopping, freshTripEnabled: false },
    );
    expect(noFreezeNoFresh.entries[0].verdict).not.toBe('lohnt');
  });

  it('bewertet Mittag- und Abendessen gleich: am Sonntag lohnt jedes Vorkoch-Gericht', () => {
    const dinner = prep({ 1: { abend: { recipeId: 'putenhack-chili' } } });
    const lunch = prep({ 1: { mittag: { recipeId: 'putenhack-chili' } } });
    expect(dinner.entries[0].verdict).toBe('lohnt');
    expect(dinner.entries[0].savedMinutes).toBe(lunch.entries[0].savedMinutes);
    expect(dinner.sessions[0].dishes).toHaveLength(1);
    // Vorbereitung am Sonntag belastet die Werktage nicht
    expect(dinner.weekdayRelief).toBe(dinner.weekdaySaved);
    expect(dinner.weekendSessionMinutes).toBe(dinner.sessionMinutes);
  });

  it('kocht an einem Werktag ein einzelnes Gericht nicht vor, zwei parallel schon', () => {
    const single = prep({ 3: { abend: { recipeId: 'tofu-erdnuss-curry' } } });
    expect(single.entries[0].verdict).toBe('bedingt');
    expect(single.sessionMinutes).toBe(0);

    // Ohne Option bleibt ein einzelnes Gericht am Donnerstag frisch, mit Option wird es am Sonntag eingefroren
    expect(prep({ 3: { abend: { recipeId: 'putenhack-chili' } } }).entries[0].verdict).toBe('bedingt');
    const early = prep({ 3: { abend: { recipeId: 'putenhack-chili' } } }, { ...shopping, prepLateWeekEarly: true });
    expect(early.entries[0]).toMatchObject({ verdict: 'lohnt', session: 0, freeze: true });
    expect(early.weekdaySessionMinutes).toBe(0);
    // Nicht einfrierbar und zu lange: bleibt auch mit Option
    const curry = prep({ 3: { abend: { recipeId: 'tofu-erdnuss-curry' } } }, { ...shopping, prepLateWeekEarly: true });
    expect(curry.entries[0].verdict).toBe('bedingt');

    const parallel = prep({
      3: { abend: { recipeId: 'putenhack-chili' } },
      4: { mittag: { recipeId: 'rinderhack-linsen-bolognese' } },
    });
    expect(parallel.entries.map((e) => e.verdict)).toEqual(['lohnt', 'lohnt']);
    expect(parallel.weekdaySessionMinutes).toBeGreaterThan(0);
    expect(parallel.weekdayRelief).toBe(parallel.weekdaySaved - parallel.weekdaySessionMinutes);
  });

  it('bereitet Beilagen nur vor, wenn mehrere Mahlzeiten sie brauchen', () => {
    const once = prep({ 1: { abend: { recipeId: 'haehnchen-teriyaki' } } });
    expect(once.entries[0].verdict).toBe('unnoetig');
    expect(once.sessions[0].components).toHaveLength(0);

    const twice = prep({
      0: { abend: { recipeId: 'haehnchen-teriyaki' } },
      1: { abend: { recipeId: 'gebratener-reis-ei-tofu' } },
    });
    expect(twice.entries.map((e) => e.verdict)).toEqual(['teilweise', 'teilweise']);
    const rice = twice.sessions[0].components.find((c) => c.ingredientId === 'basmati');
    expect(rice?.uses).toHaveLength(2);
    expect(twice.entries[0].reason).toContain('Di Abendessen');
  });

  it('schlägt vor, ein einzelnes Vorkoch-Gericht doppelt zu kochen', () => {
    const res = prep({
      0: { abend: { recipeId: 'putenhack-chili' } },
      1: { abend: { recipeId: 'schweinefilet-spiesse-couscoussalat' } },
    });
    expect(res.doubles).toHaveLength(1);
    expect(res.doubles[0].recipe.id).toBe('putenhack-chili');
    expect(res.doubles[0].target.dayIndex).toBe(1);
    expect(res.doubles[0].saves).toBeGreaterThan(20);
  });

  it('erkennt, was am Vorabend angesetzt oder aufgetaut werden muss', () => {
    const res = prep({
      1: {
        fruehstueck: { recipeId: 'overnight-oats-himbeer-chia' },
        abend: { recipeId: 'kabeljau-tomatensauce-oliven-couscous' },
      },
      2: {
        fruehstueck: { recipeId: 'skyr-bowl-heidelbeer-walnuss' },
        abend: { recipeId: 'haehnchen-tikka-blumenkohl-naan' },
      },
    });
    const [oats, fish, bowl, tikka] = res.entries;
    expect(oats.verdict).toBe('vorabend');
    expect(fish.verdict).toBe('frisch');
    expect(fish.evening).toContain('Auftauen');
    // Auftauen per Mikrowelle oder „besser über Nacht“ ist kein Muss
    expect(bowl.evening).toBeUndefined();
    expect(tikka.evening).toBeUndefined();
    expect(res.evenings.map((e) => e.recipe.id)).toEqual([oats.recipe.id, fish.recipe.id]);
    for (const id of ['bircher-muesli-apfel-haselnuss', 'chia-skyr-pudding-kiwi', 'overnight-oats-schoko-kirsch'])
      expect(eveningTask(catalog.recipes.get(id)!)).toContain('über Nacht');
  });

  it('kocht frischen Fisch nicht vor, bereitet aber Beilagen vor', () => {
    const lachs = catalog.recipes.get('ofenlachs-zitronenkartoffeln-bohnen')!;
    expect(hasFreshSeafood(lachs, catalog)).toBe(true);
    expect(hasFreshSeafood(catalog.recipes.get('thunfisch-bohnen-salat')!, catalog)).toBe(false);
    const res = prep({ 1: { abend: { recipeId: 'kabeljau-tomatensauce-oliven-couscous' } } });
    expect(res.entries[0].verdict).not.toBe('lohnt');
  });

  it('bewertet schnelle Gerichte und das Wochenende als unnötig', () => {
    const res = prep({
      1: { fruehstueck: { recipeId: 'skyr-bowl-heidelbeer-walnuss' } },
      5: { abend: { recipeId: 'rinderhack-linsen-bolognese' } },
    });
    expect(res.entries.map((e) => e.verdict)).toEqual(['unnoetig', 'unnoetig']);
    expect(res.rating).toBe('kaum');
  });

  it('liefert für den Ausgangsplan Vorbereitungstage mit Zeitbedarf', () => {
    const plan = buildBasePlan('2026-12-07', addDays)[0];
    const res = buildPrepPlan(plan, computeWeek(plan, persons, catalog), catalog, shopping);
    expect(res.entries.length).toBeGreaterThan(20);
    expect(res.sessions[0].minutes).toBeGreaterThan(0);
    expect(res.weekdaySaved).toBeLessThanOrEqual(res.weekdayMinutes);
    for (const s of res.sessions) for (const c of s.components) expect(c.amount).toBeGreaterThan(0);
  });
});

describe('Erkennung vorkochbarer Gerichte', () => {
  const base = catalog.recipes.get('rinderhack-linsen-bolognese')!;
  const own = (name: string, tags: string[] = [], ingredients = base.ingredients) =>
    ({ ...base, id: 'eigen', name, tags, ingredients, origin: 'eigen' }) as const;

  it('erkennt typische Gerichte ohne Stichwort und schlägt Einfrieren passend vor', () => {
    expect(prepKind(own('Linseneintopf mit Würstchen'), catalog)).toEqual({ full: true, freeze: true, inferred: true });
    expect(prepKind(own('Chili sin Carne'), catalog).freeze).toBe(true);
    expect(prepKind(own('Hähnchen-Curry mit Reis'), catalog)).toEqual({ full: true, freeze: false, inferred: true });
    expect(prepKind(own('Gemüsesuppe', []), catalog).full).toBe(true);
  });

  it('zählt Chili als Gewürz, Salate, frischen Fisch und das Stichwort „frisch“ nicht', () => {
    expect(prepKind(own('Pasta mit Knoblauch und Chili'), catalog).full).toBe(false);
    expect(prepKind(own('Curry-Linsensalat', ['salat']), catalog).full).toBe(false);
    const lachs = catalog.recipes.get('ofenlachs-zitronenkartoffeln-bohnen')!;
    expect(prepKind(own('Lachs-Curry', [], lachs.ingredients), catalog).full).toBe(false);
    expect(prepKind(own('Linseneintopf', ['frisch']), catalog).full).toBe(false);
    expect(prepKind(catalog.recipes.get('rindfleisch-pho')!, catalog).full).toBe(false);
  });

  it('übernimmt das Stichwort meal-prep ohne Vermutung', () => {
    expect(prepKind(base, catalog)).toEqual({ full: true, freeze: true, inferred: false });
  });
});
