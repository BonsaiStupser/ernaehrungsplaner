/** Zahl für die Anzeige im Eingabefeld (Dezimalkomma, ohne Tausenderpunkte). */
export function formatNumberInput(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '';
  return v.toLocaleString('de-DE', { maximumFractionDigits: 6, useGrouping: false });
}

/** Erlaubte Zwischenstände beim Tippen: optionales Minus, Ziffern, ein Komma oder Punkt. */
export const NUMBER_DRAFT = /^-?\d*[.,]?\d*$/;

/** Liest eine Eingabe mit Komma oder Punkt; unvollständige Eingaben („“, „-“, „,“) ergeben undefined. */
export function parseNumberInput(text: string): number | undefined {
  const s = text.trim().replace(',', '.');
  if (!NUMBER_DRAFT.test(s) || !/\d/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export function clampNumber(n: number, min?: number, max?: number): number {
  return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
}

/** Rundet auf die Nachkommastellen der Schrittweite (0,1 + 0,2 ergibt 0,3 statt 0,30000000000000004). */
export function stepNumber(n: number, step: number, dir: 1 | -1): number {
  const decimals = (String(step).split('.')[1] ?? '').length;
  return Number((n + dir * step).toFixed(decimals));
}
