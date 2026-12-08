/**
 * Open Food Facts (https://world.openfoodfacts.org): freie Lebensmitteldatenbank, Daten unter ODbL.
 * Produkte werden gesucht oder per Barcode geholt und als eigene Zutat übernommen. Es werden keine
 * persönlichen Daten gesendet, nur der Suchbegriff bzw. der Barcode.
 */
import { NUTRIENT_KEYS, type Ingredient, type IngredientGroup, type NutrientKey, type ShopCategory } from '../types';
import { zeroNutrients } from './nutrition';

export const OFF_ATTRIBUTION = 'Daten von Open Food Facts (openfoodfacts.org), Lizenz ODbL';

export interface OffProduct {
  code: string;
  product_name?: string;
  product_name_de?: string;
  /** Produkt-API: Text mit Kommas; Such-API: Liste (teils mit Präfix „xx:“) */
  brands?: string | string[];
  quantity?: string;
  product_quantity?: number | string;
  product_quantity_unit?: string;
  /** Alle Werte je 100 g in der Grundeinheit Gramm (auch Natrium und Vitamine) */
  nutriments?: Record<string, number | string | undefined>;
  categories_tags?: string[];
  /** Such-API: Kategorien als Tags */
  categories?: string[];
  image_front_small_url?: string;
}

const FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'nutriments',
  'categories_tags',
  'categories',
  'image_front_small_url',
].join(',');

export type OffErrorKind = 'offline' | 'network' | 'http';

export class OffError extends Error {
  readonly kind: OffErrorKind;
  constructor(message: string, kind: OffErrorKind) {
    super(message);
    this.kind = kind;
  }
}

async function offGet(url: string, signal?: AbortSignal): Promise<Response | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new OffError('Keine Internetverbindung – Open Food Facts ist nur online erreichbar.', 'offline');
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new OffError('Open Food Facts ist gerade nicht erreichbar. Bitte später erneut versuchen.', 'network');
  }
  if (res.status === 404) return null;
  if (res.status === 429)
    throw new OffError('Zu viele Anfragen an Open Food Facts – bitte eine Minute warten.', 'http');
  if (!res.ok) throw new OffError(`Open Food Facts antwortet mit Fehler ${res.status}.`, 'http');
  return res;
}

/** Ein Produkt per Barcode; null, wenn Open Food Facts es nicht kennt. */
export async function fetchProduct(code: string, signal?: AbortSignal): Promise<OffProduct | null> {
  const clean = code.replace(/\D/g, '');
  if (!clean) return null;
  const res = await offGet(`https://world.openfoodfacts.org/api/v2/product/${clean}?fields=${FIELDS}`, signal);
  if (!res) return null;
  const data = (await res.json()) as { status?: number; product?: OffProduct };
  if (data.status !== 1 || !data.product) return null;
  return { ...data.product, code: data.product.code || clean };
}

/** Produktsuche (deutsche Namen bevorzugt); nur Treffer mit Nährwertangaben. */
export async function searchProducts(query: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const q = query.trim();
  if (!q) return [];
  const params = new URLSearchParams({ q, langs: 'de', page_size: '30', fields: FIELDS });
  const res = await offGet(`https://search.openfoodfacts.org/search?${params}`, signal);
  if (!res) return [];
  const data = (await res.json()) as { hits?: OffProduct[] };
  return (data.hits ?? []).filter((p) => p.code && offKcal(p) !== undefined);
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** OFF-Feld (je 100 g, in g) → Nährstoff der App mit Umrechnungsfaktor in deren Einheit */
const NUTRIENT_FIELDS: [NutrientKey, string[], number][] = [
  ['protein', ['proteins'], 1],
  ['fat', ['fat'], 1],
  ['carbs', ['carbohydrates'], 1],
  ['fiber', ['fiber'], 1],
  ['sugar', ['sugars'], 1],
  ['satFat', ['saturated-fat'], 1],
  ['sodium', ['sodium'], 1000],
  ['potassium', ['potassium'], 1000],
  ['calcium', ['calcium'], 1000],
  ['magnesium', ['magnesium'], 1000],
  ['phosphorus', ['phosphorus'], 1000],
  ['iron', ['iron'], 1000],
  ['zinc', ['zinc'], 1000],
  ['copper', ['copper'], 1000],
  ['manganese', ['manganese'], 1000],
  ['selenium', ['selenium'], 1e6],
  ['iodine', ['iodine'], 1e6],
  ['vitA', ['vitamin-a'], 1e6],
  ['vitD', ['vitamin-d'], 1e6],
  ['vitE', ['vitamin-e'], 1000],
  ['vitK', ['vitamin-k', 'phylloquinone'], 1e6],
  ['vitC', ['vitamin-c'], 1000],
  ['thiamin', ['vitamin-b1'], 1000],
  ['riboflavin', ['vitamin-b2'], 1000],
  ['niacin', ['vitamin-pp'], 1000],
  ['pantothenic', ['pantothenic-acid'], 1000],
  ['vitB6', ['vitamin-b6'], 1000],
  ['folate', ['vitamin-b9', 'folates'], 1e6],
  ['vitB12', ['vitamin-b12'], 1e6],
  ['ala', ['alpha-linolenic-acid'], 1],
];

function field(p: OffProduct, name: string): number | undefined {
  return num(p.nutriments?.[`${name}_100g`]);
}

/** Energie je 100 g in kcal (notfalls aus kJ umgerechnet). */
export function offKcal(p: OffProduct): number | undefined {
  const kcal = field(p, 'energy-kcal');
  if (kcal !== undefined) return kcal;
  const kj = field(p, 'energy-kj') ?? field(p, 'energy');
  return kj !== undefined ? Math.round((kj / 4.184) * 10) / 10 : undefined;
}

/** Nährwerte, die Open Food Facts für das Produkt angibt (in den Einheiten der App). */
export function offNutrients(p: OffProduct): Partial<Record<NutrientKey, number>> {
  const out: Partial<Record<NutrientKey, number>> = {};
  const kcal = offKcal(p);
  if (kcal !== undefined) out.kcal = kcal;
  for (const [key, names, factor] of NUTRIENT_FIELDS) {
    for (const name of names) {
      const v = field(p, name);
      if (v !== undefined) {
        out[key] = round(v * factor);
        break;
      }
    }
  }
  // Viele Packungen nennen nur Salz: Natrium = Salz / 2,5
  if (out.sodium === undefined) {
    const salt = field(p, 'salt');
    if (salt !== undefined) out.sodium = round((salt / 2.5) * 1000);
  }
  const epa = field(p, 'eicosapentaenoic-acid');
  const dha = field(p, 'docosahexaenoic-acid');
  if (epa !== undefined || dha !== undefined) out.epaDha = round(((epa ?? 0) + (dha ?? 0)) * 1000);
  return out;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export function offName(p: OffProduct): string {
  return (p.product_name_de || p.product_name || '').trim() || `Produkt ${p.code}`;
}

export function offBrand(p: OffProduct): string | undefined {
  const list = Array.isArray(p.brands) ? p.brands : (p.brands ?? '').split(',');
  const first = list.map((b) => b.replace(/^[a-z]{2}:/, '').trim()).find(Boolean);
  return first || undefined;
}

/** Packungsinhalt in g bzw. ml, wenn bekannt */
export function offPackGrams(p: OffProduct): number | undefined {
  const q = num(p.product_quantity);
  if (!q) return undefined;
  const unit = (p.product_quantity_unit ?? 'g').toLowerCase();
  if (unit === 'kg' || unit === 'l') return q * 1000;
  if (unit === 'g' || unit === 'ml') return q;
  return undefined;
}

export function offCategories(p: OffProduct): string[] {
  return p.categories_tags ?? p.categories ?? [];
}

interface Placement {
  group: IngredientGroup;
  shop: ShopCategory;
  shelfDays: number;
}

/** Zuordnung über Kategorien; die erste passende Regel gilt (spezielle vor allgemeinen). */
const CATEGORY_RULES: [string[], Placement][] = [
  [['en:cheeses'], { group: 'kaese', shop: 'Kühlregal', shelfDays: 21 }],
  [['en:eggs', 'en:chicken-eggs'], { group: 'ei', shop: 'Kühlregal', shelfDays: 21 }],
  [
    ['en:yogurts', 'en:quarks', 'en:skyrs', 'en:milks', 'en:creams', 'en:fermented-milk-products', 'en:dairies'],
    { group: 'milchprodukt', shop: 'Kühlregal', shelfDays: 10 },
  ],
  [['en:tofu', 'en:tempeh', 'en:meat-analogues'], { group: 'sojaprotein', shop: 'Kühlregal', shelfDays: 14 }],
  [
    ['en:salmons', 'en:mackerels', 'en:herrings', 'en:sardines', 'en:trouts'],
    { group: 'fettfisch', shop: 'Fleisch & Fisch', shelfDays: 2 },
  ],
  [['en:shrimps', 'en:prawns', 'en:seafood'], { group: 'meeresfruechte', shop: 'Fleisch & Fisch', shelfDays: 2 }],
  [['en:fishes', 'en:fish-and-seafood'], { group: 'magerfisch', shop: 'Fleisch & Fisch', shelfDays: 2 }],
  [['en:poultries', 'en:chickens', 'en:turkeys'], { group: 'gefluegel', shop: 'Fleisch & Fisch', shelfDays: 2 }],
  [['en:beef', 'en:ground-beef'], { group: 'rind', shop: 'Fleisch & Fisch', shelfDays: 2 }],
  [['en:pork', 'en:hams'], { group: 'schwein', shop: 'Fleisch & Fisch', shelfDays: 3 }],
  [['en:lamb'], { group: 'lamm', shop: 'Fleisch & Fisch', shelfDays: 2 }],
  [['en:protein-powders', 'en:whey-proteins'], { group: 'proteinpulver', shop: 'Trockenware', shelfDays: 365 }],
  [
    ['en:legumes', 'en:pulses', 'en:beans', 'en:lentils', 'en:chickpeas'],
    { group: 'huelsenfrucht', shop: 'Trockenware', shelfDays: 365 },
  ],
  [['en:breads'], { group: 'brot', shop: 'Brot & Backwaren', shelfDays: 5 }],
  [
    ['en:pastas', 'en:rices', 'en:cereal-grains', 'en:breakfast-cereals', 'en:cereals-and-their-products'],
    { group: 'getreide', shop: 'Trockenware', shelfDays: 365 },
  ],
  [['en:potatoes'], { group: 'kartoffel', shop: 'Obst & Gemüse', shelfDays: 21 }],
  [['en:nut-butters', 'en:nuts', 'en:seeds'], { group: 'nuss-saat', shop: 'Trockenware', shelfDays: 180 }],
  [
    ['en:vegetable-oils', 'en:olive-oils', 'en:oils'],
    { group: 'oel-fett', shop: 'Gewürze, Öle & Saucen', shelfDays: 365 },
  ],
  [['en:butters', 'en:margarines', 'en:fats'], { group: 'oel-fett', shop: 'Kühlregal', shelfDays: 60 }],
  [['en:lettuces', 'en:salads'], { group: 'blattsalat', shop: 'Obst & Gemüse', shelfDays: 4 }],
  [
    ['en:fresh-fruits', 'en:fruits', 'en:berries', 'en:dried-fruits'],
    { group: 'obst', shop: 'Obst & Gemüse', shelfDays: 7 },
  ],
  [['en:fresh-vegetables', 'en:vegetables'], { group: 'gemuese', shop: 'Obst & Gemüse', shelfDays: 7 }],
  [['en:herbs'], { group: 'kraeuter', shop: 'Obst & Gemüse', shelfDays: 5 }],
  [['en:spices', 'en:salts'], { group: 'gewuerz', shop: 'Gewürze, Öle & Saucen', shelfDays: 730 }],
  [
    ['en:sauces', 'en:condiments', 'en:vinegars'],
    { group: 'wuerzsauce', shop: 'Gewürze, Öle & Saucen', shelfDays: 180 },
  ],
  [['en:flours', 'en:sugars', 'en:baking-decorations'], { group: 'backzutat', shop: 'Trockenware', shelfDays: 365 }],
];

const DEFAULT_PLACEMENT: Placement = { group: 'sonstiges', shop: 'Trockenware', shelfDays: 180 };

/** Gruppe, Abteilung und Haltbarkeit aus den Kategorien (ohne Treffer: null). */
export function placementFromCategories(tags: string[]): Placement | null {
  const set = new Set(tags);
  const rule = CATEGORY_RULES.find(([keys]) => keys.some((k) => set.has(k)));
  if (!rule) return null;
  const placement = { ...rule[1] };
  // Tiefkühl- und Dosenware liegt woanders und hält länger
  if (set.has('en:frozen-foods')) Object.assign(placement, { shop: 'Tiefkühl', shelfDays: 180 });
  else if (set.has('en:canned-foods')) Object.assign(placement, { shop: 'Konserven', shelfDays: 730 });
  return placement;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .split(/[^a-zäöüß]+/)
    .filter((w) => w.length >= 4);

/**
 * Zutaten aus den Startdaten, die dem Produkt am ähnlichsten sind (Name und Gruppe). Sie dienen als Vorlage für
 * Nährstoffe, die auf der Packung fehlen (meist alle Vitamine und Mineralstoffe), und für Gruppe und Haltbarkeit.
 */
export function suggestTemplates(p: OffProduct, ingredients: Ingredient[], max = 6): Ingredient[] {
  const name = offName(p).toLowerCase();
  const productWords = words(name);
  const group = placementFromCategories(offCategories(p))?.group;
  const scored = ingredients
    .filter((i) => !i.custom && !i.partialNutrients)
    .map((i) => {
      let score = 0;
      for (const w of words(i.name)) {
        if (name.includes(w)) score += 3;
        else if (productWords.some((pw) => pw.includes(w) || w.includes(pw))) score += 2;
      }
      if (score && group && i.group === group) score += 2;
      return { i, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i.name.localeCompare(b.i.name, 'de'));
  return scored.slice(0, max).map((x) => x.i);
}

export interface OffImport {
  /** Entwurf ohne ID – wird im Zutaten-Dialog geprüft und gespeichert */
  ingredient: Ingredient;
  /** Nährstoffe, die weder Open Food Facts noch die Vorlage kennen (stehen auf 0) */
  missing: NutrientKey[];
  packGrams?: number;
}

/**
 * Macht aus einem Produkt eine eigene Zutat. Werte von der Packung haben Vorrang; was fehlt, kommt von der
 * Vorlage (ähnliche Zutat aus USDA-Daten), ebenso Gruppe, Abteilung und Haltbarkeit. Ohne Vorlage bleiben
 * fehlende Werte 0, die Zutat ist als unvollständig markiert und wird über die Kategorien eingeordnet.
 */
export function offToIngredient(p: OffProduct, template?: Ingredient): OffImport {
  const fromOff = offNutrients(p);
  const nutrients = zeroNutrients();
  const missing: NutrientKey[] = [];
  for (const k of NUTRIENT_KEYS) {
    const v = fromOff[k] ?? template?.nutrients[k];
    if (v === undefined) missing.push(k);
    else nutrients[k] = v;
  }
  // Die gewählte Vorlage weiß am besten, wohin die Zutat gehört; sonst entscheiden die Kategorien
  const placement: Placement = template
    ? { group: template.group, shop: template.shop, shelfDays: template.shelfDays }
    : (placementFromCategories(offCategories(p)) ?? DEFAULT_PLACEMENT);
  const brand = offBrand(p);
  const baseName = offName(p);
  const name = brand && !baseName.toLowerCase().includes(brand.toLowerCase()) ? `${baseName} (${brand})` : baseName;
  const ingredient: Ingredient = {
    id: '',
    name,
    ...placement,
    staple: false,
    nutrients,
    source: `Open Food Facts ${p.code} (ODbL)${
      template ? `; fehlende Werte wie ${template.name}` : missing.length ? '; Mikronährstoffe unvollständig' : ''
    }`,
    packs: [],
    custom: true,
    barcode: p.code,
    ...(template?.piece ? { piece: template.piece } : {}),
    ...(missing.length ? { partialNutrients: true } : {}),
  };
  return { ingredient, missing, packGrams: offPackGrams(p) };
}

/** Hinweis für den Zutaten-Dialog nach dem Import */
export function importNote(result: OffImport): string {
  return `Aus Open Food Facts übernommen. Bitte Gruppe, Abteilung und Haltbarkeit prüfen.${
    result.packGrams
      ? ` Packung laut Hersteller: ${result.packGrams} g – für die Einkaufsliste Inhalt und Preis bei deinem Markt eintragen.`
      : ''
  }`;
}
