import { useState } from 'react';
import { addDays, mondayOf, todayIso } from './lib/dates';
import { href, useRoute } from './router';
import { useStore } from './state/store';
import { BuilderView } from './views/BuilderView';
import { DataView } from './views/DataView';
import { IngredientsView } from './views/IngredientsView';
import { MealPrepView } from './views/MealPrepView';
import { PantryView } from './views/PantryView';
import { PersonsView } from './views/PersonsView';
import { RecipeDetail } from './views/RecipeDetail';
import { RecipeEditor } from './views/RecipeEditor';
import { RecipesView } from './views/RecipesView';
import { ShoppingView } from './views/ShoppingView';
import { WeekView } from './views/WeekView';

/** Kapitel des Buchs; erscheinen als Registerreiter am Seitenrand. */
const NAV = [
  { id: 'woche', label: 'Wochenplan', short: 'Woche', numeral: 'I', primary: true },
  { id: 'mealprep', label: 'Meal Prep', short: 'Meal Prep', numeral: 'II', primary: false },
  { id: 'einkauf', label: 'Einkauf', short: 'Einkauf', numeral: 'III', primary: true },
  { id: 'rezepte', label: 'Rezepte', short: 'Rezepte', numeral: 'IV', primary: true },
  { id: 'vorrat', label: 'Vorrat', short: 'Vorrat', numeral: 'V', primary: true },
  { id: 'personen', label: 'Personen', short: 'Personen', numeral: 'VI', primary: false },
  { id: 'zutaten', label: 'Zutaten', short: 'Zutaten', numeral: 'VII', primary: false },
  { id: 'daten', label: 'Daten', short: 'Daten', numeral: 'VIII', primary: false },
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Kapitel, die sich auf eine Woche beziehen: Ihre Reiter bleiben in der gerade gewählten Woche. */
const WEEK_CHAPTERS = new Set(['woche', 'mealprep', 'einkauf']);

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
    case 'mealprep':
      view = <MealPrepView weekStart={week} />;
      break;
    case 'rezepte':
      if (a === 'neu')
        view = <RecipeEditor key={`neu-${query.get('kopie') ?? ''}`} copyFrom={query.get('kopie') ?? undefined} />;
      else if (a && b === 'bearbeiten') view = <RecipeEditor key={a} id={a} />;
      else if (a) view = <RecipeDetail key={a} id={a} query={query} />;
      else view = <RecipesView />;
      break;
    case 'baukasten':
      view = <BuilderView />;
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

  const active = NAV.some((n) => n.id === section) ? section : section === 'baukasten' ? 'rezepte' : 'woche';
  const chapter = NAV.find((n) => n.id === active)!;
  const linkTo = (id: string) => (WEEK_CHAPTERS.has(id) && WEEK_CHAPTERS.has(section) ? href(id, week) : href(id));
  const [moreOpen, setMoreOpen] = useState(false);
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
            <span className="running-head__chapter">
              Kapitel {chapter.numeral} · {chapter.label}
            </span>
          </header>
          <main id="inhalt" tabIndex={-1}>
            {view}
          </main>
          <footer className="folio" aria-hidden="true">
            {chapter.numeral}
          </footer>
        </div>
        <nav className="register" aria-label="Hauptnavigation">
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <a className="register__tab" href={linkTo(n.id)} aria-current={active === n.id ? 'page' : undefined}>
                  <span className="register__numeral" aria-hidden="true">
                    {n.numeral}
                  </span>
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {/* Auf dem Handy: Tab-Leiste am unteren Rand, seltene Kapitel unter „Mehr“ */}
      <nav className="tabbar" aria-label="Hauptnavigation (Handy)">
        {moreOpen && (
          <ul className="tabbar__more">
            {NAV.filter((n) => !n.primary).map((n) => (
              <li key={n.id}>
                <a
                  href={linkTo(n.id)}
                  aria-current={active === n.id ? 'page' : undefined}
                  onClick={() => setMoreOpen(false)}
                >
                  <span className="register__numeral" aria-hidden="true">
                    {n.numeral}
                  </span>
                  {n.label}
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
                <span className="tabbar__numeral" aria-hidden="true">
                  {n.numeral}
                </span>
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
              <span className="tabbar__numeral" aria-hidden="true">
                …
              </span>
              Mehr
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
