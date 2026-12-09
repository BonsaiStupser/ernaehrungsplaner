/**
 * Zusammenführen zweier Stände beim Abgleich (Drei-Wege-Merge).
 *
 * Grundlage ist der letzte gemeinsame Stand. Beide Seiten werden in kleine Einheiten zerlegt – eine Mahlzeit im
 * Plan, ein Rezept, eine Zutat, eine Person, ein Vorratsposten, ein Haken in der Einkaufsliste, ein Favorit, eine
 * Einstellung. Hat nur eine Seite eine Einheit geändert, gilt diese Änderung. Haben beide dieselbe Einheit
 * unterschiedlich geändert, ist das ein Konflikt, den der Nutzer entscheidet.
 */
import type { AppData } from '../state/store';
import { SLOTS, type Slot, type WeekPlan } from '../types';
import { WEEKDAYS, addDays, formatShort } from './dates';
import { formatNumber } from './nutrition';
import { SLOT_LABEL } from './portions';
import { compactData, expandData, type CompactData } from './sync';

/** Einheit → ihr Inhalt als JSON (fehlt = gibt es nicht bzw. leer) */
type Units = Map<string, string>;

export type Choice = 'mine' | 'theirs';

export interface Conflict {
  key: string;
  /** Inhalt auf diesem Gerät bzw. auf dem anderen (JSON); undefined = gelöscht bzw. leer */
  mine?: string;
  theirs?: string;
}

export interface MergeResult {
  conflicts: Conflict[];
  /** Ergebnis mit den gewählten Seiten; Konflikte ohne Wahl behalten den Stand dieses Geräts. */
  build: (choices?: Record<string, Choice>) => AppData;
}

const SHOPPING_FIELDS = ['mainTripDay', 'mainTripTime', 'freshTripDay', 'freshTripTime', 'freshTripEnabled'] as const;

function flatten(d: CompactData): { units: Units; order: string[] } {
  const units: Units = new Map();
  const put = (key: string, value: unknown) => {
    if (value === undefined) return;
    units.set(key, JSON.stringify(value));
  };
  for (const p of d.persons) put(`person:${p.id}`, p);
  for (const week of Object.values(d.plans)) {
    put(`week:${week.weekStart}`, true);
    put(`note:${week.weekStart}`, week.note || undefined);
    week.days.forEach((day, i) => {
      for (const slot of SLOTS) put(`meal:${week.weekStart}:${i}:${slot}`, day[slot] ?? undefined);
    });
  }
  for (const r of d.recipes) put(`recipe:${r.id}`, r);
  for (const i of d.ingredients) put(`ingredient:${i.id}`, i);
  for (const id of d.favorites) put(`favorite:${id}`, true);
  for (const id of d.hiddenRecipes) put(`hidden:${id}`, true);
  for (const id of d.staplesMissing) put(`staple:${id}`, true);
  const seen = new Map<string, number>();
  for (const p of d.pantry) {
    const id = `${p.ingredientId}:${p.expires ?? ''}`;
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    put(`pantry:${id}:${n}`, p);
  }
  for (const [k, v] of Object.entries(d.checked)) if (v) put(`checked:${k}`, true);
  for (const f of SHOPPING_FIELDS) put(`shopping:${f}`, d.shopping[f]);
  put('fillSlots', d.fillSlots);
  put('seed', d.seed);
  return { units, order: [...units.keys()] };
}

const after = (key: string, prefix: string) => key.slice(prefix.length);

/** Felder in der Reihenfolge von `ref` (sofern vorhanden), übrige dahinter */
function orderLike<T extends object>(obj: T, ref: object | undefined): T {
  const keys = Object.keys(obj);
  const first = Object.keys(ref ?? {}).filter((k) => k in obj);
  return Object.fromEntries(
    [...first, ...keys.filter((k) => !first.includes(k))].map((k) => [k, obj[k as keyof T]]),
  ) as T;
}

function unflatten(units: Units, order: string[], template: CompactData): CompactData {
  const out: CompactData = {
    ...template,
    persons: [],
    plans: {},
    recipes: [],
    ingredients: [],
    favorites: [],
    hiddenRecipes: [],
    staplesMissing: [],
    pantry: [],
    checked: {},
    shopping: { ...template.shopping },
  };
  for (const f of SHOPPING_FIELDS) delete out.shopping[f];
  const week = (weekStart: string): WeekPlan =>
    (out.plans[weekStart] ??= { weekStart, days: Array.from({ length: 7 }, () => ({})) });
  for (const key of order) {
    const raw = units.get(key);
    if (raw === undefined) continue;
    const value = JSON.parse(raw);
    if (key.startsWith('person:')) out.persons.push(value);
    else if (key.startsWith('week:')) week(after(key, 'week:'));
    else if (key.startsWith('note:')) week(after(key, 'note:')).note = value;
    else if (key.startsWith('meal:')) {
      const [weekStart, day, slot] = after(key, 'meal:').split(':');
      week(weekStart).days[Number(day)][slot as Slot] = value;
    } else if (key.startsWith('recipe:')) out.recipes.push(value);
    else if (key.startsWith('ingredient:')) out.ingredients.push(value);
    else if (key.startsWith('favorite:')) out.favorites.push(after(key, 'favorite:'));
    else if (key.startsWith('hidden:')) out.hiddenRecipes.push(after(key, 'hidden:'));
    else if (key.startsWith('staple:')) out.staplesMissing.push(after(key, 'staple:'));
    else if (key.startsWith('pantry:')) out.pantry.push(value);
    else if (key.startsWith('checked:')) out.checked[after(key, 'checked:')] = true;
    else if (key.startsWith('shopping:'))
      (out.shopping as unknown as Record<string, unknown>)[after(key, 'shopping:')] = value;
    else if (key === 'fillSlots') out.fillSlots = value;
    else if (key === 'seed') out.seed = value;
  }
  // Feldreihenfolge wie auf diesem Gerät, damit ein unveränderter Stand denselben Fingerabdruck behält
  out.shopping = orderLike(out.shopping, template.shopping);
  for (const [weekStart, w] of Object.entries(out.plans)) {
    const ref = template.plans[weekStart];
    const days = w.days.map((day, i) =>
      orderLike(Object.fromEntries(SLOTS.filter((s) => day[s]).map((s) => [s, day[s]])), ref?.days[i]),
    );
    out.plans[weekStart] = orderLike({ ...w, days }, ref ?? { weekStart: '', note: '', days: [] });
  }
  return out;
}

/** Was auf beiden Seiten gleich ist, braucht keine Entscheidung (z. B. Zufallszahl für Vorschläge). */
const SILENT = new Set(['seed']);

/**
 * Drei-Wege-Merge: `base` ist der letzte gemeinsame Stand, `mine` der Stand dieses Geräts, `theirs` der aus dem
 * Gist. Alle drei müssen auf dieselbe Datenversion gebracht sein.
 */
export function mergeData(base: AppData, mine: AppData, theirs: AppData): MergeResult {
  const b = flatten(compactData(base)).units;
  const m = flatten(compactData(mine));
  const t = flatten(compactData(theirs));
  const order = [...m.order, ...t.order.filter((k) => !m.units.has(k))];
  const keys = new Set([...b.keys(), ...m.units.keys(), ...t.units.keys()]);
  const merged: Units = new Map();
  const conflicts: Conflict[] = [];
  for (const key of keys) {
    const bv = b.get(key);
    const mv = m.units.get(key);
    const tv = t.units.get(key);
    let value: string | undefined;
    if (mv === tv || tv === bv) value = mv;
    else if (mv === bv) value = tv;
    else {
      value = mv;
      if (!SILENT.has(key)) conflicts.push({ key, mine: mv, theirs: tv });
    }
    if (value !== undefined) merged.set(key, value);
  }
  const template = compactData(mine);
  return {
    conflicts,
    build: (choices = {}) => {
      const units = new Map(merged);
      for (const c of conflicts) {
        const value = choices[c.key] === 'theirs' ? c.theirs : c.mine;
        if (value === undefined) units.delete(c.key);
        else units.set(c.key, value);
      }
      return expandData(unflatten(units, order, template));
    },
  };
}

/* ---------- Beschreibung für die Anzeige ---------- */

export interface ConflictText {
  /** Was betroffen ist, z. B. „Mittwoch, 9. Dez. – Abendessen“ */
  what: string;
  mine: string;
  theirs: string;
}

const TRIP_TIME: Record<string, string> = {
  'vor-mittag': 'vor dem Mittagessen',
  'vor-abend': 'vor dem Abendessen',
  'nach-abend': 'nach dem Abendessen',
};

const SHOPPING_LABEL: Record<string, string> = {
  mainTripDay: 'Einkauf: Tag des Haupteinkaufs',
  mainTripTime: 'Einkauf: Uhrzeit des Haupteinkaufs',
  freshTripDay: 'Einkauf: Tag des Frischeinkaufs',
  freshTripTime: 'Einkauf: Uhrzeit des Frischeinkaufs',
  freshTripEnabled: 'Einkauf: Frischeinkauf',
};

/** Konflikt in Worten; `mine`/`theirs` liefern Namen von Rezepten und Zutaten der jeweiligen Seite. */
export function describeConflict(c: Conflict, mine: AppData, theirs: AppData): ConflictText {
  const parse = (raw: string | undefined) => (raw === undefined ? undefined : JSON.parse(raw));
  const [kind, ...rest] = c.key.split(':');
  const id = rest.join(':');
  const side = (raw: string | undefined, data: AppData): string => {
    const v = parse(raw);
    if (v === undefined) return kind === 'meal' ? 'leer' : 'gelöscht';
    switch (kind) {
      case 'meal': {
        const name = data.recipes[v.recipeId]?.name ?? 'unbekanntes Rezept';
        const flags = [
          v.cooked && 'gekocht',
          v.locked && 'gesperrt',
          v.swaps?.length && 'Zutaten getauscht',
          v.amounts && 'Mengen angepasst',
        ].filter(Boolean);
        return flags.length ? `${name} (${flags.join(', ')})` : name;
      }
      case 'note':
        return `„${v}“`;
      case 'pantry':
        return `${formatNumber(v.amount)} g`;
      case 'fillSlots':
        return (v as Slot[]).map((s) => SLOT_LABEL[s]).join(', ') || 'keine';
      case 'shopping':
        if (typeof v === 'boolean') return v ? 'an' : 'aus';
        if (typeof v === 'number') return v < 0 ? `${WEEKDAYS[7 + v]} davor` : WEEKDAYS[v];
        return TRIP_TIME[v] ?? String(v);
      default:
        return 'geändert';
    }
  };
  const name = (pick: (d: AppData) => string | undefined) => pick(mine) ?? pick(theirs) ?? id;
  let what: string;
  switch (kind) {
    case 'meal': {
      const [weekStart, day, slot] = rest;
      const date = addDays(weekStart, Number(day));
      what = `${WEEKDAYS[Number(day)]}, ${formatShort(date)} – ${SLOT_LABEL[slot as Slot]}`;
      break;
    }
    case 'note':
      what = `Notiz zur Woche ab ${formatShort(id)}`;
      break;
    case 'person':
      what = `Person „${name((d) => d.persons.find((p) => p.id === id)?.name)}“`;
      break;
    case 'recipe':
      what = `Rezept „${name((d) => d.recipes[id]?.name)}“`;
      break;
    case 'ingredient':
      what = `Zutat „${name((d) => d.ingredients[id]?.name)}“`;
      break;
    case 'pantry': {
      const [ingredientId, expires] = rest;
      const ingredient = mine.ingredients[ingredientId]?.name ?? theirs.ingredients[ingredientId]?.name ?? ingredientId;
      what = `Vorrat: ${ingredient}${expires ? ` (bis ${formatShort(expires)})` : ''}`;
      break;
    }
    case 'shopping':
      what = SHOPPING_LABEL[id] ?? 'Einkauf';
      break;
    case 'fillSlots':
      what = 'Vorschlagen füllt';
      break;
    default:
      what = c.key;
  }
  return { what, mine: side(c.mine, mine), theirs: side(c.theirs, theirs) };
}
