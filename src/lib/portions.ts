import type { DayPlan, Nutrients, Person, Role, Slot, WeekPlan } from '../types';
import { RECIPE_SERVINGS, SLOTS } from '../types';
import type { Catalog } from './catalog';
import { addDays } from './dates';
import { addInto, formatNumber, nutrientsFor, zeroNutrients } from './nutrition';
import { applyEntry } from './swap';
import { computeTargets, type PersonTargets } from './targets';

export const SLOT_LABEL: Record<Slot, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittag',
  abend: 'Abendessen',
  snack: 'Snack',
};

export interface PortionLine {
  ingredientId: string;
  amount: number;
  role: Role;
  note?: string;
}

export interface PersonPortion {
  personId: string;
  /** Anteil am ganzen Gericht (0–1) */
  share: number;
  /** Menge auf dem Teller dieser Person (Anteil × Gericht), nur zur Orientierung */
  lines: PortionLine[];
  nutrients: Nutrients;
}

export interface EntryResult {
  slot: Slot;
  recipeId: string;
  /** Mengen für das ganze Gericht, wie im Rezept (bei mehr oder weniger als 2 Personen umgerechnet) */
  lines: PortionLine[];
  nutrients: Nutrients;
  portions: PersonPortion[];
}

export interface PersonDay {
  personId: string;
  targets: PersonTargets;
  /** Ziel für den ganzen Tag (geplante Mahlzeiten + feste Extras) */
  goalKcal: number;
  nutrients: Nutrients;
  extrasNutrients: Nutrients;
  /** Anteil dieser Person an jedem Gericht des Tages */
  share: number;
  plannedSlots: Slot[];
}

export interface DayResult {
  date: string;
  entries: EntryResult[];
  persons: PersonDay[];
}

/**
 * Telleranteile: fest unter „Personen“ eingestellt (ohne Angabe bekommen alle gleich viel). Jeder isst vom
 * selben Topf, nur unterschiedlich viel – die Zutaten werden nicht einzeln umverteilt.
 */
export function plateShares(persons: Pick<Person, 'plateShare'>[]): number[] {
  const n = persons.length;
  if (!n) return [];
  const weights = persons.map((p) => (p.plateShare !== undefined && p.plateShare > 0 ? p.plateShare : 100 / n));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

/** Ziele, feste Extras und Telleranteil jeder Person an einem Tag. */
export function personShares(persons: Person[], date: string, catalog: Catalog) {
  const shares = plateShares(persons);
  const info = persons.map((person, i) => ({
    person,
    targets: computeTargets(person, date),
    extrasNutrients: ingredientsNutrients(person.extras, catalog),
    share: shares[i],
  }));
  return { info, shares };
}

/**
 * kcal pro Teller als kurzer Text: bei gleicher Aufteilung eine Zahl („730 kcal“), sonst je Person
 * („Anna 800 · Ben 660 kcal“). `wholeKcal` gilt für das ganze Gericht.
 */
/** Bekommen alle gleich viel? */
export function sameShares(plates: { share: number }[]): boolean {
  return plates.every((p) => Math.abs(p.share - plates[0].share) < 0.005);
}

export function plateKcalText(wholeKcal: number, plates: { name: string; share: number }[]): string {
  const fmt = (x: number) => formatNumber(x);
  if (!plates.length) return `${fmt(wholeKcal)} kcal`;
  if (sameShares(plates)) return `${fmt(wholeKcal * plates[0].share)} kcal`;
  return `${plates.map((p) => `${p.name}: ${fmt(wholeKcal * p.share)}`).join(' · ')} kcal`;
}

export function computeDay(day: DayPlan, date: string, persons: Person[], catalog: Catalog): DayResult {
  const scale = persons.length ? persons.length / RECIPE_SERVINGS : 1;
  const entries: EntryResult[] = [];
  for (const slot of SLOTS) {
    const entry = day[slot];
    const recipe = entry && catalog.recipes.get(entry.recipeId);
    if (!entry || !recipe) continue;
    const lines = applyEntry(recipe, entry, catalog).map((ri) => ({
      ingredientId: ri.ingredientId,
      amount: ri.amount * scale,
      role: ri.role,
      ...(ri.note ? { note: ri.note } : {}),
    }));
    entries.push({
      slot,
      recipeId: entry.recipeId,
      lines,
      nutrients: ingredientsNutrients(lines, catalog),
      portions: [],
    });
  }
  const plannedSlots = entries.map((e) => e.slot);

  const { info } = personShares(persons, date, catalog);

  const personDays: PersonDay[] = info.map(({ person, targets, extrasNutrients, share }) => {
    const nutrients = addInto(zeroNutrients(), extrasNutrients);
    for (const e of entries) {
      const portion: PersonPortion = {
        personId: person.id,
        share,
        lines: e.lines.map((l) => ({ ...l, amount: l.amount * share })),
        nutrients: addInto(zeroNutrients(), e.nutrients, share),
      };
      e.portions.push(portion);
      addInto(nutrients, portion.nutrients);
    }
    return {
      personId: person.id,
      targets,
      goalKcal: targets.kcal,
      nutrients,
      extrasNutrients,
      share,
      plannedSlots,
    };
  });

  return { date, entries, persons: personDays };
}

/** Tage mit mindestens einer Hauptmahlzeit zählen für den Wochenschnitt. */
export function countsForAverage(slots: Slot[]): boolean {
  return slots.includes('mittag') || slots.includes('abend');
}

export interface WeekResult {
  weekStart: string;
  days: DayResult[];
  /** Durchschnitt pro Tag über die geplanten Tage, je Person */
  average: Record<string, Nutrients>;
  plannedDays: Record<string, number>;
}

export function computeWeek(plan: WeekPlan, persons: Person[], catalog: Catalog): WeekResult {
  const days = plan.days.map((d, i) => computeDay(d, addDays(plan.weekStart, i), persons, catalog));
  const average: Record<string, Nutrients> = {};
  const plannedDays: Record<string, number> = {};
  for (const p of persons) {
    const sum = zeroNutrients();
    let count = 0;
    for (const d of days) {
      const pd = d.persons.find((x) => x.personId === p.id);
      if (!pd || !countsForAverage(pd.plannedSlots)) continue;
      addInto(sum, pd.nutrients);
      count++;
    }
    average[p.id] = count ? addInto(zeroNutrients(), sum, 1 / count) : sum;
    plannedDays[p.id] = count;
  }
  return { weekStart: plan.weekStart, days, average, plannedDays };
}

/** Nährwerte einer Zutatenliste (so wie angegeben). */
export function ingredientsNutrients(
  ingredients: { ingredientId: string; amount: number }[],
  catalog: Catalog,
): Nutrients {
  const out = zeroNutrients();
  for (const ri of ingredients) {
    const ing = catalog.ingredients.get(ri.ingredientId);
    if (ing) addInto(out, nutrientsFor(ing, ri.amount));
  }
  return out;
}

/** Nährwerte einer Portion (Rezeptmengen geteilt durch RECIPE_SERVINGS). */
export function portionNutrients(ingredients: { ingredientId: string; amount: number }[], catalog: Catalog): Nutrients {
  return addInto(zeroNutrients(), ingredientsNutrients(ingredients, catalog), 1 / RECIPE_SERVINGS);
}
