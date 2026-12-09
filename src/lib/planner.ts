import type { DayPlan, MealType, PlanEntry, ProteinCategory, Recipe, Slot, WeekPlan } from '../types';
import { SLOTS } from '../types';
import type { Catalog } from './catalog';

/** Wochenziel je Proteinkategorie der Hauptgerichte (14 pro Woche), angelehnt an den Ausgangsplan. */
export const CATEGORY_GOALS: Record<ProteinCategory, { min: number; max: number; label: string }> = {
  fettfisch: { min: 2, max: 3, label: 'Fettfisch' },
  magerfisch: { min: 1, max: 2, label: 'Magerer Fisch' },
  meeresfruechte: { min: 0, max: 1, label: 'Meeresfrüchte' },
  gefluegel: { min: 3, max: 5, label: 'Geflügel' },
  rind: { min: 1, max: 3, label: 'Rind' },
  lamm: { min: 0, max: 1, label: 'Lamm' },
  schwein: { min: 0, max: 1, label: 'Schwein' },
  vegetarisch: { min: 2, max: 4, label: 'Vegetarisch' },
};

/** Welche Rezeptarten in einen Platz passen: Frühstück und Snack sind austauschbar. */
export const SLOT_MEALS: Record<Slot, MealType[]> = {
  fruehstueck: ['fruehstueck', 'snack'],
  mittag: ['hauptgericht'],
  abend: ['hauptgericht'],
  snack: ['snack', 'fruehstueck'],
};

export function fitsSlot(recipe: Recipe, slot: Slot): boolean {
  return SLOT_MEALS[slot].includes(recipe.mealType);
}

/** Standard für „Vorschlagen“: Mittag- und Abendessen. */
export const DEFAULT_FILL_SLOTS: Slot[] = ['mittag', 'abend'];

/** Einfacher, reproduzierbarer Zufallsgenerator (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlannerContext {
  catalog: Catalog;
  /** Rezept-IDs der vorherigen Wochen (jüngste zuerst) */
  recentWeeks: string[][];
  hiddenRecipes: string[];
}

export interface Suggestion {
  recipe: Recipe;
  score: number;
  reasons: string[];
}

export function categoryCounts(plan: WeekPlan, catalog: Catalog): Record<ProteinCategory, number> {
  const counts = Object.fromEntries(Object.keys(CATEGORY_GOALS).map((k) => [k, 0])) as Record<ProteinCategory, number>;
  for (const day of plan.days) {
    for (const slot of ['mittag', 'abend'] as const) {
      const r = day[slot] && catalog.recipes.get(day[slot]!.recipeId);
      if (r?.category) counts[r.category]++;
    }
  }
  return counts;
}

function recipesInPlan(plan: WeekPlan): string[] {
  return plan.days.flatMap((d) => SLOTS.map((s) => d[s]?.recipeId).filter((x): x is string => !!x));
}

/**
 * Bewertet ein Rezept für einen Platz im Plan – nur nach Abwechslung: nicht zweimal in der Woche, nicht in den
 * letzten Wochen, Proteinquellen nach Wochenziel und mittags nicht dieselbe wie abends. Etwas Zufall sorgt dafür,
 * dass „Alles neu vorschlagen“ andere Pläne liefert.
 */
export function scoreRecipe(
  recipe: Recipe,
  plan: WeekPlan,
  dayIndex: number,
  slot: Slot,
  ctx: PlannerContext,
  rand: () => number,
): Suggestion {
  const reasons: string[] = [];
  let score = rand() * 1.5;
  const day: DayPlan = plan.days[dayIndex] ?? {};

  if (recipesInPlan(plan).includes(recipe.id)) score -= 6;
  ctx.recentWeeks.forEach((ids, i) => {
    if (ids.includes(recipe.id)) score -= 2 / (i + 1);
  });

  if (SLOT_MEALS[slot].includes('hauptgericht') && recipe.category) {
    const counts = categoryCounts(plan, ctx.catalog);
    const goal = CATEGORY_GOALS[recipe.category];
    const c = counts[recipe.category];
    if (c < goal.min) {
      score += 2.5 * (goal.min - c);
      reasons.push(`${goal.label} fehlt diese Woche noch (${c} von ${goal.min})`);
    } else if (c >= goal.max) {
      score -= 3;
    }
    const other = slot === 'mittag' ? day.abend : day.mittag;
    const otherCat = other && ctx.catalog.recipes.get(other.recipeId)?.category;
    if (otherCat && otherCat === recipe.category) score -= 2.5;
  }

  return { recipe, score, reasons };
}

export function suggestionsFor(
  plan: WeekPlan,
  dayIndex: number,
  slot: Slot,
  ctx: PlannerContext,
  limit = 8,
  seed = 1,
): Suggestion[] {
  const rand = seededRandom(seed + dayIndex * 31 + SLOTS.indexOf(slot) * 7);
  const scored: Suggestion[] = [];
  for (const recipe of ctx.catalog.recipes.values()) {
    if (!fitsSlot(recipe, slot) || ctx.hiddenRecipes.includes(recipe.id)) continue;
    scored.push(scoreRecipe(recipe, plan, dayIndex, slot, ctx, rand));
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Füllt die leeren Plätze der gewählten Mahlzeiten nacheinander mit dem jeweils besten Vorschlag.
 * Mit overwriteUnlocked werden nicht gesperrte Einträge dieser Mahlzeiten neu vorgeschlagen; andere Plätze
 * (z. B. ein von Hand eingetragener Snack) bleiben, wie sie sind.
 */
export function autoFill(
  plan: WeekPlan,
  ctx: PlannerContext,
  seed: number,
  overwriteUnlocked = false,
  slots: Slot[] = DEFAULT_FILL_SLOTS,
): WeekPlan {
  const next: WeekPlan = { ...plan, days: plan.days.map((d) => ({ ...d })) };
  const order = SLOTS.filter((s) => slots.includes(s));
  if (overwriteUnlocked) {
    for (const d of next.days) for (const s of order) if (d[s] && !d[s]!.locked) delete d[s];
  }
  for (let i = 0; i < 7; i++) {
    for (const slot of order) {
      if (next.days[i][slot]) continue;
      const [best] = suggestionsFor(next, i, slot, ctx, 1, seed);
      if (best) next.days[i][slot] = { recipeId: best.recipe.id };
    }
  }
  return next;
}

export function emptyWeek(weekStart: string): WeekPlan {
  return { weekStart, days: Array.from({ length: 7 }, () => ({})) };
}

/**
 * Darf die Mahlzeit von `from` per Drag & Drop nach `to` (getauscht wird, falls dort etwas steht)?
 * Gesperrte und gekochte Mahlzeiten bleiben stehen; jedes Rezept muss zum neuen Platz passen.
 */
export function canMove(
  days: DayPlan[],
  [fd, fs]: [number, Slot],
  [td, ts]: [number, Slot],
  recipes: Map<string, Recipe>,
): boolean {
  if (fd === td && fs === ts) return false;
  const from = days[fd]?.[fs];
  const to = days[td]?.[ts];
  const fixed = (e: PlanEntry) => e.locked || e.cooked;
  const fromRecipe = from && recipes.get(from.recipeId);
  if (!from || !fromRecipe || fixed(from) || (to && fixed(to))) return false;
  const toRecipe = to && recipes.get(to.recipeId);
  return fitsSlot(fromRecipe, ts) && (!to || (!!toRecipe && fitsSlot(toRecipe, fs)));
}
