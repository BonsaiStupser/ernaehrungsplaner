import type { DayPlan, Nutrients, Person, Role, Slot, WeekPlan } from '../types';
import { RECIPE_SERVINGS, SLOTS } from '../types';
import type { Catalog } from './catalog';
import { addDays } from './dates';
import { addInto, nutrientsFor, zeroNutrients } from './nutrition';
import { applyEntry } from './swap';
import { computeTargets, type PersonTargets } from './targets';

export const SLOT_LABEL: Record<Slot, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittag',
  abend: 'Abendessen',
  snack: 'Snack',
};

/** Telleranteile werden auf 5 % gerundet und je Person auf 70–130 % eines gleichen Anteils begrenzt. */
const SHARE_STEP = 0.05;
const SHARE_SPREAD = 0.3;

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
  goalProtein: number;
  nutrients: Nutrients;
  extrasNutrients: Nutrients;
  /** Anteil dieser Person an jedem Gericht des Tages */
  share: number;
  /** true, wenn der Anteil begrenzt wurde und das Ziel deshalb weiter verfehlt wird */
  limited: boolean;
  plannedSlots: Slot[];
}

export interface DayResult {
  date: string;
  entries: EntryResult[];
  persons: PersonDay[];
}

/**
 * Telleranteile: Wer mehr Energie braucht (ohne feste Extras), bekommt einen größeren Teil von jedem Gericht.
 * Die Zutaten werden nicht einzeln umverteilt – jeder isst vom selben Topf, nur unterschiedlich viel.
 */
export function plateShares(needs: number[]): { shares: number[]; limited: boolean[] } {
  const n = needs.length;
  if (n === 0) return { shares: [], limited: [] };
  if (n === 1) return { shares: [1], limited: [false] };
  const equal = 1 / n;
  const lo = equal * (1 - SHARE_SPREAD);
  const hi = equal * (1 + SHARE_SPREAD);
  const total = needs.reduce((a, b) => a + Math.max(0, b), 0);
  const raw = needs.map((x) => (total > 0 ? Math.max(0, x) / total : equal));
  const limited = raw.map((x) => x < lo - 1e-9 || x > hi + 1e-9);
  const clamped = raw.map((x) => Math.min(hi, Math.max(lo, x)));
  const rounded = clamped.map((x) => Math.round(x / SHARE_STEP) * SHARE_STEP);
  // Rundungsrest dem größten Anteil zuschlagen, damit die Summe genau 1 ist
  const rest = 1 - rounded.reduce((a, b) => a + b, 0);
  const biggest = rounded.indexOf(Math.max(...rounded));
  rounded[biggest] += rest;
  return { shares: rounded.map((x) => Math.round(x * 1000) / 1000), limited };
}

/** Ziele, feste Extras und Telleranteil jeder Person an einem Tag. */
export function personShares(persons: Person[], date: string, catalog: Catalog) {
  const info = persons.map((person) => {
    const targets = computeTargets(person, date);
    const extrasNutrients = zeroNutrients();
    for (const x of person.extras) {
      const ing = catalog.ingredients.get(x.ingredientId);
      if (ing) addInto(extrasNutrients, nutrientsFor(ing, x.amount));
    }
    return { person, targets, extrasNutrients };
  });
  return { info, ...plateShares(info.map((x) => x.targets.kcal - x.extrasNutrients.kcal)) };
}

export interface PlateGuide {
  personId: string;
  share: number;
  kcal: number;
  /** Gramm vom fertigen Gericht (nur wenn es gewogen wurde), auf 5 g gerundet */
  grams?: number;
  /** Faustregel: so viele von 10 gleich großen Kellen (auf halbe gerundet) */
  ladles: number;
}

/**
 * Anleitung zum Anrichten: Wie viel vom fertigen Gericht kommt auf jeden Teller?
 * Nutzt die Anteile aus computeDay. Mit gewogenem Gericht in Gramm; der Rundungsrest geht an die letzte Person,
 * damit die Summe genau dem Gewicht entspricht.
 */
export function plateGuide(entry: EntryResult, cookedGrams?: number): PlateGuide[] {
  const weight = cookedGrams && cookedGrams > 0 ? cookedGrams : undefined;
  let rest = weight ?? 0;
  return entry.portions.map((p, i, all) => {
    let grams: number | undefined;
    if (weight !== undefined) {
      grams = i === all.length - 1 ? rest : Math.round((weight * p.share) / 5) * 5;
      rest -= grams;
    }
    return {
      personId: p.personId,
      share: p.share,
      kcal: p.nutrients.kcal,
      grams,
      ladles: Math.round(p.share * 20) / 2,
    };
  });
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

  const { info, shares, limited } = personShares(persons, date, catalog);

  const personDays: PersonDay[] = info.map(({ person, targets, extrasNutrients }, i) => {
    const share = shares[i];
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
      goalProtein: targets.protein,
      nutrients,
      extrasNutrients,
      share,
      limited: limited[i] && entries.length > 0,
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
