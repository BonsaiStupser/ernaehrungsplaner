import { describe, expect, it } from 'vitest';
import {
  computeTargets,
  deficitForKgPerWeek,
  goalWarnings,
  kgPerWeekForDeficit,
  macroGoalText,
  matchingPreset,
  nearestPal,
  presetPatch,
  rateMacro,
  rateNutrient,
} from '../targets';
import { persons } from './fixtures';

describe('computeTargets', () => {
  it('berechnet Zielkalorien als Gesamtumsatz minus Defizit', () => {
    const p = persons[0];
    const t = computeTargets(p, '2026-12-07');
    expect(t.tdee).toBeCloseTo(t.bmr * p.pal, -1);
    expect(Math.abs(t.kcal - (t.tdee - p.deficitKcal))).toBeLessThanOrEqual(5);
    expect(t.protein).toBe(Math.round(p.weightKg * p.proteinPerKg));
  });

  it('bezieht Protein mit Körperfettangabe auf die fettfreie Masse', () => {
    const p = { ...persons[0], bodyFatPct: 25 };
    expect(computeTargets(p, '2026-12-07').protein).toBe(Math.round(p.weightKg * 0.75 * p.proteinPerKg));
  });

  it('nutzt feste Werte, wenn angegeben', () => {
    const t = computeTargets({ ...persons[0], kcalOverride: 2500, proteinOverride: 150 }, '2026-12-07');
    expect(t.kcal).toBe(2500);
    expect(t.protein).toBe(150);
  });

  it('setzt den Eisenbedarf für menstruierende Frauen höher', () => {
    const w = persons[1];
    const a = computeTargets({ ...w, menstruating: true }, '2026-12-07');
    const b = computeTargets({ ...w, menstruating: false }, '2026-12-07');
    expect(a.nutrients.iron!.min).toBeGreaterThan(b.nutrients.iron!.min!);
  });

  it('setzt Makroziele: Protein mindestens, Fett bis 35 % der Energie, Kohlenhydrate als Rest', () => {
    const p = { ...persons[0], kcalOverride: 2400, proteinOverride: 120, weightKg: 80, fatMinPerKg: 0.8 };
    const { macros } = computeTargets(p, '2026-12-07');
    expect(macros.protein).toMatchObject({ min: 120 });
    expect(macros.protein.max).toBeUndefined();
    expect(macros.fat).toMatchObject({ min: 64, max: 93 }); // 35 % von 2.400 kcal = 840 kcal ≈ 93 g
    // 2.400 − 480 (Protein) − 93·9 bzw. 64·9 kcal, je durch 4
    expect(macros.carbs).toMatchObject({ min: 271, max: 336 });
    expect(macroGoalText(macros.protein)).toBe('≥ 120');
    expect(macroGoalText(macros.fat)).toBe('64–93');
  });

  it('bewertet Makros mit 10 % Spielraum; mehr Protein gilt als erreicht', () => {
    expect(rateMacro(110, { min: 120, basis: '' })).toBe('ok');
    expect(rateMacro(100, { min: 120, basis: '' })).toBe('low');
    expect(rateMacro(300, { min: 120, basis: '' })).toBe('ok');
    expect(rateMacro(100, { min: 64, max: 93, basis: '' })).toBe('ok');
    expect(rateMacro(110, { min: 64, max: 93, basis: '' })).toBe('high');
  });

  it('wählt die nächste Aktivitätsstufe, genau dazwischen die niedrigere', () => {
    expect(nearestPal(1.5)).toBe(1.5);
    expect(nearestPal(1.55)).toBe(1.5);
    expect(nearestPal(1.58)).toBe(1.6);
    expect(nearestPal(1.0)).toBe(1.2);
    expect(nearestPal(2.4)).toBe(1.9);
  });

  it('bewertet Nährstoffe gegen Mindest- und Höchstwerte', () => {
    expect(rateNutrient(50, { min: 100, basis: '' })).toBe('low');
    expect(rateNutrient(95, { min: 100, basis: '' })).toBe('ok');
    expect(rateNutrient(2500, { max: 2000, basis: '' })).toBe('high');
    expect(rateNutrient(1, undefined)).toBe('none');
  });
});

describe('Ziele', () => {
  it('rechnet Gewicht pro Woche in ein Tagesdefizit um', () => {
    expect(deficitForKgPerWeek(0.5)).toBe(550);
    expect(deficitForKgPerWeek(0)).toBe(0);
    expect(kgPerWeekForDeficit(550)).toBeCloseTo(0.5, 2);
  });

  it('setzt Startwerte je Ziel und erkennt sie wieder', () => {
    const p = { ...persons[0], kcalOverride: 2000 };
    const halten = { ...p, ...presetPatch(p, 'halten') };
    expect(halten).toMatchObject({ deficitKcal: 0, proteinPerKg: 1.0, kcalOverride: undefined });
    expect(matchingPreset(halten)).toBe('halten');
    // Mit Körperfettangabe gilt Protein je kg fettfreier Masse
    const lean = { ...p, bodyFatPct: 30 };
    expect(presetPatch(lean, 'abnehmen').proteinPerKg).toBe(2.2);
    expect(matchingPreset({ ...halten, proteinPerKg: 1.7 })).toBeUndefined();
  });

  it('warnt bei zu großem Defizit und sehr viel Protein', () => {
    const p = { ...persons[1], deficitKcal: 1200, proteinPerKg: 3 };
    const warnings = goalWarnings(p, computeTargets(p, '2026-12-07'));
    expect(warnings.some((w) => w.includes('Grundumsatz') || w.includes('25 %'))).toBe(true);
    expect(warnings.some((w) => w.includes('Protein'))).toBe(true);
    const ok = { ...persons[1], ...presetPatch(persons[1], 'halten') };
    expect(goalWarnings(ok, computeTargets(ok, '2026-12-07'))).toEqual([]);
  });
});
