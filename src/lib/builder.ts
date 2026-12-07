import type { Ingredient, IngredientGroup, MealType, ProteinCategory, Recipe, RecipeIngredient } from '../types';
import { RECIPE_SERVINGS } from '../types';
import type { Catalog } from './catalog';

/** Referenzmengen aus dem Portionsbaukasten (Rohgewicht, Person 1). */
export const KIT_AMOUNTS: Partial<Record<IngredientGroup, number>> = {
  gefluegel: 200,
  rind: 200,
  schwein: 200,
  lamm: 170,
  fettfisch: 170,
  magerfisch: 250,
  meeresfruechte: 250,
  sojaprotein: 250,
  ei: 180,
  milchprodukt: 250,
  proteinpulver: 30,
  huelsenfrucht: 250,
  getreide: 50,
  kartoffel: 220,
  brot: 100,
  gemuese: 150,
  blattsalat: 60,
  obst: 150,
  'nuss-saat': 10,
  'oel-fett': 8,
  kaese: 30,
};

const SPECIFIC_AMOUNTS: Record<string, number> = {
  tempeh: 200,
  linsenrot: 90,
  belugalinsen: 90,
  berglinsen: 90,
  edamame: 200,
  tortilla: 80,
  naan: 90,
  vkbroetchen: 70,
  haferflocken: 40,
  granola: 40,
  avocado: 50,
  kokosmilch: 80,
  eiklar: 100,
  whey: 30,
};

export function kitAmount(ing: Ingredient): number {
  return SPECIFIC_AMOUNTS[ing.id] ?? KIT_AMOUNTS[ing.group] ?? 50;
}

export const PROTEIN_GROUPS: IngredientGroup[] = [
  'gefluegel',
  'rind',
  'lamm',
  'schwein',
  'fettfisch',
  'magerfisch',
  'meeresfruechte',
  'sojaprotein',
  'ei',
  'huelsenfrucht',
  'milchprodukt',
  'proteinpulver',
];
export const CARB_GROUPS: IngredientGroup[] = ['getreide', 'kartoffel', 'brot', 'huelsenfrucht'];
export const VEG_GROUPS: IngredientGroup[] = ['gemuese', 'blattsalat', 'obst'];
export const FAT_GROUPS: IngredientGroup[] = ['oel-fett', 'nuss-saat', 'kaese'];

export function categoryFor(ing: Ingredient): ProteinCategory {
  const map: Partial<Record<IngredientGroup, ProteinCategory>> = {
    gefluegel: 'gefluegel',
    rind: 'rind',
    lamm: 'lamm',
    schwein: 'schwein',
    fettfisch: 'fettfisch',
    magerfisch: 'magerfisch',
    meeresfruechte: 'meeresfruechte',
  };
  return map[ing.group] ?? 'vegetarisch';
}

export interface FlavorProfile {
  id: string;
  label: string;
  ingredients: [string, number][];
  herb?: string;
  finish: string;
}

export const FLAVORS: FlavorProfile[] = [
  {
    id: 'mediterran',
    label: 'Mediterran',
    ingredients: [
      ['knoblauch', 4],
      ['oregano', 0.5],
      ['zitrone', 10],
      ['jodsalz', 0.9],
      ['pfeffer', 0.2],
    ],
    herb: 'basilikum',
    finish: 'Mit Zitronensaft und frischem Basilikum abschmecken.',
  },
  {
    id: 'asiatisch',
    label: 'Asiatisch',
    ingredients: [
      ['sojasauce', 12],
      ['ingwer', 5],
      ['knoblauch', 4],
      ['limette', 5],
      ['sesam', 3],
      ['chiliflocken', 0.2],
    ],
    herb: 'koriander',
    finish: 'Mit Limettensaft, geröstetem Sesam und Koriander abschließen.',
  },
  {
    id: 'mexikanisch',
    label: 'Mexikanisch',
    ingredients: [
      ['kreuzkuemmel', 1.5],
      ['paprikapulver', 2],
      ['knoblauch', 3],
      ['limette', 10],
      ['chiliflocken', 0.3],
      ['jodsalz', 0.9],
    ],
    herb: 'koriander',
    finish: 'Mit Limettensaft und Koriander servieren, nach Belieben einen Klecks Joghurt dazu.',
  },
  {
    id: 'indisch',
    label: 'Indisch',
    ingredients: [
      ['garammasala', 3],
      ['kurkuma', 1],
      ['ingwer', 6],
      ['knoblauch', 4],
      ['griechjoghurt', 50],
      ['jodsalz', 0.9],
    ],
    herb: 'koriander',
    finish: 'Mit einem Klecks Joghurt und Koriander servieren.',
  },
  {
    id: 'orientalisch',
    label: 'Orientalisch',
    ingredients: [
      ['kreuzkuemmel', 1],
      ['paprikapulver', 1.5],
      ['zimt', 0.3],
      ['zitrone', 10],
      ['griechjoghurt', 60],
      ['jodsalz', 0.9],
    ],
    herb: 'minze',
    finish: 'Joghurt mit gehackter Minze verrühren und dazu reichen.',
  },
  {
    id: 'klassisch',
    label: 'Klassisch deutsch',
    ingredients: [
      ['zwiebel', 40],
      ['senf', 5],
      ['jodsalz', 0.9],
      ['pfeffer', 0.3],
    ],
    herb: 'petersilie',
    finish: 'Mit frischer Petersilie bestreuen.',
  },
];

export type Method = 'pfanne' | 'ofen' | 'topf' | 'bowl' | 'salat';
export const METHODS: { id: Method; label: string }[] = [
  { id: 'pfanne', label: 'Pfanne / Wok' },
  { id: 'ofen', label: 'Ofen / Blech' },
  { id: 'topf', label: 'Eintopf / Curry' },
  { id: 'bowl', label: 'Bowl' },
  { id: 'salat', label: 'Salat' },
];

/** Garzeiten und -hinweise je Zutat (Minuten). */
const CARB_COOKING: Record<string, string> = {
  vollkornreis: 'Vollkornreis mit der doppelten Menge Wasser und einer Prise Salz zugedeckt 25–30 Minuten garen.',
  basmati: 'Basmatireis waschen, mit der 1,5-fachen Menge Wasser aufkochen und zugedeckt 12 Minuten garen.',
  jasminreis: 'Jasminreis waschen, mit der 1,5-fachen Menge Wasser aufkochen und zugedeckt 12 Minuten garen.',
  paellareis: 'Reis in der Pfanne kurz anrösten und mit der dreifachen Menge Brühe 18 Minuten köcheln.',
  quinoa: 'Quinoa heiß abspülen und mit der doppelten Menge Wasser 15 Minuten köcheln, 5 Minuten nachquellen lassen.',
  couscous: 'Couscous mit der gleichen Menge kochendem Salzwasser übergießen und 5 Minuten quellen lassen.',
  hirse: 'Hirse heiß abspülen, mit der doppelten Menge Wasser 10 Minuten köcheln und 10 Minuten nachquellen lassen.',
  graupen: 'Graupen abspülen und in der dreifachen Menge Wasser 30 Minuten weich köcheln.',
  vknudeln: 'Vollkornnudeln in reichlich Salzwasser nach Packungsangabe bissfest kochen (ca. 10 Minuten).',
  spaetzle: 'Spätzle nach Packungsangabe in Salzwasser garen.',
  soba: 'Soba-Nudeln 4–5 Minuten kochen und kalt abspülen.',
  reisnudeln: 'Reisnudeln nach Packungsangabe in heißem Wasser einweichen.',
  kartoffeln:
    'Kartoffeln waschen und in der Schale 20 Minuten kochen – oder geviertelt mit etwas Öl 30 Minuten bei 200 °C rösten.',
  suesskartoffel: 'Süßkartoffel in Spalten schneiden und mit etwas Öl 25 Minuten bei 200 °C rösten.',
};

const PROTEIN_COOKING: Partial<Record<IngredientGroup, Record<Method, string>>> = {
  gefluegel: {
    pfanne: 'in Streifen schneiden und in heißem Öl 5–6 Minuten rundum goldbraun braten',
    ofen: 'würzen und bei 200 °C 18–20 Minuten im Ofen garen (Kerntemperatur 72 °C)',
    topf: 'in Würfeln anbraten und in der Sauce 10 Minuten gar ziehen lassen',
    bowl: 'pro Seite 5 Minuten braten, kurz ruhen lassen und in Scheiben schneiden',
    salat: 'pro Seite 5 Minuten braten, kurz ruhen lassen und in Streifen schneiden',
  },
  rind: {
    pfanne: 'in dünne Streifen schneiden und portionsweise 1–2 Minuten scharf anbraten',
    ofen: 'scharf anbraten und bei 160 °C bis 56 °C Kerntemperatur im Ofen garen',
    topf: 'in Würfeln kräftig anbraten und 75–90 Minuten schmoren',
    bowl: 'pro Seite 2–3 Minuten braten, 5 Minuten ruhen lassen und aufschneiden',
    salat: 'pro Seite 2–3 Minuten braten, 5 Minuten ruhen lassen und in dünne Scheiben schneiden',
  },
  schwein: {
    pfanne: 'in Medaillons schneiden und pro Seite 3 Minuten braten',
    ofen: 'rundum anbraten und bei 160 °C 12–15 Minuten bis 62 °C Kerntemperatur garen',
    topf: 'in Würfeln anbraten und 10 Minuten in der Sauce ziehen lassen',
    bowl: 'in Würfeln 6–8 Minuten braten',
    salat: 'in Würfeln 6–8 Minuten braten',
  },
  fettfisch: {
    pfanne: 'auf der Hautseite 4–5 Minuten braten, wenden und 1–2 Minuten fertig garen',
    ofen: 'salzen und 12–14 Minuten bei 200 °C garen, bis er innen gerade glasig ist',
    topf: 'in Stücken in die heiße Sauce legen und 6 Minuten gar ziehen lassen',
    bowl: 'in Würfeln kurz anbraten oder in Sushi-Qualität roh verwenden',
    salat: 'im Ofen 12 Minuten garen und in Stücke zupfen',
  },
  magerfisch: {
    pfanne: 'pro Seite 3 Minuten in wenig Öl braten',
    ofen: 'mit Zitrone beträufeln und 12–15 Minuten bei 200 °C garen',
    topf: 'in die Sauce legen und zugedeckt 8–10 Minuten gar ziehen lassen',
    bowl: 'pro Seite 3 Minuten braten und zerpflücken',
    salat: 'pro Seite 3 Minuten braten und zerpflücken',
  },
  meeresfruechte: {
    pfanne: '2–3 Minuten braten, bis sie rosa sind',
    ofen: '6–8 Minuten bei 200 °C garen',
    topf: 'die letzten 3 Minuten in der Sauce gar ziehen lassen',
    bowl: '2–3 Minuten braten, bis sie rosa sind',
    salat: '2–3 Minuten braten und abkühlen lassen',
  },
  sojaprotein: {
    pfanne: 'trocken tupfen, würfeln und 8 Minuten rundum knusprig braten',
    ofen: 'würfeln, mit etwas Öl und Stärke mischen und 25 Minuten bei 200 °C backen',
    topf: 'würfeln, anbraten und zum Schluss in die Sauce geben',
    bowl: 'in Scheiben 3 Minuten pro Seite braten',
    salat: 'würfeln und knusprig braten',
  },
  ei: {
    pfanne: 'verquirlen und bei mittlerer Hitze stocken lassen',
    ofen: 'verquirlen und 20 Minuten bei 180 °C als Frittata backen',
    topf: '9 Minuten hart kochen und halbiert dazugeben',
    bowl: '7 Minuten wachsweich kochen',
    salat: '9 Minuten hart kochen und vierteln',
  },
  huelsenfrucht: {
    pfanne: 'abspülen und mit den Gewürzen 3 Minuten mitbraten',
    ofen: 'abspülen, trocken tupfen und 20 Minuten mitrösten',
    topf: 'abspülen und 10 Minuten mitköcheln',
    bowl: 'abspülen und kurz erwärmen',
    salat: 'abspülen und gut abtropfen lassen',
  },
};

export interface KitSelection {
  name?: string;
  mealType: MealType;
  method: Method;
  flavor: string;
  protein: string[];
  carb: string[];
  veg: string[];
  fat: string[];
}

function amountFor(ing: Ingredient, count: number): number {
  const base = kitAmount(ing);
  if (VEG_GROUPS.includes(ing.group)) return Math.round(300 / Math.max(1, count) / 10) * 10;
  return Math.round(base / Math.max(1, count));
}

export function buildRecipeFromKit(sel: KitSelection, catalog: Catalog): Recipe {
  const get = (id: string) => catalog.ingredients.get(id);
  const ings: RecipeIngredient[] = [];
  const push = (id: string, amount: number, role: RecipeIngredient['role']) => {
    const existing = ings.find((i) => i.ingredientId === id);
    if (existing) existing.amount += amount;
    else ings.push({ ingredientId: id, amount, role });
  };

  const proteins = sel.protein.map(get).filter((x): x is Ingredient => !!x);
  const carbs = sel.carb.map(get).filter((x): x is Ingredient => !!x);
  const vegs = sel.veg.map(get).filter((x): x is Ingredient => !!x);
  const fats = sel.fat.map(get).filter((x): x is Ingredient => !!x);

  proteins.forEach((i) => push(i.id, amountFor(i, proteins.length), 'protein'));
  carbs.forEach((i) => push(i.id, amountFor(i, carbs.length), 'carb'));
  vegs.forEach((i) => push(i.id, amountFor(i, vegs.length), 'veg'));
  const fatAmount = proteins.some((p) => p.group === 'fettfisch') ? 0.4 : 1;
  fats.forEach((i) => push(i.id, Math.max(3, Math.round(amountFor(i, 1) * fatAmount)), 'fat'));

  const flavor = FLAVORS.find((f) => f.id === sel.flavor) ?? FLAVORS[0];
  if (sel.mealType === 'hauptgericht') {
    for (const [id, amount] of flavor.ingredients) if (get(id)) push(id, amount, id === 'zwiebel' ? 'veg' : 'extra');
    if (flavor.herb) push(flavor.herb, 4, 'extra');
  }

  const name =
    sel.name?.trim() ||
    [
      proteins[0]?.name.split(' (')[0],
      vegs.length ? `mit ${vegs.map((v) => v.name.split(' (')[0]).join(', ')}` : '',
      carbs.length ? `und ${carbs[0].name.split(' (')[0]}` : '',
    ]
      .filter(Boolean)
      .join(' ');

  const steps =
    sel.mealType === 'hauptgericht'
      ? mainSteps(sel.method, proteins, carbs, vegs, fats, flavor)
      : breakfastSteps(proteins, carbs, vegs, fats);
  const cook =
    sel.mealType === 'hauptgericht' ? (sel.method === 'topf' && proteins.some((p) => p.group === 'rind') ? 90 : 25) : 5;

  return {
    id: `eigen-${Date.now().toString(36)}`,
    name: name || 'Neues Baukasten-Rezept',
    mealType: sel.mealType,
    category: sel.mealType === 'hauptgericht' && proteins[0] ? categoryFor(proteins[0]) : undefined,
    prepMinutes: 15,
    cookMinutes: cook,
    difficulty: 1,
    tags: [
      'baukasten',
      sel.method,
      ...(proteins.some((p) =>
        ['gefluegel', 'rind', 'lamm', 'schwein', 'fettfisch', 'magerfisch', 'meeresfruechte'].includes(p.group),
      )
        ? []
        : ['vegetarisch']),
    ],
    // Baukastenmengen sind je Portion gedacht, Rezepte gelten für RECIPE_SERVINGS Portionen
    ingredients: ings.map((i) => ({ ...i, amount: i.amount * RECIPE_SERVINGS })),
    steps,
    origin: 'eigen',
  };
}

function names(list: Ingredient[]): string {
  const n = list.map((i) => i.name.split(' (')[0]);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}` : (n[0] ?? '');
}

function mainSteps(
  method: Method,
  proteins: Ingredient[],
  carbs: Ingredient[],
  vegs: Ingredient[],
  fats: Ingredient[],
  flavor: FlavorProfile,
): string[] {
  const steps: string[] = [];
  const oil = fats.find((f) => f.group === 'oel-fett')?.name ?? 'Öl';
  for (const c of carbs) steps.push(CARB_COOKING[c.id] ?? `${c.name} nach Packungsangabe zubereiten.`);
  if (vegs.length)
    steps.push(`${names(vegs)} waschen und mundgerecht schneiden. Knoblauch, Ingwer und Kräuter vorbereiten.`);
  const protein = proteins[0];
  const how = protein && PROTEIN_COOKING[protein.group]?.[method];
  switch (method) {
    case 'pfanne':
      if (protein) steps.push(`${protein.name.split(' (')[0]} würzen, ${how ?? 'anbraten'} und beiseitestellen.`);
      steps.push(
        `Etwas ${oil} in der Pfanne erhitzen und ${names(vegs)} 4–6 Minuten bissfest braten. Gewürze kurz mitrösten.`,
      );
      if (protein) steps.push(`${protein.name.split(' (')[0]} zurück in die Pfanne geben und alles durchschwenken.`);
      break;
    case 'ofen':
      steps.push(
        `Backofen auf 200 °C Umluft vorheizen. ${names(vegs)} mit ${oil}, Salz und Gewürzen auf einem Blech mischen und 20–25 Minuten rösten.`,
      );
      if (protein)
        steps.push(
          `${protein.name.split(' (')[0]} ${how ?? 'mitgaren'} – zeitlich so zugeben, dass alles gleichzeitig fertig ist.`,
        );
      break;
    case 'topf':
      steps.push(`Zwiebel und Knoblauch in ${oil} glasig dünsten, Gewürze 1 Minute mitrösten.`);
      if (protein) steps.push(`${protein.name.split(' (')[0]} ${how ?? 'mitgaren'}.`);
      steps.push(`${names(vegs)} zugeben, mit etwas Wasser oder Tomaten auffüllen und 10–15 Minuten köcheln lassen.`);
      break;
    case 'bowl':
      if (protein) steps.push(`${protein.name.split(' (')[0]} ${how ?? 'zubereiten'}.`);
      steps.push(
        `Dressing aus ${oil}, Säure (Zitrone, Limette oder Essig) und den Gewürzen anrühren. ${names(vegs)} roh oder kurz gegart vorbereiten.`,
      );
      steps.push('Beilage in Schalen verteilen, Gemüse und Protein darauf anrichten und mit Dressing beträufeln.');
      break;
    case 'salat':
      if (protein) steps.push(`${protein.name.split(' (')[0]} ${how ?? 'zubereiten'}.`);
      steps.push(
        `${names(vegs)} in einer großen Schüssel mit einem Dressing aus ${oil}, Zitrone oder Essig, Salz und Pfeffer mischen.`,
      );
      steps.push('Beilage und Protein unterheben oder darauf anrichten.');
      break;
  }
  const nuts = fats.filter((f) => f.group === 'nuss-saat' || f.group === 'kaese');
  if (nuts.length) steps.push(`${names(nuts)} zum Schluss darüberstreuen.`);
  steps.push(flavor.finish);
  return steps;
}

function breakfastSteps(proteins: Ingredient[], carbs: Ingredient[], vegs: Ingredient[], fats: Ingredient[]): string[] {
  const p = proteins[0];
  if (p?.group === 'ei') {
    return [
      `${names(vegs)} klein schneiden und in einer beschichteten Pfanne 3 Minuten anbraten.`,
      'Eier verquirlen, salzen und pfeffern, in die Pfanne geben und bei mittlerer Hitze stocken lassen.',
      carbs.length ? `Mit ${names(carbs)} servieren.` : 'Sofort servieren.',
    ];
  }
  if (carbs.some((c) => c.id === 'haferflocken') && proteins.some((x) => x.id === 'whey')) {
    return [
      'Haferflocken mit Milch oder Wasser aufkochen und 4 Minuten unter Rühren köcheln.',
      'Vom Herd nehmen, kurz abkühlen lassen und das Proteinpulver einrühren.',
      `Mit ${names([...vegs, ...fats])} servieren.`,
    ];
  }
  return [
    `${names(proteins)} cremig rühren und in eine Schale geben.`,
    carbs.length ? `${names(carbs)} unterheben oder darüberstreuen.` : 'Nach Belieben Haferflocken ergänzen.',
    `${names(vegs)} vorbereiten (TK-Obst auftauen) und darauf verteilen, mit ${names(fats) || 'Nüssen'} toppen.`,
  ];
}
