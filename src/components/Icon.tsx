/** Einfache Strichsymbole (24 × 24, Farbe des Textes) für Navigation und Status. */
const PATHS = {
  woche: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2" />
    </>
  ),
  einkauf: (
    <>
      <path d="M3 9h18l-1.8 10.2a1.5 1.5 0 0 1-1.5 1.3H6.3a1.5 1.5 0 0 1-1.5-1.3L3 9Z" />
      <path d="M8 9l3-5.5M16 9l-3-5.5M9 13v4M12 13v4M15 13v4" />
    </>
  ),
  rezepte: (
    <>
      <path d="M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Z" />
      <path d="M12 6.5V20" />
    </>
  ),
  vorrat: (
    <>
      <path d="M7 3.5h10M7.5 3.5V6M16.5 3.5V6" />
      <path d="M6.5 6h11a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V7.5A1.5 1.5 0 0 1 6.5 6Z" />
      <path d="M5 11h14" />
    </>
  ),
  personen: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" />
      <circle cx="17" cy="9" r="2.6" />
      <path d="M16 14.2c2.9-.4 5 1.7 5 4.8" />
    </>
  ),
  zutaten: (
    <>
      {/* Karotte: spitz zulaufender Körper mit Rillen, oben drei Blätter */}
      <path d="M13 7 3.6 19.6a.6.6 0 0 0 .8.8L17 11c1-1 .4-2.6-.8-3.8S14 6 13 7Z" />
      <path d="M16 8c-.4-1.8 0-3.4 1-4.6M16 8l3.6-3.6M16 8c1.8.4 3.4 0 4.6-1" />
      <path d="M10 11.2l1.2 1.2M7.6 14.4l1.1 1.1M12.2 8.6l1.3 1.3" />
    </>
  ),
  daten: (
    <>
      <path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.5 9.2 4.7 4.7 0 0 0 7 18.5Z" />
      <path d="M12 11v5M9.8 13.8 12 16l2.2-2.2" />
    </>
  ),
  mehr: (
    <>
      <circle cx="5.5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18.5" cy="12" r="1.4" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className ?? 'icon'}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
