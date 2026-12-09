import type { Ingredient, PantryItem, ShopCategory, ShoppingSettings, Slot, TripTime, WeekPlan } from '../types';
import type { Catalog } from './catalog';
import { WEEKDAYS_SHORT, addDays } from './dates';
import { SLOT_LABEL, type WeekResult } from './portions';

export type Trip = 'haupt' | 'frisch';

export interface Use {
  ingredientId: string;
  amount: number;
  dayIndex: number;
  slot: Slot;
  recipeId: string;
}

export interface PackChoice {
  count: number;
  packAmount: number;
  cost: number;
  leftover: number;
}

export interface ShoppingLine {
  key: string;
  ingredient: Ingredient;
  trip: Trip;
  need: number;
  fromPantry: number;
  toBuy: number;
  uses: Use[];
  packs: PackChoice[];
  hints: string[];
  /** nennenswerter Packungsrest (g) bei Zutaten, die nicht lange halten */
  leftover?: number;
}

export interface TripList {
  trip: Trip;
  /** Tag relativ zum Wochenmontag (-2 = Samstag davor) */
  dayOffset: number;
  date: string;
  time: TripTime;
  lines: ShoppingLine[];
  /** Kosten zum günstigsten Richtpreis; Zutaten ohne Preis zählen als fehlend */
  total: { cost: number; missingPrices: number };
}

export interface ShoppingResult {
  trips: TripList[];
  staples: Ingredient[];
}

export const SHOP_ORDER: ShopCategory[] = [
  'Obst & Gemüse',
  'Brot & Backwaren',
  'Kühlregal',
  'Fleisch & Fisch',
  'Tiefkühl',
  'Trockenware',
  'Konserven',
  'Gewürze, Öle & Saucen',
];

const FREEZE_GROUPS = new Set([
  'gefluegel',
  'rind',
  'lamm',
  'schwein',
  'fettfisch',
  'magerfisch',
  'meeresfruechte',
  'brot',
]);

/** Alle Zutatenmengen der noch nicht gekochten Mahlzeiten einer Woche (ganze Gerichte, wie im Rezept). */
export function collectUses(plan: WeekPlan, week: WeekResult): Use[] {
  const uses: Use[] = [];
  week.days.forEach((day, dayIndex) => {
    for (const entry of day.entries) {
      if (plan.days[dayIndex]?.[entry.slot]?.cooked) continue;
      for (const line of entry.lines) {
        if (line.amount <= 0) continue;
        uses.push({
          ingredientId: line.ingredientId,
          amount: line.amount,
          dayIndex,
          slot: entry.slot,
          recipeId: entry.recipeId,
        });
      }
    }
  });
  return uses;
}

/** Möglichkeiten je Packungsgröße; 2 % Toleranz, damit 302 g nicht zwei 300-g-Packungen auslösen. */
export function packChoices(ing: Ingredient, amount: number): PackChoice[] {
  return ing.packs.map((p) => {
    const count = Math.max(1, Math.ceil(amount / p.amount - 0.02));
    return {
      count,
      packAmount: p.amount,
      cost: count * p.price,
      leftover: count * p.amount - amount,
    };
  });
}

export const TRIP_TIME_LABEL: Record<TripTime, string> = {
  'vor-mittag': 'vor dem Mittagessen',
  'vor-abend': 'vor dem Abendessen',
  'nach-abend': 'nach dem Abendessen',
};

/** Reihenfolge innerhalb eines Tages: Mahlzeiten und Einkaufszeiten auf einer Achse */
const SLOT_MOMENT: Record<Slot, number> = { fruehstueck: 0, mittag: 1, snack: 2, abend: 3 };
const TRIP_MOMENT: Record<TripTime, number> = { 'vor-mittag': 0.5, 'vor-abend': 2.5, 'nach-abend': 3.5 };

export function tripMoment(day: number, time: TripTime = 'vor-mittag'): number {
  return day * 10 + TRIP_MOMENT[time];
}

/** Wann eine Zutat gebraucht wird (Tag und Mahlzeit auf derselben Achse wie die Einkaufszeiten). */
export function neededAt(use: Pick<Use, 'dayIndex' | 'slot'>): number {
  return use.dayIndex * 10 + SLOT_MOMENT[use.slot];
}

function tripFor(ing: Ingredient, use: Use, s: ShoppingSettings): Trip {
  if (!s.freshTripEnabled || neededAt(use) < tripMoment(s.freshTripDay, s.freshTripTime)) return 'haupt';
  const ageAtUse = use.dayIndex - s.mainTripDay;
  return ageAtUse > ing.shelfDays ? 'frisch' : 'haupt';
}

export function buildShopping(
  plan: WeekPlan,
  week: WeekResult,
  catalog: Catalog,
  pantry: PantryItem[],
  staplesMissing: string[],
  settings: ShoppingSettings,
): ShoppingResult {
  const uses = collectUses(plan, week).sort((a, b) => a.dayIndex - b.dayIndex);

  // Vorrat nach Ablaufdatum sortiert, damit zuerst verbraucht wird, was zuerst abläuft
  const stock = new Map<string, { amount: number; expires?: string }[]>();
  for (const p of pantry) {
    const list = stock.get(p.ingredientId) ?? [];
    list.push({ amount: p.amount, expires: p.expires });
    stock.set(p.ingredientId, list);
  }
  for (const list of stock.values()) list.sort((a, b) => (a.expires ?? '9999').localeCompare(b.expires ?? '9999'));

  const lines = new Map<string, ShoppingLine>();
  for (const use of uses) {
    const ing = catalog.ingredients.get(use.ingredientId);
    if (!ing) continue;
    if (ing.staple && !staplesMissing.includes(ing.id)) continue;

    const useDate = addDays(plan.weekStart, use.dayIndex);
    let remaining = use.amount;
    let fromPantry = 0;
    for (const batch of stock.get(ing.id) ?? []) {
      if (remaining <= 0) break;
      if (batch.amount <= 0 || (batch.expires && batch.expires < useDate)) continue;
      const take = Math.min(batch.amount, remaining);
      batch.amount -= take;
      remaining -= take;
      fromPantry += take;
    }

    const trip = ing.staple ? 'haupt' : tripFor(ing, use, settings);
    const key = `${trip}|${ing.id}`;
    const line =
      lines.get(key) ??
      ({
        key,
        ingredient: ing,
        trip,
        need: 0,
        fromPantry: 0,
        toBuy: 0,
        uses: [],
        packs: [],
        hints: [],
      } as ShoppingLine);
    line.need += use.amount;
    line.fromPantry += fromPantry;
    line.toBuy += remaining;
    line.uses.push(use);
    lines.set(key, line);
  }

  for (const line of lines.values()) {
    const ing = line.ingredient;
    line.packs = line.toBuy > 0 ? packChoices(ing, line.toBuy) : [];
    const tripDay = line.trip === 'haupt' ? settings.mainTripDay : settings.freshTripDay;
    const lastUse = Math.max(...line.uses.map((u) => u.dayIndex));
    if (line.toBuy > 0 && lastUse - tripDay > ing.shelfDays) {
      line.hints.push(
        FREEZE_GROUPS.has(ing.group)
          ? 'Nach dem Einkauf portionieren und einfrieren, am Vortag im Kühlschrank auftauen.'
          : 'Hält nicht bis zum letzten Verwendungstag – möglichst frisch kaufen oder früher einplanen.',
      );
    }
    // Mahlzeiten vor dem Haupteinkauf (z. B. Montagmittag bei Einkauf am Montagabend)
    const early = line.uses.filter((u) => neededAt(u) < tripMoment(settings.mainTripDay, settings.mainTripTime));
    if (line.trip === 'haupt' && line.toBuy > 0 && early.length) {
      const when = [...new Set(early.map((u) => `${WEEKDAYS_SHORT[u.dayIndex]} ${SLOT_LABEL[u.slot]}`))].join(', ');
      line.hints.push(`Schon vor dem Einkauf gebraucht (${when}) – vorher besorgen oder aus dem Vorrat nehmen.`);
    }
    const choice = chosenPack(line);
    if (choice && choice.leftover > choice.packAmount * 0.4 && ing.shelfDays < 30) {
      line.leftover = Math.round(choice.leftover);
    }
  }

  const makeTrip = (trip: Trip): TripList => {
    const dayOffset = trip === 'haupt' ? settings.mainTripDay : settings.freshTripDay;
    const tripLines = [...lines.values()]
      .filter((l) => l.trip === trip)
      .sort(
        (a, b) =>
          SHOP_ORDER.indexOf(a.ingredient.shop) - SHOP_ORDER.indexOf(b.ingredient.shop) ||
          a.ingredient.name.localeCompare(b.ingredient.name, 'de'),
      );
    const total = { cost: 0, missingPrices: 0 };
    for (const l of tripLines) {
      if (l.toBuy <= 0) continue;
      const p = chosenPack(l);
      if (p) total.cost += p.cost;
      else total.missingPrices++;
    }
    return {
      trip,
      dayOffset,
      date: addDays(plan.weekStart, dayOffset),
      time: (trip === 'haupt' ? settings.mainTripTime : settings.freshTripTime) ?? 'vor-mittag',
      lines: tripLines,
      total,
    };
  };

  const trips = settings.freshTripEnabled ? [makeTrip('haupt'), makeTrip('frisch')] : [makeTrip('haupt')];

  const staples = staplesMissing.map((id) => catalog.ingredients.get(id)).filter((x): x is Ingredient => !!x);
  return { trips, staples };
}

/** Günstigste Packungswahl (bei gleichem Preis die mit weniger Rest). */
export function chosenPack(line: Pick<ShoppingLine, 'packs'>): PackChoice | undefined {
  if (!line.packs.length) return undefined;
  return line.packs.reduce((best, p) =>
    p.cost < best.cost || (p.cost === best.cost && p.leftover < best.leftover) ? p : best,
  );
}
