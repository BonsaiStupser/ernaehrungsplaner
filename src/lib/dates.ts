/** Datums-Hilfen auf Basis von ISO-Strings (YYYY-MM-DD, lokale Zeit). */

export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Montag der Woche, in der das Datum liegt. */
export function mondayOf(iso: string): string {
  const d = fromIso(iso);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toIso(d);
}

export function todayIso(): string {
  return toIso(new Date());
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86_400_000);
}

const fmt = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
});
const fmtLong = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function formatShort(iso: string): string {
  return fmt.format(fromIso(iso));
}

export function formatLong(iso: string): string {
  return fmtLong.format(fromIso(iso));
}

export function weekLabel(weekStart: string): string {
  return `${formatShort(weekStart)} – ${formatShort(addDays(weekStart, 6))}`;
}

export function ageAt(birthYear: number, iso: string): number {
  return fromIso(iso).getFullYear() - birthYear;
}
