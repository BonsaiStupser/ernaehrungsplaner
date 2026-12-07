import { SLOTS, type Recipe, type ShoppingSettings, type Slot, type WeekPlan } from '../types';
import type { Catalog } from './catalog';
import { WEEKDAYS_SHORT } from './dates';
import { SLOT_LABEL, type WeekResult } from './portions';

/**
 * Meal-Prep-Auswertung einer Woche.
 *
 * Vorbereitet wird an den Einkaufstagen (nach dem Einkauf, damit die Zutaten da sind).
 * Jede Mahlzeit wird dem letzten Vorbereitungstag davor zugeordnet und bewertet:
 *  - lohnt:     komplett vorkochen – am Wochenende immer (entlastet die Werktage), an einem Werktag nur,
 *               wenn das Gericht mehrfach gegessen wird oder parallel zu anderen gart
 *  - teilweise: Beilagen oder Gemüse vorbereiten, die für mindestens zwei Mahlzeiten gebraucht werden
 *  - bedingt:   ließe sich an einem Werktag vorkochen, verschiebt aber nur Arbeit innerhalb der Woche
 *  - vorabend:  muss über Nacht quellen (Overnight Oats, Bircher-Müsli) – am Vorabend ansetzen
 *  - frisch:    besser frisch zubereiten (Fisch, kein Vorbereitungstag davor)
 *  - unnoetig:  frisch genauso schnell, Wochenende oder nur für diese eine Mahlzeit vorzubereiten
 */

export type PrepVerdict = 'lohnt' | 'teilweise' | 'vorabend' | 'bedingt' | 'frisch' | 'unnoetig';

export interface PrepUse {
  dayIndex: number;
  slot: Slot;
  recipe: Recipe;
}

export interface PrepEntry extends PrepUse {
  verdict: PrepVerdict;
  reason: string;
  /** Minuten, die am Esstag wegfallen */
  savedMinutes: number;
  totalMinutes: number;
  /** Index des letzten Vorbereitungstags vor dem Esstag */
  window?: number;
  /** Index in PrepPlan.sessions, falls vorbereitet wird */
  session?: number;
  freeze?: boolean;
  /** Vorkochbare Alternativen für lange Gerichte unter der Woche */
  alternatives: Recipe[];
  /** Was am Vorabend zu tun ist (über Nacht quellen lassen, auftauen) */
  evening?: string;
}

export interface PrepDish {
  recipe: Recipe;
  uses: PrepUse[];
  portions: number;
  freeze: boolean;
}

export type ComponentKind = 'kochen' | 'schneiden' | 'waschen';

export interface PrepComponent {
  ingredientId: string;
  kind: ComponentKind;
  amount: number;
  uses: PrepUse[];
}

export interface PrepSession {
  /** Tag relativ zum Montag (−1 = Sonntag davor) */
  dayOffset: number;
  /** Einkauf, dessen Zutaten verarbeitet werden */
  trip: 'haupt' | 'frisch';
  dishes: PrepDish[];
  components: PrepComponent[];
  minutes: number;
}

/** Vorschlag: ein vorkochbares Gericht in doppelter Menge kochen und an einem zweiten Tag essen. */
export interface DoubleSuggestion {
  recipe: Recipe;
  source: PrepUse;
  /** Mahlzeit, die ersetzt würde */
  target: PrepEntry;
  freeze: boolean;
  /** Minuten, die am Zieltag wegfallen */
  saves: number;
}

export interface PrepPlan {
  entries: PrepEntry[];
  sessions: PrepSession[];
  /** Kochzeit Montag bis Freitag ohne Vorbereitung und die Ersparnis durch Vorbereitung */
  weekdayMinutes: number;
  weekdaySaved: number;
  sessionMinutes: number;
  /** Vorbereitungszeit am Wochenende bzw. an Werktagen */
  weekendSessionMinutes: number;
  weekdaySessionMinutes: number;
  /** Entlastung Montag bis Freitag: gesparte Zeit minus Vorbereitung an Werktagen */
  weekdayRelief: number;
  doubles: DoubleSuggestion[];
  /** Mahlzeiten, für die am Vorabend etwas zu tun ist, nach Tag sortiert */
  evenings: PrepEntry[];
  rating: 'lohnt' | 'bedingt' | 'kaum' | 'leer';
}

/** Frischer Fisch und Meeresfrüchte: nicht vorkochen. Konserven und Räucherfisch sind unkritisch. */
const FRESH_SEAFOOD_GROUPS = new Set(['fettfisch', 'magerfisch', 'meeresfruechte']);
const PRESERVED_SEAFOOD = new Set(['thunfisch', 'raeucherlachs', 'sardinen']);

/** Beilagen, die sich vorkochen lassen, mit ungefährer Garzeit in Minuten. */
const COOK_AHEAD: Record<string, number> = {
  vollkornreis: 30,
  basmati: 15,
  jasminreis: 15,
  quinoa: 15,
  hirse: 15,
  graupen: 30,
  kartoffeln: 20,
  linsenrot: 12,
  belugalinsen: 20,
  berglinsen: 25,
};

/** Gemüse, das geschnitten schnell an Qualität verliert oder nicht geschnitten werden muss. */
const NO_CHOP = new Set([
  'passiertetomaten',
  'tomatendose',
  'tomatenmark',
  'mais',
  'erbsen',
  'spinattk',
  'oliven',
  'kirschtomaten',
  'sprossen',
  'chilischote',
  'knoblauch',
  'ingwer',
  'gurke',
  'tomate',
  'champignons',
  'shiitake',
  'aubergine',
  'radieschen',
]);
const WASH = new Set(['feldsalat', 'roemersalat', 'rucola']);

/** Haltbarkeit im Kühlschrank in Tagen */
const KEEP_DISH = 3;
const KEEP_FISH = 1;
const KEEP_COMPONENT = 3;
const KEEP_SALAD = 2;
/** Aufwärmen oder Anrichten eines vorgekochten Gerichts */
const REHEAT = 5;

/**
 * Gerichte, die sich typischerweise komplett vorkochen lassen: Eintöpfe, Suppen, Currys, Schmorgerichte,
 * Hackgerichte mit Sauce, Aufläufe. „Chili“ zählt nur als Gericht (am Namensanfang oder „Chili con/sin carne“),
 * nicht als Gewürz.
 */
const PREP_DISH =
  /^chili\b|chili (con|sin) carne|curry|eintopf|suppe|gulasch|\bdal\b|bolognese|ragout|ratatouille|geschmort|schmor|minestrone|geschnetzelt|auflauf|lasagne|frikadelle|hackbällchen/i;
/** Davon gut einzufrieren (ohne Sahne-, Joghurt- oder Kokossaucen) */
const FREEZE_DISH =
  /^chili\b|chili (con|sin) carne|eintopf|suppe|gulasch|\bdal\b|bolognese|ragout|minestrone|lasagne|frikadelle|hackbällchen/i;

export interface PrepKind {
  /** Lässt sich komplett vorkochen */
  full: boolean;
  freeze: boolean;
  /** Ohne Stichwort „meal-prep“ am Namen oder an den Stichwörtern erkannt */
  inferred: boolean;
}

/**
 * Ob ein Rezept komplett vorgekocht werden kann: ausdrücklich per Stichwort „meal-prep“ oder erkannt
 * an typischen Gerichten. Das Stichwort „frisch“ schließt ein Rezept aus, frischer Fisch ebenso.
 */
export function prepKind(r: Recipe, catalog: Catalog): PrepKind {
  const tagged = r.tags.includes('meal-prep');
  const freezeTagged = r.tags.includes('einfrieren');
  if (r.tags.includes('frisch')) return { full: false, freeze: false, inferred: false };
  if (tagged) return { full: true, freeze: freezeTagged, inferred: false };
  const typical =
    r.mealType === 'hauptgericht' &&
    !r.tags.includes('salat') &&
    !hasFreshSeafood(r, catalog) &&
    (PREP_DISH.test(r.name) || r.tags.includes('suppe') || r.tags.includes('schmoren'));
  if (!typical) return { full: false, freeze: false, inferred: false };
  const freeze = freezeTagged || FREEZE_DISH.test(r.name) || r.tags.includes('suppe') || r.tags.includes('schmoren');
  return { full: true, freeze, inferred: true };
}

/** Schritte, die zwingend am Vortag erledigt werden müssen – ohne solche mit Mikrowelle als Ausweg */
const OVERNIGHT_STEP = /über Nacht|am Vorabend|mindestens \d+ Stunden/i;
const OPTIONAL_STEP = /Mikrowelle|besser über Nacht/i;

/** Was für ein Rezept am Vorabend zu tun ist, oder undefined. Erkannt an den Zubereitungsschritten. */
export function eveningTask(r: Recipe): string | undefined {
  const steps = r.steps.filter((s) => OVERNIGHT_STEP.test(s) && !OPTIONAL_STEP.test(s));
  if (!steps.length) return undefined;
  if (steps.some((s) => /auftau/i.test(s)) && r.cookMinutes > 0)
    return 'Tiefgekühltes zum Auftauen in den Kühlschrank legen';
  return `in ${r.prepMinutes} min ansetzen und über Nacht in den Kühlschrank stellen`;
}

export function totalMinutes(r: Recipe): number {
  return r.prepMinutes + r.cookMinutes;
}

export function hasFreshSeafood(r: Recipe, catalog: Catalog): boolean {
  return r.ingredients.some((ri) => {
    const ing = catalog.ingredients.get(ri.ingredientId);
    return ing && FRESH_SEAFOOD_GROUPS.has(ing.group) && !PRESERVED_SEAFOOD.has(ing.id);
  });
}

/**
 * Vorbereitungstage: nach dem Haupteinkauf und (falls aktiv) nach dem Frischeinkauf. Wer samstags einkauft,
 * kocht am Sonntag vor – da ist Zeit, und die Zutaten sind schon da.
 */
export function sessionOffsets(settings: ShoppingSettings): number[] {
  const offsets = [settings.mainTripDay === -2 ? -1 : settings.mainTripDay];
  if (settings.freshTripEnabled && settings.freshTripDay > settings.mainTripDay) offsets.push(settings.freshTripDay);
  return offsets;
}

function minutes(n: number): string {
  return `${Math.round(n)} min`;
}

export function whenLabel(u: { dayIndex: number; slot: Slot }): string {
  return `${WEEKDAYS_SHORT[u.dayIndex]} ${SLOT_LABEL[u.slot]}`;
}

/** Vorbereitungstag am Wochenende (Sonntag davor oder Samstag) */
const isWeekendOffset = (dayOffset: number) => dayOffset < 0 || dayOffset >= 5;
/** Ab dieser Garzeit lohnt es sich, ein Gericht parallel zu einem anderen zu kochen */
const PARALLEL_COOK = 15;
/** Gemüse wird für mehrere Mahlzeiten erst ab dieser Gesamtmenge gemeinsam geschnitten */
const MIN_CHOP_GRAMS = 200;
/** Ab dieser Gesamtzeit lohnt es sich, eine Mahlzeit durch ein doppelt gekochtes Gericht zu ersetzen */
const DOUBLE_TARGET = 25;

interface DishCandidate {
  entry: PrepEntry;
  /** Vorbereitungstag, Rezept und Einfrieren: gleiche Schlüssel werden zusammen gekocht */
  key: string;
  keep: number;
  canFreeze: boolean;
  warm: boolean;
  inferred: boolean;
}
interface ComponentCandidate {
  id: string;
  kind: ComponentKind;
  amount: number;
}

/**
 * Tag (relativ zum Montag), an dem eine Mahlzeit gekocht wird: der Vorbereitungstag bei komplett
 * vorgekochten Gerichten, sonst der Esstag. Die Einkaufsliste kauft die Zutaten bis dahin ein.
 */
export function cookDayLookup(prep: PrepPlan): (dayIndex: number, slot: Slot) => number {
  const days = new Map<string, number>();
  for (const s of prep.sessions)
    for (const d of s.dishes) for (const u of d.uses) days.set(`${u.dayIndex}|${u.slot}`, s.dayOffset);
  return (dayIndex, slot) => days.get(`${dayIndex}|${slot}`) ?? dayIndex;
}

export function buildPrepPlan(
  plan: WeekPlan,
  week: WeekResult,
  catalog: Catalog,
  settings: ShoppingSettings,
): PrepPlan {
  const offsets = sessionOffsets(settings);
  const sessions: PrepSession[] = offsets.map((dayOffset, i) => ({
    dayOffset,
    trip: i === 0 ? 'haupt' : 'frisch',
    dishes: [],
    components: [],
    minutes: 0,
  }));
  const entries: PrepEntry[] = [];
  const dishCandidates: DishCandidate[] = [];
  const componentCandidates = new Map<PrepEntry, ComponentCandidate[]>();
  const allRecipes = [...catalog.recipes.values()];
  const planned = new Set(plan.days.flatMap((d) => SLOTS.map((s) => d[s]?.recipeId)));

  const amountsFor = (dayIndex: number, slot: Slot) => {
    const sums = new Map<string, number>();
    for (const l of week.days[dayIndex]?.entries.find((e) => e.slot === slot)?.lines ?? [])
      sums.set(l.ingredientId, (sums.get(l.ingredientId) ?? 0) + l.amount);
    return sums;
  };
  const portionsOf = (u: PrepUse) => week.days[u.dayIndex]?.persons.length || 1;

  // ---- 1. Jede Mahlzeit einordnen: endgültig oder als Kandidat für Gericht bzw. Komponenten ----
  plan.days.forEach((day, dayIndex) => {
    for (const slot of SLOTS) {
      const planEntry = day[slot];
      const recipe = planEntry && catalog.recipes.get(planEntry.recipeId);
      if (!recipe) continue;
      const total = totalMinutes(recipe);
      const windowIndex = offsets.findLastIndex((o) => o < dayIndex);
      const daysAhead = windowIndex >= 0 ? dayIndex - offsets[windowIndex] : Infinity;
      const weekend = dayIndex >= 5;
      const fish = hasFreshSeafood(recipe, catalog);
      const kind = prepKind(recipe, catalog);
      const entry: PrepEntry = {
        dayIndex,
        slot,
        recipe,
        totalMinutes: total,
        savedMinutes: 0,
        window: windowIndex >= 0 ? windowIndex : undefined,
        alternatives: [],
        verdict: 'unnoetig',
        reason: '',
      };
      entries.push(entry);
      entry.evening = eveningTask(recipe);

      // Ohne Kochen, aber über Nacht: der Vorabend ist die Zubereitung
      if (entry.evening && recipe.cookMinutes === 0) {
        entry.verdict = 'vorabend';
        entry.reason = `Muss über Nacht ziehen – am Vorabend ${entry.evening}. Mehrere Portionen auf einmal halten 2–3 Tage.`;
        continue;
      }
      if (total <= 10 || (!kind.full && total <= 15)) {
        entry.reason = `In ${minutes(total)} frisch gemacht – Vorbereiten spart nichts.`;
        continue;
      }
      if (windowIndex < 0) {
        entry.verdict = 'frisch';
        entry.reason = 'Kein Vorbereitungstag davor – frisch kochen.';
        continue;
      }
      if (weekend) {
        entry.reason = 'Wochenende – Zeit zum frisch Kochen.';
        continue;
      }

      const keep = fish ? KEEP_FISH : KEEP_DISH;
      if (kind.full && (daysAhead <= keep || kind.freeze)) {
        entry.freeze = daysAhead > keep;
        dishCandidates.push({
          entry,
          key: `${windowIndex}|${recipe.id}|${entry.freeze}`,
          keep,
          canFreeze: kind.freeze,
          warm: recipe.mealType === 'hauptgericht',
          inferred: kind.inferred,
        });
        continue;
      }

      const amounts = amountsFor(dayIndex, slot);
      const comps: ComponentCandidate[] = [];
      for (const [id, amount] of amounts) {
        const ing = catalog.ingredients.get(id);
        if (!ing) continue;
        if (COOK_AHEAD[id] && !recipe.tags.includes('ofen') && daysAhead <= KEEP_COMPONENT)
          comps.push({ id, kind: 'kochen', amount });
        else if (ing.group === 'gemuese' && !NO_CHOP.has(id) && daysAhead <= KEEP_COMPONENT)
          comps.push({ id, kind: 'schneiden', amount });
        else if (WASH.has(id) && daysAhead <= KEEP_SALAD) comps.push({ id, kind: 'waschen', amount });
      }
      componentCandidates.set(entry, comps);
      entry.verdict = fish ? 'frisch' : 'unnoetig';
      entry.reason = fish
        ? 'Fisch schmeckt frisch zubereitet am besten und hält gegart nur einen Tag.'
        : kind.full
          ? `Hält vorgekocht nur ${KEEP_DISH} Tage, der Vorbereitungstag liegt ${daysAhead} Tage davor.`
          : comps.length
            ? 'Beilagen und Gemüse würden nur für diese eine Mahlzeit vorbereitet – das verschiebt nur Arbeit.'
            : 'Vorbereiten spart hier kaum Zeit.';
    }
  });

  // ---- 2. Ganze Gerichte: am Wochenende immer, an Werktagen nur mehrfach gegessen oder parallel gegart ----
  let groups = new Map<string, DishCandidate[]>();
  const regroup = () => {
    groups = new Map();
    for (const c of dishCandidates) groups.set(c.key, [...(groups.get(c.key) ?? []), c]);
  };
  regroup();
  // Option „Ende der Woche wenig Zeit“: Gerichte, die vom Wochenende aus halten oder sich einfrieren lassen,
  // werden dort statt an einem Werktag vorgekocht
  const weekendWindow = offsets.findLastIndex((o) => isWeekendOffset(o));
  if (settings.prepLateWeekEarly && weekendWindow >= 0) {
    for (const c of dishCandidates) {
      const e = c.entry;
      if (e.window! <= weekendWindow || isWeekendOffset(offsets[e.window!])) continue;
      const daysAhead = e.dayIndex - offsets[weekendWindow];
      if (daysAhead > c.keep && !c.canFreeze) continue;
      e.window = weekendWindow;
      e.freeze = daysAhead > c.keep;
      c.key = `${weekendWindow}|${e.recipe.id}|${e.freeze}`;
    }
    regroup();
  }

  // An Werktagen trägt ein Gericht den Termin, wenn es mehrfach gegessen wird oder mindestens zwei länger
  // garende Gerichte zusammenkommen; weitere Gerichte desselben Tags garen dann parallel mit.
  const longCooking = (c: DishCandidate) => c.entry.recipe.cookMinutes >= PARALLEL_COOK;
  const anchors = new Set(
    dishCandidates.filter((c) => {
      if (isWeekendOffset(offsets[c.entry.window!]) || groups.get(c.key)!.length > 1) return true;
      const longOthers = new Set(
        dishCandidates.filter((o) => o.entry.window === c.entry.window && longCooking(o)).map((o) => o.entry.recipe.id),
      );
      return longCooking(c) && longOthers.size >= 2;
    }),
  );

  for (const c of dishCandidates) {
    const group = groups.get(c.key)!;
    const batched = group.length > 1;
    const weekendSession = isWeekendOffset(offsets[c.entry.window!]);
    const parallel = [...anchors].some(
      (o) => o.entry.window === c.entry.window && o.entry.recipe.id !== c.entry.recipe.id,
    );
    const e = c.entry;
    const prefix = c.inferred ? 'Typisches Vorkoch-Gericht. ' : '';
    if (weekendSession || batched || parallel) {
      e.verdict = 'lohnt';
      e.session = e.window;
      e.savedMinutes = e.totalMinutes - (c.warm ? REHEAT : 0);
      const why = batched
        ? `wird ${group.length}× gegessen, aber nur einmal gekocht`
        : weekendSession
          ? 'nimmt die Arbeit aus der Woche'
          : 'gart parallel zu den anderen Gerichten';
      e.reason =
        prefix +
        (e.freeze
          ? `Vorkochen und einfrieren (${why}); am Vorabend zum Auftauen in den Kühlschrank stellen.`
          : `Komplett vorbereiten (${why}); am Esstag nur ${c.warm ? 'aufwärmen' : 'anrichten'}, hält ${c.keep} Tage.`);
    } else {
      e.verdict = 'bedingt';
      e.freeze = undefined;
      e.reason =
        prefix +
        (settings.prepLateWeekEarly && weekendWindow >= 0
          ? `Hält vom Wochenende bis dahin nicht (${c.keep} Tage) und lässt sich nicht einfrieren; nur dafür unter der Woche vorzukochen verschiebt die Arbeit bloß auf einen anderen Werktag.`
          : 'Ließe sich vorkochen, verschiebt die Arbeit aber nur auf einen anderen Werktag: an dem Vorbereitungstag wird sonst nichts vorgekocht.');
    }
  }

  // ---- 3. Komponenten nur, wenn sie im selben Zeitraum für mindestens zwei Mahlzeiten gebraucht werden ----
  // Gemüse zusätzlich erst ab einer nennenswerten Gesamtmenge; alle beteiligten Mahlzeiten machen mit.
  const compUses = new Map<string, { entry: PrepEntry; amount: number }[]>();
  const compKey = (e: PrepEntry, c: ComponentCandidate) => `${e.window}|${c.id}|${c.kind}`;
  for (const [e, comps] of componentCandidates)
    for (const c of comps)
      compUses.set(compKey(e, c), [...(compUses.get(compKey(e, c)) ?? []), { entry: e, amount: c.amount }]);
  const worthBundling = (key: string, kind: ComponentKind) => {
    const uses = compUses.get(key)!;
    return uses.length > 1 && (kind !== 'schneiden' || uses.reduce((a, u) => a + u.amount, 0) >= MIN_CHOP_GRAMS);
  };

  for (const [e, comps] of componentCandidates) {
    const shared = comps.filter((c) => worthBundling(compKey(e, c), c.kind));
    if (!shared.length) continue;
    const saved =
      shared.filter((c) => c.kind === 'kochen').reduce((a, c) => a + COOK_AHEAD[c.id], 0) +
      shared.filter((c) => c.kind !== 'kochen').length * 3;

    const fish = e.verdict === 'frisch';
    e.verdict = 'teilweise';
    e.session = e.window;
    e.savedMinutes = saved;
    const names = (k: ComponentKind) =>
      shared
        .filter((c) => c.kind === k)
        .map((c) => catalog.ingredients.get(c.id)?.name ?? c.id)
        .join(', ');
    const others = [
      ...new Set(
        shared.flatMap((c) =>
          compUses
            .get(compKey(e, c))!
            .filter((o) => o.entry !== e)
            .map((o) => whenLabel(o.entry)),
        ),
      ),
    ];
    const what = [
      names('kochen') && `${names('kochen')} vorkochen`,
      names('schneiden') && `${names('schneiden')} schneiden`,
      names('waschen') && `${names('waschen')} waschen`,
    ]
      .filter(Boolean)
      .join('; ');
    e.reason = `Gemeinsam mit ${others.join(', ')}: ${what}${fish ? '. Den Fisch frisch zubereiten' : ''}.`;

    const session = sessions[e.window!];
    for (const c of shared) {
      let comp = session.components.find((x) => x.ingredientId === c.id && x.kind === c.kind);
      if (!comp) {
        comp = { ingredientId: c.id, kind: c.kind, amount: 0, uses: [] };
        session.components.push(comp);
      }
      comp.amount += c.amount;
      comp.uses.push({ dayIndex: e.dayIndex, slot: e.slot, recipe: e.recipe });
    }
  }

  // ---- 4. Gerichte je Vorbereitungstag bündeln ----
  for (const e of entries) {
    if (e.verdict !== 'lohnt' || e.session === undefined) continue;
    const session = sessions[e.session];
    let dish = session.dishes.find((d) => d.recipe.id === e.recipe.id && d.freeze === !!e.freeze);
    if (!dish) {
      dish = { recipe: e.recipe, uses: [], portions: 0, freeze: !!e.freeze };
      session.dishes.push(dish);
    }
    dish.uses.push({ dayIndex: e.dayIndex, slot: e.slot, recipe: e.recipe });
    dish.portions += portionsOf(e);
  }

  // Nur Gemüse schneiden oder Salat waschen rechtfertigt keinen eigenen Vorbereitungstermin
  sessions.forEach((s, i) => {
    if (!s.components.length || s.dishes.length || s.components.some((c) => c.kind === 'kochen')) return;
    s.components = [];
    for (const e of entries) {
      if (e.session !== i) continue;
      const fish = hasFreshSeafood(e.recipe, catalog);
      e.verdict = fish ? 'frisch' : 'unnoetig';
      e.session = undefined;
      e.savedMinutes = 0;
      e.reason = fish
        ? 'Fisch schmeckt frisch zubereitet am besten und hält gegart nur einen Tag.'
        : 'Nur Gemüse für mehrere Mahlzeiten zu schneiden – dafür lohnt kein eigener Vorbereitungstermin.';
    }
  });

  // ---- 5. Doppelt kochen: einzeln eingeplante Vorkoch-Gerichte ersetzen eine lange Mahlzeit im selben Zeitraum ----
  const doubles: DoubleSuggestion[] = [];
  const usedTargets = new Set<PrepEntry>();
  const sources = dishCandidates.filter(
    (c) => c.entry.recipe.mealType === 'hauptgericht' && groups.get(c.key)!.length === 1,
  );
  for (const c of sources) {
    const targets = entries
      .filter(
        (t) =>
          t !== c.entry &&
          !usedTargets.has(t) &&
          t.window !== undefined &&
          (t.window === c.entry.window || (!!settings.prepLateWeekEarly && t.window > c.entry.window!)) &&
          t.dayIndex < 5 &&
          t.dayIndex !== c.entry.dayIndex &&
          t.recipe.mealType === 'hauptgericht' &&
          t.recipe.id !== c.entry.recipe.id &&
          t.verdict !== 'lohnt' &&
          t.totalMinutes >= DOUBLE_TARGET &&
          !hasFreshSeafood(t.recipe, catalog) &&
          !plan.days[t.dayIndex][t.slot]?.locked &&
          (t.dayIndex - offsets[c.entry.window!] <= c.keep || c.canFreeze),
      )
      .sort(
        (a, b) =>
          Number(b.recipe.category === c.entry.recipe.category) -
            Number(a.recipe.category === c.entry.recipe.category) || b.totalMinutes - a.totalMinutes,
      );
    const target = targets[0];
    if (!target) continue;
    usedTargets.add(target);
    doubles.push({
      recipe: c.entry.recipe,
      source: { dayIndex: c.entry.dayIndex, slot: c.entry.slot, recipe: c.entry.recipe },
      target,
      freeze: target.dayIndex - offsets[c.entry.window!] > c.keep,
      saves: target.totalMinutes - REHEAT,
    });
  }
  doubles.sort((a, b) => b.saves - a.saves).splice(3);

  // ---- 6. Vorkochbare Alternativen mit derselben Proteinquelle für lange Gerichte unter der Woche ----
  for (const e of entries) {
    if (e.dayIndex >= 5 || e.verdict === 'lohnt' || e.totalMinutes < 35 || e.recipe.mealType !== 'hauptgericht')
      continue;
    e.alternatives = allRecipes
      .filter(
        (r) =>
          r.mealType === 'hauptgericht' &&
          r.category === e.recipe.category &&
          !planned.has(r.id) &&
          prepKind(r, catalog).full,
      )
      .slice(0, 2);
  }

  // ---- 7. Zeitbedarf je Vorbereitungstag: Handarbeit nacheinander, Garzeiten laufen parallel ----
  for (const s of sessions) {
    if (!s.dishes.length && !s.components.length) continue;
    const handsOn =
      s.dishes.reduce((a, d) => a + d.recipe.prepMinutes + 5 * (d.uses.length - 1), 0) +
      Math.min(
        25,
        s.components.filter((c) => c.kind === 'schneiden').length * 3 +
          s.components.filter((c) => c.kind === 'waschen').length * 3,
      );
    const passive = Math.max(
      0,
      ...s.dishes.map((d) => d.recipe.cookMinutes),
      ...s.components.filter((c) => c.kind === 'kochen').map((c) => COOK_AHEAD[c.ingredientId] ?? 0),
    );
    // plus Abwasch und Portionieren
    s.minutes = Math.round((handsOn + passive + 10) / 5) * 5;
  }

  // Vorabend-Hinweise auch bei Gerichten, die sonst frisch gekocht werden (z. B. TK-Fisch auftauen)
  for (const e of entries) if (e.evening && e.verdict !== 'vorabend') e.reason += ` Am Vorabend: ${e.evening}.`;
  const evenings = entries.filter((e) => e.evening);

  // ---- 8. Bilanz: Entlastung der Werktage entscheidet; Vorbereitung am Wochenende zählt nicht dagegen ----
  const weekday = entries.filter((e) => e.dayIndex < 5);
  const weekdayMinutes = weekday.reduce((a, e) => a + e.totalMinutes, 0);
  const weekdaySaved = weekday.reduce((a, e) => a + e.savedMinutes, 0);
  const sessionMinutes = sessions.reduce((a, s) => a + s.minutes, 0);
  const weekendSessionMinutes = sessions.filter((s) => isWeekendOffset(s.dayOffset)).reduce((a, s) => a + s.minutes, 0);
  const weekdaySessionMinutes = sessionMinutes - weekendSessionMinutes;
  const weekdayRelief = weekdaySaved - weekdaySessionMinutes;
  const rating: PrepPlan['rating'] = !entries.length
    ? 'leer'
    : weekdayRelief < 30
      ? 'kaum'
      : weekdayRelief >= 60
        ? 'lohnt'
        : 'bedingt';

  return {
    entries,
    sessions,
    weekdayMinutes,
    weekdaySaved,
    sessionMinutes,
    weekendSessionMinutes,
    weekdaySessionMinutes,
    weekdayRelief,
    doubles,
    evenings,
    rating,
  };
}
