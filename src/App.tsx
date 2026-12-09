import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './components/Icon';
import { addDays, mondayOf, todayIso } from './lib/dates';
import { href, useRoute } from './router';
import { useStore } from './state/store';
import { useSyncStatus } from './state/sync';
import { DataView } from './views/DataView';
import { IngredientsView } from './views/IngredientsView';
import { PantryView } from './views/PantryView';
import { PersonsView } from './views/PersonsView';
import { RecipeDetail } from './views/RecipeDetail';
import { RecipeEditor } from './views/RecipeEditor';
import { RecipesView } from './views/RecipesView';
import { ShoppingView } from './views/ShoppingView';
import { WeekView } from './views/WeekView';

/** Kapitel; am Desktop Registerreiter am Seitenrand, auf dem Handy Tab-Leiste (seltene Kapitel unter „Mehr“). */
const NAV: { id: IconName; label: string; short: string; primary: boolean }[] = [
  { id: 'woche', label: 'Wochenplan', short: 'Woche', primary: true },
  { id: 'einkauf', label: 'Einkauf', short: 'Einkauf', primary: true },
  { id: 'rezepte', label: 'Rezepte', short: 'Rezepte', primary: true },
  { id: 'vorrat', label: 'Vorrat', short: 'Vorrat', primary: true },
  { id: 'personen', label: 'Personen', short: 'Personen', primary: false },
  { id: 'zutaten', label: 'Zutaten', short: 'Zutaten', primary: false },
  { id: 'daten', label: 'Daten', short: 'Daten', primary: false },
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Kapitel, die sich auf eine Woche beziehen: Ihre Reiter bleiben in der gerade gewählten Woche. */
const WEEK_CHAPTERS = new Set(['woche', 'einkauf']);

/** Aktuelle Woche; ab Freitag oder wenn sie leer ist, die nächste geplante Woche. */
function useDefaultWeek(): string {
  const plans = useStore((s) => s.plans);
  const current = mondayOf(todayIso());
  const next = addDays(current, 7);
  const hasPlan = (w: string) => plans[w]?.days.some((d) => Object.keys(d).length);
  if (hasPlan(current)) return current;
  if (hasPlan(next)) return next;
  return current;
}

export default function App() {
  const { path, query } = useRoute();
  const defaultWeek = useDefaultWeek();
  const [section = 'woche', a, b] = path;
  const week = a && ISO.test(a) ? mondayOf(a) : defaultWeek;

  let view;
  switch (section) {
    case 'einkauf':
      view = <ShoppingView weekStart={week} />;
      break;
    case 'rezepte':
      if (a === 'neu')
        view = <RecipeEditor key={`neu-${query.get('kopie') ?? ''}`} copyFrom={query.get('kopie') ?? undefined} />;
      else if (a && b === 'bearbeiten') view = <RecipeEditor key={a} id={a} />;
      else if (a) view = <RecipeDetail key={a} id={a} query={query} />;
      else view = <RecipesView />;
      break;
    case 'vorrat':
      view = <PantryView />;
      break;
    case 'personen':
      view = <PersonsView />;
      break;
    case 'zutaten':
      view = <IngredientsView />;
      break;
    case 'daten':
      view = <DataView />;
      break;
    default:
      view = <WeekView weekStart={week} />;
  }

  const active = NAV.some((n) => n.id === section) ? section : 'woche';
  const chapter = NAV.find((n) => n.id === active)!;
  const linkTo = (id: string) => (WEEK_CHAPTERS.has(id) && WEEK_CHAPTERS.has(section) ? href(id, week) : href(id));
  const [moreOpen, setMoreOpen] = useState(false);
  // Sync-Fehler oder -Konflikt: Punkt an „Daten“ (und an „Mehr“ auf dem Handy)
  const syncState = useSyncStatus((s) => s.state);
  const syncAlert = syncState === 'error' || syncState === 'conflict';
  const dot = (id: string) =>
    syncAlert && id === 'daten' ? (
      <span className="alert-dot" role="img" aria-label="Sync braucht Aufmerksamkeit" />
    ) : null;
  const tabbarRef = useRef<HTMLElement>(null);
  // „Mehr“ schließt bei Tipp außerhalb und mit Escape
  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!tabbarRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);
  return (
    <>
      <a className="skip-link" href="#inhalt">
        Zum Inhalt springen
      </a>
      <div className="book">
        <div className="book__page">
          <header className="running-head">
            <a className="running-head__title" href={href('woche')}>
              Ernährungsplaner
            </a>
            <span className="running-head__chapter">{chapter.label}</span>
          </header>
          <main id="inhalt" tabIndex={-1}>
            {view}
          </main>
        </div>
        <nav className="register" aria-label="Hauptnavigation">
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <a className="register__tab" href={linkTo(n.id)} aria-current={active === n.id ? 'page' : undefined}>
                  <Icon name={n.id} className="icon register__icon" />
                  {n.label}
                  {dot(n.id)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {/* Auf dem Handy: Tab-Leiste am unteren Rand, seltene Kapitel unter „Mehr“ */}
      <nav className="tabbar" aria-label="Hauptnavigation (Handy)" ref={tabbarRef}>
        {moreOpen && (
          <ul className="tabbar__more">
            {NAV.filter((n) => !n.primary).map((n) => (
              <li key={n.id}>
                <a
                  href={linkTo(n.id)}
                  aria-current={active === n.id ? 'page' : undefined}
                  onClick={() => setMoreOpen(false)}
                >
                  <Icon name={n.id} className="icon register__icon" />
                  {n.label}
                  {dot(n.id)}
                </a>
              </li>
            ))}
          </ul>
        )}
        <ul className="tabbar__main">
          {NAV.filter((n) => n.primary).map((n) => (
            <li key={n.id}>
              <a
                className="tabbar__tab"
                href={linkTo(n.id)}
                aria-current={active === n.id ? 'page' : undefined}
                onClick={() => setMoreOpen(false)}
              >
                <Icon name={n.id} />
                {n.short}
              </a>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="tabbar__tab"
              aria-expanded={moreOpen}
              aria-current={!chapter.primary ? 'page' : undefined}
              onClick={() => setMoreOpen((o) => !o)}
            >
              <Icon name="mehr" />
              Mehr
              {dot('daten')}
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
