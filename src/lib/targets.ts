import type { NutrientKey, Person } from '../types';
import { ageAt } from './dates';
import { formatNumber } from './nutrition';

export interface NutrientTarget {
  /** Mindestens anzustreben (Empfehlung/Schätzwert) */
  min?: number;
  /** Nicht dauerhaft überschreiten */
  max?: number;
  /** Quelle bzw. Art des Werts */
  basis: string;
}

export type MacroKey = 'protein' | 'fat' | 'carbs';
export const MACRO_KEYS: MacroKey[] = ['protein', 'fat', 'carbs'];

/** Fett höchstens 35 % der Energie (DGE, EFSA) */
const FAT_MAX_SHARE = 0.35;

export interface PersonTargets {
  age: number;
  bmr: number;
  tdee: number;
  kcal: number;
  protein: number;
  /** Tagesziele für Protein, Fett und Kohlenhydrate in g */
  macros: Record<MacroKey, NutrientTarget>;
  leanMass?: number;
  nutrients: Partial<Record<NutrientKey, NutrientTarget>>;
}

/**
 * Grundumsatz: Katch-McArdle, wenn ein Körperfettanteil bekannt ist (genauer bei hohem
 * Körperfett), sonst Mifflin-St Jeor.
 */
export function basalMetabolicRate(p: Person, age: number): number {
  const mifflin = 10 * p.weightKg + 6.25 * p.heightCm - 5 * age + (p.sex === 'm' ? 5 : -161);
  if (p.bodyFatPct && p.bodyFatPct > 0) {
    const lean = p.weightKg * (1 - p.bodyFatPct / 100);
    const katch = 370 + 21.6 * lean;
    // Mittelwert beider Formeln: robust gegen Messfehler beim Körperfett
    return (mifflin + katch) / 2;
  }
  return mifflin;
}

const DGE = 'D-A-CH-Referenzwert (DGE/ÖGE/SGE)';
const DGE_EST = 'D-A-CH-Schätzwert';

/** Referenzwerte für Erwachsene 25 bis unter 51 Jahre (Stand 2025). */
function microTargets(p: Person, kcal: number): Partial<Record<NutrientKey, NutrientTarget>> {
  const m = p.sex === 'm';
  return {
    fiber: {
      min: p.fiberTarget,
      basis: 'Richtwert mind. 30 g (DGE), persönliches Ziel',
    },
    satFat: { max: (kcal * 0.1) / 9, basis: 'max. 10 % der Energie (DGE/WHO)' },
    sodium: {
      max: 2000,
      basis: 'unter 2 g Natrium ≈ 5 g Salz (WHO, ESC 2024)',
    },
    potassium: { min: 4000, basis: DGE_EST },
    calcium: { min: 1000, max: 2500, basis: DGE },
    magnesium: { min: m ? 350 : 300, basis: DGE_EST },
    phosphorus: { min: 700, basis: DGE_EST },
    iron: {
      min: m ? 11 : p.menstruating ? 16 : 14,
      basis: `${DGE} 2024${!m ? (p.menstruating ? ', mit Menstruation' : ', ohne Menstruation') : ''}`,
    },
    zinc: { min: m ? 14 : 8, max: 25, basis: `${DGE}, mittlere Phytatzufuhr` },
    copper: { min: m ? 1.5 : 1.3, basis: DGE_EST },
    manganese: { min: 2, basis: DGE_EST },
    selenium: { min: m ? 70 : 60, max: 255, basis: DGE_EST },
    iodine: { min: 150, max: 500, basis: `${DGE} 2025` },
    vitA: { min: m ? 850 : 700, basis: DGE },
    vitD: { min: 20, max: 100, basis: `${DGE} ohne Eigensynthese (Winter)` },
    vitE: { min: 8, basis: `${DGE_EST} 2025` },
    vitK: { min: m ? 70 : 60, basis: DGE_EST },
    vitC: { min: m ? 110 : 95, basis: DGE },
    thiamin: { min: m ? 1.2 : 1.0, basis: DGE },
    riboflavin: { min: m ? 1.4 : 1.1, basis: DGE },
    niacin: {
      min: m ? 15 : 12,
      basis: `${DGE} (Niacin-Äquivalente; hier nur vorgeformtes Niacin gezählt)`,
    },
    pantothenic: { min: 5, basis: DGE_EST },
    vitB6: { min: m ? 1.6 : 1.4, basis: DGE },
    folate: { min: 300, basis: DGE },
    vitB12: { min: 4, basis: DGE_EST },
    ala: { min: (kcal * 0.005) / 9, basis: '0,5 % der Energie (D-A-CH)' },
    epaDha: {
      min: 250,
      basis: 'EFSA, entspricht 1–2 Portionen Fettfisch pro Woche',
    },
  };
}

export function computeTargets(p: Person, isoDate: string): PersonTargets {
  const age = ageAt(p.birthYear, isoDate);
  const bmr = basalMetabolicRate(p, age);
  const tdee = bmr * p.pal;
  const kcal = p.kcalOverride ?? Math.round((tdee - p.deficitKcal) / 10) * 10;
  const leanMass = p.bodyFatPct ? p.weightKg * (1 - p.bodyFatPct / 100) : undefined;
  const protein = p.proteinOverride ?? Math.round((leanMass ?? p.weightKg) * p.proteinPerKg);
  const macros = macroTargets(p, kcal, protein);
  return {
    age,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    kcal,
    protein,
    macros,
    leanMass: leanMass ? Math.round(leanMass * 10) / 10 : undefined,
    nutrients: microTargets(p, kcal),
  };
}

/**
 * Makroziele: Protein mindestens das persönliche Ziel; Fett zwischen dem Mindestwert je kg und 35 % der Energie;
 * Kohlenhydrate sind der Rest der Zielkalorien – je nachdem, wie viel Fett gegessen wird.
 */
function macroTargets(p: Person, kcal: number, protein: number): Record<MacroKey, NutrientTarget> {
  const fatMin = Math.round(p.weightKg * p.fatMinPerKg);
  const fatMax = Math.max(fatMin, Math.round((kcal * FAT_MAX_SHARE) / 9));
  const carbsFor = (fat: number) => Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {
    protein: { min: protein, basis: 'persönliches Ziel' },
    fat: {
      min: fatMin,
      max: fatMax,
      basis: `mindestens ${formatNumber(p.fatMinPerKg, 1)} g je kg Körpergewicht, höchstens 35 % der Energie (DGE)`,
    },
    carbs: { min: carbsFor(fatMax), max: carbsFor(fatMin), basis: 'Rest der Zielkalorien nach Protein und Fett' },
  };
}

/**
 * Bewertung eines Makros gegenüber dem Tagesziel, mit 10 % Spielraum in beide Richtungen. Protein hat keine
 * Obergrenze: mehr als das Ziel gilt als erreicht.
 */
export function rateMacro(value: number, t: NutrientTarget): 'ok' | 'low' | 'high' {
  if (t.min !== undefined && value < t.min * 0.9) return 'low';
  if (t.max !== undefined && value > t.max * 1.1) return 'high';
  return 'ok';
}

/** Kurzform eines Makroziels, z. B. „≥ 80“ oder „64–102“ (in g) */
export function macroGoalText(t: NutrientTarget): string {
  if (t.min !== undefined && t.max !== undefined) return `${formatNumber(t.min)}–${formatNumber(t.max)}`;
  if (t.min !== undefined) return `≥ ${formatNumber(t.min)}`;
  return `≤ ${formatNumber(t.max ?? 0)}`;
}

/** Nächste vorgegebene Aktivitätsstufe; liegt ein Wert genau dazwischen, die niedrigere. */
export function nearestPal(pal: number): number {
  const distance = (v: number) => Math.round(Math.abs(v - pal) * 1000);
  let best = PAL_OPTIONS[0].value;
  for (const o of PAL_OPTIONS) if (distance(o.value) < distance(best)) best = o.value;
  return best;
}

/** Bewertung eines Ist-Werts gegenüber dem Ziel: Anteil am Mindestwert bzw. Überschreitung. */
export function rateNutrient(value: number, t: NutrientTarget | undefined): 'ok' | 'low' | 'high' | 'none' {
  if (!t) return 'none';
  if (t.max !== undefined && value > t.max) return 'high';
  if (t.min !== undefined && value < t.min * 0.9) return 'low';
  return 'ok';
}

export const PAL_OPTIONS = [
  { value: 1.2, label: '1,2 – fast nur sitzend, kaum Bewegung' },
  { value: 1.4, label: '1,4 – sitzend, wenig Freizeitbewegung' },
  { value: 1.5, label: '1,5 – sitzend + 2–3× Sport pro Woche' },
  { value: 1.6, label: '1,6 – Schreibtisch + fast tägliches Training' },
  { value: 1.75, label: '1,75 – überwiegend stehend/gehend oder viel Sport' },
  { value: 1.9, label: '1,9 – körperlich anstrengender Beruf' },
];

/** Energiegehalt von 1 kg Körpergewicht (Fett- und etwas Magermasse) */
export const KCAL_PER_KG = 7700;

/** Tagesdefizit für eine Gewichtsänderung pro Woche (positiv = abnehmen), auf 10 kcal gerundet */
export function deficitForKgPerWeek(kgPerWeek: number): number {
  return Math.round((kgPerWeek * KCAL_PER_KG) / 7 / 10) * 10;
}

export function kgPerWeekForDeficit(deficitKcal: number): number {
  return (deficitKcal * 7) / KCAL_PER_KG;
}

export type GoalPreset = 'abnehmen' | 'halten' | 'aufbauen';

/**
 * Startwerte je Ziel. Protein je kg fettfreier Masse, wenn ein Körperfettanteil bekannt ist, sonst je kg
 * Körpergewicht (Orientierung: DGE 0,8 g/kg als Minimum; ISSN/Morton et al. 1,6–2,2 g/kg bei Krafttraining;
 * im Defizit eher am oberen Ende).
 */
export const GOAL_PRESETS: Record<
  GoalPreset,
  { label: string; text: string; kgPerWeek: number; proteinLean: number; proteinBody: number; fatMinPerKg: number }
> = {
  abnehmen: {
    label: 'Abnehmen',
    text: 'Etwa 0,5 kg pro Woche. Viel Protein schützt die Muskeln im Defizit, besonders mit Krafttraining.',
    kgPerWeek: 0.5,
    proteinLean: 2.2,
    proteinBody: 1.6,
    fatMinPerKg: 0.8,
  },
  halten: {
    label: 'Gewicht halten',
    text: 'Kein Defizit. Für gesunde Erwachsene ohne Muskelaufbau-Ziel reichen 1,0 g Protein je kg Körpergewicht.',
    kgPerWeek: 0,
    proteinLean: 1.4,
    proteinBody: 1.0,
    fatMinPerKg: 0.8,
  },
  aufbauen: {
    label: 'Muskelaufbau',
    text: 'Kleiner Überschuss (etwa 0,25 kg pro Woche) mit Krafttraining; mehr bringt vor allem Fett.',
    kgPerWeek: -0.25,
    proteinLean: 2.0,
    proteinBody: 1.6,
    fatMinPerKg: 0.8,
  },
};

/** Werte eines Ziels für diese Person (Protein je nach Körperfettangabe je kg fettfreier Masse oder Gewicht) */
export function presetPatch(p: Person, goal: GoalPreset): Partial<Person> {
  const g = GOAL_PRESETS[goal];
  return {
    deficitKcal: deficitForKgPerWeek(g.kgPerWeek),
    proteinPerKg: p.bodyFatPct ? g.proteinLean : g.proteinBody,
    fatMinPerKg: g.fatMinPerKg,
    kcalOverride: undefined,
    proteinOverride: undefined,
  };
}

/** Das Ziel, dessen Werte die Person gerade hat (sonst undefined = eigene Werte) */
export function matchingPreset(p: Person): GoalPreset | undefined {
  return (Object.keys(GOAL_PRESETS) as GoalPreset[]).find((goal) => {
    const patch = presetPatch(p, goal);
    return (
      !p.kcalOverride &&
      !p.proteinOverride &&
      patch.deficitKcal === p.deficitKcal &&
      patch.proteinPerKg === p.proteinPerKg &&
      patch.fatMinPerKg === p.fatMinPerKg
    );
  });
}

/** Hinweise auf Ziele, die zu streng oder ungewöhnlich sind */
export function goalWarnings(p: Person, t: PersonTargets): string[] {
  const out: string[] = [];
  const kgPerWeek = kgPerWeekForDeficit(t.tdee - t.kcal);
  if (t.kcal < t.bmr)
    out.push('Die Zielkalorien liegen unter dem Grundumsatz – auf Dauer zu wenig. Defizit verringern.');
  else if (t.tdee - t.kcal > t.tdee * 0.25)
    out.push('Das Defizit ist größer als 25 % des Gesamtumsatzes – schwer durchzuhalten und kostet Muskeln.');
  if (kgPerWeek > p.weightKg * 0.01)
    out.push(
      `${formatKg(kgPerWeek)} kg pro Woche sind mehr als 1 % des Körpergewichts – langsamer abnehmen schont die Muskeln.`,
    );
  if (kgPerWeek < -0.5) out.push('Mehr als 0,5 kg Zunahme pro Woche ist meist überwiegend Fett.');
  const perBodyKg = t.protein / p.weightKg;
  if (perBodyKg > 2.5)
    out.push(
      `${formatKg(perBodyKg)} g Protein je kg Körpergewicht sind mehr als nötig; über 2,2 g/kg bringt keinen Zusatznutzen.`,
    );
  if (perBodyKg < 0.8) out.push('Weniger als 0,8 g Protein je kg Körpergewicht liegt unter der DGE-Empfehlung.');
  return out;
}

const formatKg = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
