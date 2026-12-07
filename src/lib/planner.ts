import type {
  DayPlan,
  MealType,
  PantryItem,
  Person,
  PlanEntry,
  ProteinCategory,
  Recipe,
  Slot,
  WeekPlan,
} from '../types';
import { SLOTS } from '../types';
import type { Catalog } from './catalog';
import { addDays, daysBetween } from './dates';
import { computeDay, ingredientsNutrients } from './portions';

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

/** Standard für „Automatisch füllen“: Mittag- und Abendessen. */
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
  persons: Person[];
  pantry: PantryItem[];
  /** Rezept-IDs der vorherigen Wochen (jüngste zuerst) */
  recentWeeks: string[][];
  hiddenRecipes: string[];
  favorites: string[];
  today: string;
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

/** Bewertet ein Rezept für einen bestimmten Platz im Plan und begründet die Bewertung. */
export function scoreRecipe(
  recipe: Recipe,
  plan: WeekPlan,
  dayIndex: number,
  slot: Slot,
  ctx: PlannerContext,
  rand: () => number,
  energy?: { ideal: number; scale: number },
): Suggestion {
  const reasons: string[] = [];
  let score = rand() * 1.5;
  const day: DayPlan = plan.days[dayIndex] ?? {};
  const inWeek = recipesInPlan(plan);

  if (inWeek.includes(recipe.id)) score -= 6;
  ctx.recentWeeks.forEach((ids, i) => {
    if (ids.includes(recipe.id)) score -= 2 / (i + 1);
  });
  if (ctx.favorites.includes(recipe.id)) {
    score += 1;
    reasons.push('Favorit');
  }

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

  // Vorrat nutzen – besonders, was bald abläuft
  const date = addDays(plan.weekStart, dayIndex);
  const pantryHits: string[] = [];
  for (const ri of recipe.ingredients) {
    const ing = ctx.catalog.ingredients.get(ri.ingredientId);
    if (!ing || ing.staple) continue;
    const item = ctx.pantry.find((p) => p.ingredientId === ri.ingredientId && p.amount >= ri.amount * 0.5);
    if (!item) continue;
    const soon = item.expires ? daysBetween(date, item.expires) : 99;
    if (item.expires && soon < 0) continue;
    score += soon <= 3 ? 2 : 0.8;
    pantryHits.push(ing.name + (soon <= 3 ? ' (läuft bald ab)' : ''));
  }
  if (pantryHits.length) reasons.push(`nutzt Vorrat: ${pantryHits.slice(0, 3).join(', ')}`);

  // Verderbliche Zutaten teilen, die diese Woche ohnehin gekauft werden → weniger Reste
  const weekIngredients = new Set(
    inWeek.flatMap((id) => ctx.catalog.recipes.get(id)?.ingredients.map((i) => i.ingredientId) ?? []),
  );
  const shared = recipe.ingredients
    .map((ri) => ctx.catalog.ingredients.get(ri.ingredientId))
    .filter((ing) => ing && !ing.staple && ing.shelfDays <= 10 && weekIngredients.has(ing.id));
  if (shared.length) {
    score += Math.min(2, shared.length * 0.5);
    reasons.push(
      `verwertet Reste von ${shared
        .slice(0, 2)
        .map((i) => i!.name)
        .join(', ')}`,
    );
  }

  // Werktags mittags lieber schnell
  const total = recipe.prepMinutes + recipe.cookMinutes;
  if (slot === 'mittag' && dayIndex < 5) {
    if (total <= 30 || recipe.tags.includes('meal-prep') || recipe.tags.includes('mitnehmen')) {
      score += 0.7;
      reasons.push(total <= 30 ? `schnell (${total} min)` : 'gut vorzubereiten');
    } else if (total > 60) score -= 1.5;
  }
  if (dayIndex >= 5 && recipe.tags.includes('wochenende')) score += 0.6;

  // Kalorien: Das Gericht soll die Lücke zum Tagesziel füllen (beide Personen zusammen)
  if (energy && energy.ideal > 0) {
    const kcal = ingredientsNutrients(recipe.ingredients, ctx.catalog).kcal * energy.scale;
    const off = Math.abs(kcal - energy.ideal) / energy.ideal;
    score += Math.max(-1.5, 1.2 - off * 3);
    if (off < 0.15) reasons.push('passt zum Kalorienbedarf des Tages');
  }

  return { recipe, score, reasons };
}

/**
 * Wie viele kcal das Gericht in diesem Platz ideal hätte: Lücke zwischen Tagesziel (alle Personen, ohne feste
 * Extras) und den übrigen geplanten Mahlzeiten, verteilt auf die noch freien Hauptmahlzeiten bzw. den Snack.
 */
export function energyGap(
  plan: WeekPlan,
  dayIndex: number,
  slot: Slot,
  ctx: PlannerContext,
): { ideal: number; scale: number } | undefined {
  if (!ctx.persons.length) return undefined;
  const day: DayPlan = { ...(plan.days[dayIndex] ?? {}) };
  delete day[slot];
  const result = computeDay(day, addDays(plan.weekStart, dayIndex), ctx.persons, ctx.catalog);
  const gap = result.persons.reduce((s, p) => s + Math.max(0, p.goalKcal - p.nutrients.kcal), 0);
  const isMain = slot === 'mittag' || slot === 'abend';
  const openMains = (['mittag', 'abend'] as const).filter((s) => s === slot || !day[s]).length;
  const ideal = isMain ? gap / Math.max(1, openMains) : Math.min(gap, 400 * ctx.persons.length);
  return { ideal, scale: ctx.persons.length / 2 };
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
  const energy = energyGap(plan, dayIndex, slot, ctx);
  const scored: Suggestion[] = [];
  for (const recipe of ctx.catalog.recipes.values()) {
    if (!fitsSlot(recipe, slot) || ctx.hiddenRecipes.includes(recipe.id)) continue;
    scored.push(scoreRecipe(recipe, plan, dayIndex, slot, ctx, rand, energy));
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
