/** Nährstoffe pro 100 g (Zutat) bzw. absolut (Portion, Tag). */
export const NUTRIENT_KEYS = [
  'kcal',
  'protein',
  'fat',
  'carbs',
  'fiber',
  'sugar',
  'satFat',
  'sodium',
  'potassium',
  'calcium',
  'magnesium',
  'phosphorus',
  'iron',
  'zinc',
  'copper',
  'manganese',
  'selenium',
  'iodine',
  'vitA',
  'vitD',
  'vitE',
  'vitK',
  'vitC',
  'thiamin',
  'riboflavin',
  'niacin',
  'pantothenic',
  'vitB6',
  'folate',
  'vitB12',
  'ala',
  'epaDha',
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Record<NutrientKey, number>;

export type IngredientGroup =
  | 'gefluegel'
  | 'rind'
  | 'lamm'
  | 'schwein'
  | 'fettfisch'
  | 'magerfisch'
  | 'meeresfruechte'
  | 'sojaprotein'
  | 'ei'
  | 'milchprodukt'
  | 'kaese'
  | 'proteinpulver'
  | 'huelsenfrucht'
  | 'getreide'
  | 'kartoffel'
  | 'brot'
  | 'gemuese'
  | 'blattsalat'
  | 'obst'
  | 'nuss-saat'
  | 'oel-fett'
  | 'kraeuter'
  | 'gewuerz'
  | 'wuerzsauce'
  | 'backzutat'
  | 'sonstiges';

export type ShopCategory =
  | 'Obst & Gemüse'
  | 'Brot & Backwaren'
  | 'Kühlregal'
  | 'Fleisch & Fisch'
  | 'Tiefkühl'
  | 'Trockenware'
  | 'Konserven'
  | 'Gewürze, Öle & Saucen';

export const STORES = ['Aldi', 'Lidl', 'Rewe'] as const;
export type Store = (typeof STORES)[number];

export interface Pack {
  store: Store;
  /** Packungsinhalt in g (bzw. ml) */
  amount: number;
  price: number;
}

export interface Ingredient {
  id: string;
  name: string;
  group: IngredientGroup;
  shop: ShopCategory;
  /** Haltbarkeit ab Einkauf in Tagen (steuert Haupt- vs. Frischeinkauf) */
  shelfDays: number;
  /** Grundvorrat (Salz, Gewürze, Öl …): erscheint nur, wenn im Vorrat als leer markiert */
  staple: boolean;
  /** Angebrochene Packung muss im Rezept aufgebraucht werden; ohne Angabe: frisch bzw. Konserve = ja */
  useUp?: boolean;
  nutrients: Nutrients;
  source: string;
  packs: Pack[];
  piece?: { grams: number; label: string };
  /** eigene Zutat (nicht aus den Startdaten) */
  custom?: boolean;
  /** Zutat aus den Startdaten, die vom Nutzer geändert wurde */
  modified?: boolean;
  /** EAN/GTIN der Packung (aus Open Food Facts oder gescannt) */
  barcode?: string;
  /** Nicht alle Nährstoffe bekannt (z. B. Open-Food-Facts-Produkt ohne Vorlage): Analyse unterschätzt evtl. */
  partialNutrients?: boolean;
}

export type MealType = 'fruehstueck' | 'hauptgericht' | 'snack';

/** Alle Rezeptmengen gelten für so viele Portionen; gekocht wird immer das ganze Rezept. */
export const RECIPE_SERVINGS = 2;
export type Slot = 'fruehstueck' | 'mittag' | 'abend' | 'snack';
export const SLOTS: Slot[] = ['fruehstueck', 'mittag', 'abend', 'snack'];

/**
 * Rolle einer Zutat im Rezept: ordnet die Zutatenliste, bestimmt die Proteinquelle
 * und wie ein Austausch die Menge umrechnet.
 */
export type Role = 'protein' | 'carb' | 'veg' | 'fat' | 'extra';

export type ProteinCategory =
  'gefluegel' | 'rind' | 'lamm' | 'schwein' | 'fettfisch' | 'magerfisch' | 'meeresfruechte' | 'vegetarisch';

export interface RecipeIngredient {
  ingredientId: string;
  /** Menge in g für das ganze Rezept (RECIPE_SERVINGS Portionen) */
  amount: number;
  role: Role;
  note?: string;
  /** Muss im Rezept aufgebraucht werden (ganze Packungen); ohne Angabe gilt die Einstellung der Zutat */
  useUp?: boolean;
}

export interface Recipe {
  id: string;
  name: string;
  mealType: MealType;
  category?: ProteinCategory;
  description?: string;
  prepMinutes: number;
  cookMinutes: number;
  difficulty: 1 | 2 | 3;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: string[];
  tips?: string;
  origin: 'basis' | 'eigen';
  /** Basisrezept, das vom Nutzer geändert wurde */
  modified?: boolean;
}

export type Sex = 'm' | 'w';

export interface FixedExtra {
  id: string;
  label: string;
  ingredientId: string;
  amount: number;
}

export interface WeightEntry {
  date: string;
  kg: number;
  waistCm?: number;
}

export interface Person {
  id: string;
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number;
  /** Physical Activity Level (1,2 sitzend … 2,0 sehr aktiv) */
  pal: number;
  /** kcal pro Tag unter dem Gesamtbedarf (negativ = Überschuss) */
  deficitKcal: number;
  /** feste Zielkalorien statt Berechnung */
  kcalOverride?: number;
  /** g Protein je kg fettfreier Masse (oder Körpergewicht ohne Körperfettangabe) */
  proteinPerKg: number;
  proteinOverride?: number;
  fatMinPerKg: number;
  fiberTarget: number;
  /** Nicht mehr verwendet (früher: Gemüsefaktor je Person); bleibt für ältere Sicherungen erhalten */
  vegFactor?: number;
  menstruating: boolean;
  /** Feste tägliche Extras, z. B. Whey nach dem Training, Milch im Kaffee */
  extras: FixedExtra[];
  weightLog: WeightEntry[];
  placeholder?: boolean;
}

export interface IngredientSwap {
  from: string;
  to: string;
}

export interface PlanEntry {
  recipeId: string;
  locked?: boolean;
  swaps?: IngredientSwap[];
  /**
   * Nur für diese Mahlzeit angepasste Mengen (ganzes Rezept, 2 Portionen), z. B. weil die Packung im Laden
   * anders groß ist. Schlüssel ist die Zutat-ID im Rezept (vor einem Austausch).
   */
  amounts?: Record<string, number>;
  cooked?: boolean;
  /** Teller-Anleitung: fertiges Gericht gewogen (g, mit Topf, falls potWeight angegeben) */
  cookedWeight?: number;
  /** Gewicht des leeren Topfs bzw. der Schüssel (g), wird von cookedWeight abgezogen */
  potWeight?: number;
}

export type DayPlan = Partial<Record<Slot, PlanEntry>>;

export interface WeekPlan {
  /** ISO-Datum des Montags */
  weekStart: string;
  days: DayPlan[];
  note?: string;
}

export interface PantryItem {
  ingredientId: string;
  amount: number;
  /** ISO-Datum, optional */
  expires?: string;
}

/** Wann am Einkaufstag eingekauft wird (Frühstück liegt immer davor, der Snack zwischen Mittag- und Abendessen). */
export type TripTime = 'vor-mittag' | 'vor-abend' | 'nach-abend';

export interface ShoppingSettings {
  store: Store | 'günstigster';
  /** Tag des Haupteinkaufs relativ zum Montag: -2 = Samstag der Vorwoche, 0 = Montag … (sonntags ist zu) */
  mainTripDay: number;
  /** Uhrzeit des Haupteinkaufs; ohne Angabe vor dem Mittagessen */
  mainTripTime?: TripTime;
  /** Wochentag des Frischeinkaufs (0 = Montag) */
  freshTripDay: number;
  /** Uhrzeit des Frischeinkaufs; ohne Angabe vor dem Mittagessen */
  freshTripTime?: TripTime;
  freshTripEnabled: boolean;
  /** Meal Prep: Gerichte für Donnerstag/Freitag schon am Wochenende vorkochen (einfrieren, wo nötig) */
  prepLateWeekEarly?: boolean;
}
