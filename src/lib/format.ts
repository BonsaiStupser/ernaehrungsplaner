import type { Ingredient } from '../types';

export function download(filename: string, content: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function plural(label: string, n: number): string {
  if (n <= 1) return label;
  const [word, ...rest] = label.split(' ');
  const pl = /(e|el)$/.test(word) ? word + 'n' : word;
  return [pl, ...rest].join(' ');
}

const grams = (amount: number) =>
  amount >= 1000
    ? `${(amount / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} kg`
    : amount < 5
      ? `${amount.toLocaleString('de-DE', { maximumFractionDigits: 1 })} g`
      : `${Math.round(amount)} g`;

/** Menge mit Stückangabe, wenn sinnvoll: „2 Scheiben (100 g)“ bzw. „300 g (≈ 2 Stück)“. */
export function formatAmount(amount: number, ing?: Ingredient): string {
  const piece = ing?.piece;
  if (!piece) return grams(amount);
  const n = amount / piece.grams;
  if (Math.abs(n - Math.round(n)) < 0.01 && n >= 1)
    return `${Math.round(n)} ${plural(piece.label, n)} (${grams(amount)})`;
  const half = Math.round(n * 2) / 2;
  if (half >= 0.5) return `${grams(amount)} (≈ ${half.toLocaleString('de-DE')} ${plural(piece.label, half)})`;
  return grams(amount);
}

/** Dauer in Minuten als „45 min“ bzw. „3 h 20 min“. */
export function formatDuration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
