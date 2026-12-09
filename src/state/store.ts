import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { buildBasePlan } from '../data/basePlan';
import { BASE_PLAN_START, DEFAULT_PERSONS, DEFAULT_SHOPPING } from '../data/defaults';
import { seedIngredient, seedIngredientMap, seedRecipe, seedRecipeMap } from '../data/seed';
import { addDays } from '../lib/dates';
import { applyPackChanges, packAdjustments } from '../lib/packs';
import { keepSyncedAcrossUpgrade } from '../lib/sync';
import {
  BULGUR_RECIPES,
  NORMAL_SALT,
  NO_TURKEY_MINCE,
  SMALLER_MEAT,
  YOGURT_CUPS,
  bulgurToCouscous,
  removeLight,
  removeSaltSaving,
  turkeyMinceToChicken,
} from './recipeFixes';
import { DEFAULT_FILL_SLOTS, emptyWeek } from '../lib/planner';
import { nearestPal } from '../lib/targets';
import type { Ingredient, PantryItem, Person, PlanEntry, Recipe, ShoppingSettings, Slot, WeekPlan } from '../types';

export const STORAGE_KEY = 'ernaehrungsplaner';
/**
 * Versionen der Speicherdatei:
 * 1–2: Rezepte und Zutaten im Code, gespeichert wurden nur eigene und geänderte
 * 3: alle Rezepte und Zutaten liegen in der Speicherdatei
 * 4: Rezeptmengen gelten für 2 Portionen (vorher: 1 Referenzportion, die pro Person umgerechnet wurde)
 * 5: Packungen aufbrauchen, Couscous statt Bulgur, normales Rinderhack und normal gesalzene Rezepte
 * 6: keine Light-Produkte mehr (Frischkäse, Mozzarella, Kokosmilch, Joghurt in normaler Variante)
 * 7: vereinfacht – ohne Märkte (Packungen mit günstigstem Richtpreis), Meal Prep, Teller-Gewicht und Gewichtsverlauf
 * 8: Pute und Hähnchen in 400-g-Packungen, 400 g statt 800 g bzw. 600 g in den Rezepten
 * 9: kein Putenhack mehr (Chili mit Hähnchen), Aktivität nur noch als vorgegebene Stufe
 * 10: griechischer Joghurt auch im 150-g-Becher, Joghurt-Snacks mit 300 statt 500 g
 */
export const DATA_VERSION = 10;

/** Umbenannte Basisrezepte: alte ID → neue ID */
const RENAMED_RECIPES: Record<string, string> = {
  'lamm-koefte-couscous': 'rinder-koefte-couscous',
  ...BULGUR_RECIPES,
  'huevos-rancheros-light': 'huevos-rancheros',
  'putenhack-chili': 'haehnchen-chili',
};

/**
 * Ältere Daten (localStorage oder Import) auf den aktuellen Stand bringen. Jeder Schritt läuft nur
 * für Daten, die älter sind; eigene und geänderte Rezepte und Zutaten bleiben dabei erhalten.
 */
export function upgrade<T extends Partial<AppData>>(data: T): T {
  let out = { ...data };
  const from = out.version ?? 1;
  // Sonntags sind die Läden zu: Haupteinkauf „Sonntag davor“ wird Samstag
  if (out.shopping?.mainTripDay === -1) out.shopping = { ...out.shopping, mainTripDay: -2 };
  out = renameRecipes(out);
  if (from < 3) out = moveCatalogIntoData(out);
  if (from < 4) out = recipesForTwo(out);
  if (from < 5) out = catalogV5(out);
  if (from < 6) out = withoutLight(out);
  if (from < 7) out = simplifyV7(out);
  if (from < 8) out = smallerMeatV8(out);
  if (from < 9) out = withoutTurkeyMince(out);
  if (from < 9) out = palFromOptions(out);
  if (from < 10) out = yogurtCupsV10(out);
  out.version = DATA_VERSION;
  return out;
}

/** Umbenannte Rezepte in Wochenplänen, Favoriten und gespeicherten Rezepten nachziehen. */
function renameRecipes<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  const rename = (id: string) => RENAMED_RECIPES[id] ?? id;
  if (out.favorites) out.favorites = out.favorites.map(rename);
  if (out.hiddenRecipes) out.hiddenRecipes = out.hiddenRecipes.map(rename);
  if (out.recipes)
    out.recipes = Object.fromEntries(Object.values(out.recipes).map((r) => [rename(r.id), { ...r, id: rename(r.id) }]));
  if (out.plans)
    out.plans = Object.fromEntries(
      Object.entries(out.plans).map(([week, plan]) => [
        week,
        {
          ...plan,
          days: plan.days.map((day) =>
            Object.fromEntries(
              Object.entries(day).map(([slot, entry]) => [
                slot,
                entry && { ...entry, recipeId: rename(entry.recipeId) },
              ]),
            ),
          ),
        },
      ]),
    );
  return out;
}

/**
 * Version 3: Bisher standen nur eigene und geänderte Rezepte/Zutaten in den Daten, der Rest kam aus dem Code.
 * Jetzt kommen alle Startdaten in die Speicherdatei; gespeicherte Einträge gewinnen immer und werden als
 * „geändert“ (Basis) bzw. „eigen“ markiert.
 */
function moveCatalogIntoData<T extends Partial<AppData>>(data: T): T {
  const recipes = seedRecipeMap();
  for (const r of Object.values(data.recipes ?? {})) {
    const isBase = r.id in recipes;
    recipes[r.id] = isBase ? { ...r, origin: 'basis', modified: true } : { ...r, origin: 'eigen' };
  }
  const ingredients = seedIngredientMap();
  for (const i of Object.values(data.ingredients ?? {})) {
    const isBase = i.id in ingredients;
    ingredients[i.id] = isBase ? { ...i, custom: false, modified: true } : { ...i, custom: true };
  }
  return { ...data, recipes, ingredients };
}

export interface AppData {
  version: number;
  persons: Person[];
  plans: Record<string, WeekPlan>;
  /** alle Rezepte: Basisrezepte (ggf. geändert) und eigene */
  recipes: Record<string, Recipe>;
  /** ausgeblendete Basisrezepte (bleiben gespeichert, damit alte Pläne weiter rechnen) */
  hiddenRecipes: string[];
  /** alle Zutaten mit Nährwerten, Packungen und Preisen */
  ingredients: Record<string, Ingredient>;
  pantry: PantryItem[];
  /** Grundvorrat (Gewürze, Öle …), der aufgefüllt werden muss */
  staplesMissing: string[];
  shopping: ShoppingSettings;
  checked: Record<string, boolean>;
  favorites: string[];
  seed: number;
  /** Mahlzeiten, die „Automatisch füllen“ plant */
  fillSlots: Slot[];
}

export interface AppActions {
  savePerson: (p: Person) => void;
  addPerson: () => string;
  removePerson: (id: string) => void;

  ensureWeek: (weekStart: string) => void;
  setPlan: (plan: WeekPlan) => void;
  setEntry: (weekStart: string, day: number, slot: Slot, entry: PlanEntry | null) => void;
  patchEntry: (weekStart: string, day: number, slot: Slot, patch: Partial<PlanEntry>) => void;
  moveEntry: (weekStart: string, from: [number, Slot], to: [number, Slot]) => void;
  copyWeek: (from: string, to: string) => void;

  saveRecipe: (r: Recipe) => void;
  /** Basisrezepte werden ausgeblendet, eigene gelöscht */
  deleteRecipe: (id: string) => void;
  /** ausgeblendetes Basisrezept wieder einblenden */
  restoreRecipe: (id: string) => void;
  /** geändertes Basisrezept auf die Startdaten zurücksetzen */
  resetRecipe: (id: string) => void;
  toggleFavorite: (id: string) => void;

  saveIngredient: (i: Ingredient) => void;
  /** eigene Zutat löschen */
  deleteIngredient: (id: string) => void;
  /** geänderte Basiszutat auf die Startdaten zurücksetzen */
  resetIngredient: (id: string) => void;

  setPantry: (items: PantryItem[]) => void;
  upsertPantry: (item: PantryItem, index?: number) => void;
  removePantry: (index: number) => void;
  consume: (lines: { ingredientId: string; amount: number }[]) => void;
  addToPantry: (lines: PantryItem[]) => void;
  toggleStaple: (id: string) => void;

  setShopping: (patch: Partial<ShoppingSettings>) => void;
  toggleChecked: (key: string) => void;
  clearChecked: (prefix: string) => void;
  reseed: () => number;
  setFillSlots: (slots: Slot[]) => void;

  importData: (data: AppData) => void;
  reset: () => void;
}

export function initialData(): AppData {
  const plans = Object.fromEntries(buildBasePlan(BASE_PLAN_START, addDays).map((p) => [p.weekStart, p]));
  return {
    version: DATA_VERSION,
    persons: structuredClone(DEFAULT_PERSONS),
    plans,
    recipes: seedRecipeMap(),
    hiddenRecipes: [],
    ingredients: seedIngredientMap(),
    pantry: [],
    staplesMissing: [],
    shopping: { ...DEFAULT_SHOPPING },
    checked: {},
    favorites: [],
    seed: 1,
    fillSlots: [...DEFAULT_FILL_SLOTS],
  };
}

const DATA_KEYS = Object.keys(initialData()) as (keyof AppData)[];

/** Daten aus Import oder Sync: auf den aktuellen Stand bringen, fehlende Teile mit Startwerten ergänzen. */
export function normalizeData(data: Partial<AppData>): AppData {
  return { ...initialData(), ...upgrade(data), version: DATA_VERSION };
}

/** Nur die Daten (ohne Aktionen) – für localStorage und Export. */
function pickData(s: AppData): AppData {
  const out: Partial<AppData> = {};
  for (const k of DATA_KEYS) (out as Record<string, unknown>)[k] = s[k];
  return out as AppData;
}

/**
 * Geänderte Mengen, die schon vor Version 4 für beide Personen zusammen eingetragen waren
 * (Rezept → Zutat → Menge). Nur bei genau dieser Menge wird nicht verdoppelt.
 */
const ALREADY_FOR_TWO: Record<string, Record<string, number>> = {
  'schweinefilet-senf-joghurt-rosenkohl': { schweinefilet: 620, 'z-sahne': 200 },
  'rinder-koefte-couscous': { ei: 60 },
  'avocado-ei-toast-huettenkaese': { avocado: 140 },
};

/**
 * Version 4: Rezepte gelten für 2 Portionen. Unveränderte Basisrezepte kommen aus den neuen Startdaten,
 * eigene und geänderte Rezepte werden verdoppelt.
 */
function recipesForTwo<T extends Partial<AppData>>(data: T): T {
  if (!data.recipes) return data;
  const recipes = Object.fromEntries(
    Object.values(data.recipes).map((r) => {
      const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
      if (fresh) return [r.id, fresh];
      const keep = ALREADY_FOR_TWO[r.id] ?? {};
      const ingredients = r.ingredients.map((i) =>
        keep[i.ingredientId] === i.amount ? i : { ...i, amount: Math.round(i.amount * 2 * 100) / 100 },
      );
      return [r.id, { ...r, ingredients }];
    }),
  );
  return { ...data, recipes };
}

/** Zutaten, die es nicht mehr gibt: alte ID → Ersatz */
const REPLACED_INGREDIENTS: Record<string, string> = { bulgur: 'couscous' };
const replaceIngredient = (id: string) => REPLACED_INGREDIENTS[id] ?? id;

/**
 * Version 5:
 * - Unveränderte Basiszutaten und -rezepte kommen aus den neuen Startdaten (Aufbrauch-Kennzeichen, normales
 *   Rinderhack und normale Sojasauce, Packungsmengen, normale Salzmengen, Couscous statt Bulgur).
 * - Geänderte und eigene Rezepte: Bulgur wird Couscous, gekürzte Salzmengen werden normal (nur wenn sie noch
 *   der alten Startmenge entsprechen), Hinweise zum Salzsparen entfallen und frische Zutaten werden – wie bei
 *   den Startrezepten – auf ganze Packungen gerundet.
 * - Vorrat, Pläne und Extras verweisen auf Couscous statt Bulgur.
 */
function catalogV5<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  const ingredients = seedIngredientMap();
  for (const i of Object.values(data.ingredients ?? {})) {
    if (REPLACED_INGREDIENTS[i.id]) continue;
    if (i.custom || i.modified) ingredients[i.id] = i;
  }
  if (data.ingredients) out.ingredients = ingredients;

  if (data.recipes) {
    const lookup = (id: string) => ingredients[id];
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        if (fresh) return [r.id, fresh];
        const salt = NORMAL_SALT[r.id] ?? {};
        const hadBulgur = r.ingredients.some((i) => REPLACED_INGREDIENTS[i.ingredientId]);
        const merged: Recipe['ingredients'] = [];
        for (const i of r.ingredients) {
          const id = replaceIngredient(i.ingredientId);
          const [from, to] = salt[id] ?? [];
          const amount = from === i.amount ? to! : i.amount;
          const same = merged.find((m) => m.ingredientId === id && m.role === i.role);
          if (same && id !== i.ingredientId) same.amount += amount;
          else merged.push({ ...i, ingredientId: id, amount });
        }
        const { changes } = packAdjustments(merged, lookup);
        const text = (t: string) => removeSaltSaving(hadBulgur ? bulgurToCouscous(t) : t);
        const tips = r.tips && text(r.tips);
        const recipe: Recipe = {
          ...r,
          name: hadBulgur ? bulgurToCouscous(r.name) : r.name,
          steps: r.steps.map(text),
          ingredients: applyPackChanges(merged, changes),
        };
        if (tips) recipe.tips = tips;
        else delete recipe.tips;
        return [r.id, recipe];
      }),
    );
  }

  if (data.pantry) out.pantry = data.pantry.map((p) => ({ ...p, ingredientId: replaceIngredient(p.ingredientId) }));
  if (data.staplesMissing) out.staplesMissing = data.staplesMissing.map(replaceIngredient);
  if (data.persons)
    out.persons = data.persons.map((p) => ({
      ...p,
      extras: p.extras.map((x) => ({ ...x, ingredientId: replaceIngredient(x.ingredientId) })),
    }));
  if (data.plans)
    out.plans = Object.fromEntries(
      Object.entries(data.plans).map(([week, plan]) => [
        week,
        {
          ...plan,
          days: plan.days.map((day) =>
            Object.fromEntries(
              Object.entries(day).map(([slot, entry]) => [
                slot,
                entry?.swaps
                  ? {
                      ...entry,
                      swaps: entry.swaps.map((x) => ({ from: replaceIngredient(x.from), to: replaceIngredient(x.to) })),
                    }
                  : entry,
              ]),
            ),
          ),
        },
      ]),
    );
  return out;
}

/**
 * Version 6: Unveränderte Basiszutaten und -rezepte kommen aus den neuen Startdaten (normale statt Light-Produkte);
 * in geänderten und eigenen Rezepten verschwindet „light“ aus Name, Beschreibung und Schritten.
 */
function withoutLight<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  if (data.ingredients) {
    const ingredients = seedIngredientMap();
    for (const i of Object.values(data.ingredients)) if (i.custom || i.modified) ingredients[i.id] = i;
    out.ingredients = ingredients;
  }
  if (data.recipes)
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        if (fresh) return [r.id, fresh];
        const recipe: Recipe = { ...r, name: removeLight(r.name), steps: r.steps.map(removeLight) };
        if (r.description) recipe.description = removeLight(r.description);
        if (r.tips) recipe.tips = removeLight(r.tips);
        return [r.id, recipe];
      }),
    );
  return out;
}

type Loose = Record<string, unknown>;
/** Entfernt Felder, die es im Datenmodell nicht mehr gibt (ältere Speicherdateien und Sicherungen). */
function without<T extends object>(obj: T, keys: string[]): T {
  const out = { ...obj } as Loose;
  for (const k of keys) delete out[k];
  return out as T;
}

/** Packungen ohne Markt: gleiche Größen zusammengefasst, jeweils zum günstigsten Preis. */
export function mergePacks(packs: { amount: number; price: number }[]): Ingredient['packs'] {
  const best = new Map<number, number>();
  for (const p of packs) if (!best.has(p.amount) || p.price < best.get(p.amount)!) best.set(p.amount, p.price);
  return [...best.entries()].sort((a, b) => a[0] - b[0]).map(([amount, price]) => ({ amount, price }));
}

/**
 * Version 7: Die App wird einfacher.
 * - Keine Märkte mehr: Packungen werden je Größe zum günstigsten Preis zusammengefasst; Markt-Einstellung entfällt.
 * - Unveränderte Basiszutaten und -rezepte kommen aus den neuen Startdaten; aus geänderten und eigenen Rezepten
 *   verschwindet der Tag „meal-prep“ (Meal Prep gibt es nicht mehr).
 * - Entfernt: Vorkoch-Einstellung, Teller-Gewicht an Mahlzeiten, Gewichtsverlauf und das Altfeld vegFactor.
 */
function simplifyV7<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  if (data.ingredients) {
    const ingredients = seedIngredientMap();
    for (const i of Object.values(data.ingredients))
      if (i.custom || i.modified) ingredients[i.id] = { ...i, packs: mergePacks(i.packs ?? []) };
    out.ingredients = ingredients;
  }
  if (data.recipes)
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        return [r.id, fresh || { ...r, tags: r.tags.filter((t) => t !== 'meal-prep') }];
      }),
    );
  if (data.shopping) out.shopping = without(data.shopping, ['store', 'prepLateWeekEarly']);
  if (data.persons) out.persons = data.persons.map((p) => without(p, ['weightLog', 'vegFactor']));
  if (data.plans)
    out.plans = Object.fromEntries(
      Object.entries(data.plans).map(([week, plan]) => [
        week,
        {
          ...plan,
          days: plan.days.map((day) =>
            Object.fromEntries(
              Object.entries(day).map(([slot, entry]) => [
                slot,
                entry && without(entry, ['cookedWeight', 'potWeight']),
              ]),
            ),
          ),
        },
      ]),
    );
  return out;
}

/**
 * Version 8: Pute und Hähnchen gibt es in 400-g-Packungen. Unveränderte Basiszutaten und -rezepte kommen aus den
 * neuen Startdaten; in geänderten und eigenen Rezepten wird die alte Packungsmenge (800 g Pute, 600 g Hähnchen)
 * zu 400 g. Andere Mengen und Mengen, die nur für eine Mahlzeit im Plan geändert wurden, bleiben.
 */
function smallerMeatV8<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  if (data.ingredients) {
    const ingredients = seedIngredientMap();
    for (const i of Object.values(data.ingredients)) if (i.custom || i.modified) ingredients[i.id] = i;
    out.ingredients = ingredients;
  }
  if (data.recipes)
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        if (fresh) return [r.id, fresh];
        const ingredients = r.ingredients.map((i) => {
          const [from, to] = SMALLER_MEAT[i.ingredientId] ?? [];
          return from === i.amount ? { ...i, amount: to! } : i;
        });
        return [r.id, { ...r, ingredients }];
      }),
    );
  return out;
}

/**
 * Version 9: Putenhack gibt es nicht mehr. Unveränderte Basiszutaten und -rezepte kommen aus den neuen Startdaten
 * (Hähnchen-Chili statt Putenhack-Chili, umbenannt in {@link RENAMED_RECIPES}). In geänderten und eigenen Rezepten,
 * im Vorrat, bei festen Extras und im Plan (Austausch, angepasste Mengen) wird Putenhack zu Hähnchenbrust.
 * Hat jemand die Zutat Putenhack selbst geändert, bleibt sie als eigene Zutat und alles verweist weiter darauf.
 */
function withoutTurkeyMince<T extends Partial<AppData>>(data: T): T {
  const { from, to } = NO_TURKEY_MINCE;
  const own = data.ingredients?.[from];
  if (own && (own.custom || own.modified))
    return { ...data, ingredients: { ...data.ingredients, [from]: { ...own, custom: true, modified: false } } };

  const out = { ...data };
  const swap = (id: string) => (id === from ? to : id);
  if (data.ingredients) {
    const ingredients = seedIngredientMap();
    for (const i of Object.values(data.ingredients)) if (i.custom || i.modified) ingredients[i.id] = i;
    out.ingredients = ingredients;
  }
  if (data.recipes)
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        if (fresh) return [r.id, fresh];
        if (!r.ingredients.some((i) => i.ingredientId === from)) return [r.id, r];
        const recipe: Recipe = {
          ...r,
          name: turkeyMinceToChicken(r.name),
          steps: r.steps.map(turkeyMinceToChicken),
          ingredients: r.ingredients.map((i) => ({ ...i, ingredientId: swap(i.ingredientId) })),
        };
        if (r.description) recipe.description = turkeyMinceToChicken(r.description);
        if (r.tips) recipe.tips = turkeyMinceToChicken(r.tips);
        return [r.id, recipe];
      }),
    );
  if (data.pantry) out.pantry = data.pantry.map((p) => ({ ...p, ingredientId: swap(p.ingredientId) }));
  if (data.staplesMissing) out.staplesMissing = data.staplesMissing.map(swap);
  if (data.persons)
    out.persons = data.persons.map((p) => ({
      ...p,
      extras: p.extras.map((x) => ({ ...x, ingredientId: swap(x.ingredientId) })),
    }));
  if (data.plans)
    out.plans = Object.fromEntries(
      Object.entries(data.plans).map(([week, plan]) => [
        week,
        {
          ...plan,
          days: plan.days.map((day) =>
            Object.fromEntries(
              Object.entries(day).map(([slot, entry]) => {
                if (!entry) return [slot, entry];
                const e: PlanEntry = { ...entry };
                if (e.swaps) e.swaps = e.swaps.map((x) => ({ from: swap(x.from), to: swap(x.to) }));
                if (e.amounts) e.amounts = Object.fromEntries(Object.entries(e.amounts).map(([k, v]) => [swap(k), v]));
                return [slot, e];
              }),
            ),
          ),
        },
      ]),
    );
  return out;
}

/** Version 9: Eigene Aktivitätswerte (PAL) gibt es nicht mehr; es gilt die nächste vorgegebene Stufe. */
function palFromOptions<T extends Partial<AppData>>(data: T): T {
  if (!data.persons) return data;
  return {
    ...data,
    persons: data.persons.map((p) => (typeof p.pal === 'number' ? { ...p, pal: nearestPal(p.pal) } : p)),
  };
}

/**
 * Version 10: Griechischer Joghurt gibt es auch im 150-g-Becher. Unveränderte Basiszutaten und -rezepte kommen aus
 * den neuen Startdaten; eine selbst geänderte Zutat bekommt den Becher dazu. In geänderten Rezepten wird die alte
 * Joghurtmenge angepasst, wenn sie noch genau der bisherigen Startmenge entspricht.
 */
function yogurtCupsV10<T extends Partial<AppData>>(data: T): T {
  const out = { ...data };
  if (data.ingredients) {
    const ingredients = seedIngredientMap();
    for (const i of Object.values(data.ingredients)) if (i.custom || i.modified) ingredients[i.id] = i;
    const own = data.ingredients.griechjoghurt;
    if (own?.modified && !own.packs.some((p) => p.amount === YOGURT_CUPS.pack.amount))
      ingredients.griechjoghurt = { ...own, packs: mergePacks([...own.packs, YOGURT_CUPS.pack]) };
    out.ingredients = ingredients;
  }
  if (data.recipes)
    out.recipes = Object.fromEntries(
      Object.values(data.recipes).map((r) => {
        const fresh = r.origin === 'basis' && !r.modified && seedRecipe(r.id);
        if (fresh) return [r.id, fresh];
        const [from, to] = YOGURT_CUPS.recipes[r.id] ?? [];
        if (from === undefined) return [r.id, r];
        const ingredients = r.ingredients.map((i) =>
          i.ingredientId === 'griechjoghurt' && i.amount === from ? { ...i, amount: to! } : i,
        );
        return [r.id, { ...r, ingredients }];
      }),
    );
  return out;
}

function withWeek(plans: Record<string, WeekPlan>, weekStart: string): WeekPlan {
  return plans[weekStart] ?? emptyWeek(weekStart);
}

export const useStore = create<AppData & AppActions>()(
  persist(
    (set, get) => ({
      ...initialData(),

      savePerson: (p) =>
        set((s) => ({
          persons: s.persons.map((x) => (x.id === p.id ? p : x)),
        })),
      addPerson: () => {
        const id = `p${Date.now().toString(36)}`;
        const template = structuredClone(DEFAULT_PERSONS[1]);
        set((s) => ({
          persons: [...s.persons, { ...template, id, name: 'Neue Person', extras: [] }],
        }));
        return id;
      },
      removePerson: (id) => set((s) => ({ persons: s.persons.filter((p) => p.id !== id) })),

      ensureWeek: (weekStart) => {
        if (!get().plans[weekStart])
          set((s) => ({
            plans: { ...s.plans, [weekStart]: emptyWeek(weekStart) },
          }));
      },
      setPlan: (plan) => set((s) => ({ plans: { ...s.plans, [plan.weekStart]: plan } })),
      setEntry: (weekStart, day, slot, entry) =>
        set((s) => {
          const plan = withWeek(s.plans, weekStart);
          const days = plan.days.map((d, i) => {
            if (i !== day) return d;
            const next = { ...d };
            if (entry) next[slot] = entry;
            else delete next[slot];
            return next;
          });
          return { plans: { ...s.plans, [weekStart]: { ...plan, days } } };
        }),
      patchEntry: (weekStart, day, slot, patch) =>
        set((s) => {
          const plan = withWeek(s.plans, weekStart);
          const current = plan.days[day]?.[slot];
          if (!current) return {};
          const days = plan.days.map((d, i) => (i === day ? { ...d, [slot]: { ...current, ...patch } } : d));
          return { plans: { ...s.plans, [weekStart]: { ...plan, days } } };
        }),
      moveEntry: (weekStart, [fd, fs], [td, ts]) =>
        set((s) => {
          const plan = withWeek(s.plans, weekStart);
          const days = plan.days.map((d) => ({ ...d }));
          const a = days[fd][fs];
          const b = days[td][ts];
          if (b) days[fd][fs] = b;
          else delete days[fd][fs];
          if (a) days[td][ts] = a;
          else delete days[td][ts];
          return { plans: { ...s.plans, [weekStart]: { ...plan, days } } };
        }),
      copyWeek: (from, to) =>
        set((s) => {
          const src = s.plans[from];
          if (!src) return {};
          const days = src.days.map((d) =>
            Object.fromEntries(Object.entries(d).map(([k, e]) => [k, { ...e!, cooked: false, locked: false }])),
          );
          return {
            plans: {
              ...s.plans,
              [to]: { weekStart: to, days, note: `Kopie von ${from}` },
            },
          };
        }),

      saveRecipe: (r) =>
        set((s) => {
          const isBase = r.origin === 'basis' || !!seedRecipe(r.id);
          const saved: Recipe = isBase ? { ...r, origin: 'basis', modified: true } : { ...r, origin: 'eigen' };
          return {
            recipes: { ...s.recipes, [r.id]: saved },
            hiddenRecipes: s.hiddenRecipes.filter((x) => x !== r.id),
          };
        }),
      deleteRecipe: (id) =>
        set((s) => {
          if (s.recipes[id]?.origin === 'basis') return { hiddenRecipes: [...new Set([...s.hiddenRecipes, id])] };
          const recipes = { ...s.recipes };
          delete recipes[id];
          return { recipes, favorites: s.favorites.filter((x) => x !== id) };
        }),
      restoreRecipe: (id) => set((s) => ({ hiddenRecipes: s.hiddenRecipes.filter((x) => x !== id) })),
      resetRecipe: (id) =>
        set((s) => {
          const original = seedRecipe(id);
          return original ? { recipes: { ...s.recipes, [id]: original } } : {};
        }),
      toggleFavorite: (id) =>
        set((s) => ({
          favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id],
        })),

      saveIngredient: (i) =>
        set((s) => {
          const isBase = !!seedIngredient(i.id) && !s.ingredients[i.id]?.custom;
          const saved: Ingredient = isBase ? { ...i, custom: false, modified: true } : { ...i, custom: true };
          return { ingredients: { ...s.ingredients, [i.id]: saved } };
        }),
      deleteIngredient: (id) =>
        set((s) => {
          if (!s.ingredients[id]?.custom) return {};
          const ingredients = { ...s.ingredients };
          delete ingredients[id];
          return { ingredients };
        }),
      resetIngredient: (id) =>
        set((s) => {
          const original = seedIngredient(id);
          return original ? { ingredients: { ...s.ingredients, [id]: original } } : {};
        }),

      setPantry: (items) => set({ pantry: items }),
      upsertPantry: (item, index) =>
        set((s) => {
          const pantry = [...s.pantry];
          if (index !== undefined && index >= 0) pantry[index] = item;
          else {
            const same = pantry.findIndex((p) => p.ingredientId === item.ingredientId && p.expires === item.expires);
            if (same >= 0)
              pantry[same] = {
                ...pantry[same],
                amount: pantry[same].amount + item.amount,
              };
            else pantry.push(item);
          }
          return { pantry: pantry.filter((p) => p.amount > 0) };
        }),
      removePantry: (index) => set((s) => ({ pantry: s.pantry.filter((_, i) => i !== index) })),
      consume: (lines) =>
        set((s) => {
          const pantry = s.pantry
            .map((p) => ({ ...p }))
            .sort((a, b) => (a.expires ?? '9999').localeCompare(b.expires ?? '9999'));
          for (const l of lines) {
            let rest = l.amount;
            for (const p of pantry) {
              if (rest <= 0) break;
              if (p.ingredientId !== l.ingredientId) continue;
              const take = Math.min(p.amount, rest);
              p.amount -= take;
              rest -= take;
            }
          }
          return { pantry: pantry.filter((p) => p.amount > 0.5) };
        }),
      addToPantry: (lines) => {
        for (const l of lines) get().upsertPantry(l);
      },
      toggleStaple: (id) =>
        set((s) => ({
          staplesMissing: s.staplesMissing.includes(id)
            ? s.staplesMissing.filter((x) => x !== id)
            : [...s.staplesMissing, id],
        })),

      setShopping: (patch) => set((s) => ({ shopping: { ...s.shopping, ...patch } })),
      toggleChecked: (key) => set((s) => ({ checked: { ...s.checked, [key]: !s.checked[key] } })),
      clearChecked: (prefix) =>
        set((s) => ({
          checked: Object.fromEntries(Object.entries(s.checked).filter(([k]) => !k.startsWith(prefix))),
        })),
      reseed: () => {
        const seed = Math.floor(Math.random() * 1_000_000);
        set({ seed });
        return seed;
      },

      setFillSlots: (slots) => set({ fillSlots: slots }),

      importData: (data) => set(normalizeData(data)),
      reset: () => set(initialData()),
    }),
    {
      name: STORAGE_KEY,
      version: DATA_VERSION,
      migrate: migrateStored,
      partialize: (s) => pickData(s),
    },
  ),
);

/**
 * Gespeicherte Daten einer älteren App-Version beim Start auf den aktuellen Stand bringen. Waren sie abgeglichen,
 * gilt der neue Stand ebenfalls als abgeglichen (siehe {@link keepSyncedAcrossUpgrade}).
 */
export function migrateStored(persisted: unknown, version: number): AppData {
  const before = { ...(persisted as Partial<AppData>), version };
  const after = upgrade(before) as AppData;
  // So wie die Daten nach dem Laden exportiert werden: Startwerte ergänzt, nur Datenfelder
  keepSyncedAcrossUpgrade(before as AppData, pickData({ ...initialData(), ...after }));
  return after;
}

export function exportData(): AppData {
  return pickData(useStore.getState());
}

export function isAppData(x: unknown): x is AppData {
  if (!x || typeof x !== 'object') return false;
  const d = x as Partial<AppData>;
  return Array.isArray(d.persons) && typeof d.plans === 'object' && Array.isArray(d.pantry);
}
