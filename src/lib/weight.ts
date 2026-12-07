import type { WeightEntry } from '../types';
import { daysBetween } from './dates';

/** Lineare Regression über die letzten 28 Tage: kg pro Woche. */
export function weeklyTrend(log: WeightEntry[], today: string): { kgPerWeek: number; days: number } | null {
  const recent = log.filter((w) => daysBetween(w.date, today) <= 28 && daysBetween(w.date, today) >= 0);
  if (recent.length < 2) return null;
  const xs = recent.map((w) => daysBetween(recent[0].date, w.date));
  const span = xs[xs.length - 1] - xs[0];
  if (span < 10) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = recent.reduce((a, w) => a + w.kg, 0) / n;
  const num = xs.reduce((a, x, i) => a + (x - mx) * (recent[i].kg - my), 0);
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return { kgPerWeek: (num / den) * 7, days: span };
}
