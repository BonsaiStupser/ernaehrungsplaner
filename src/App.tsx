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
  { id: 'woche', label: 'Wochenplan', numeral: 'I' },
  { id: 'mealprep', label: 'Meal Prep', numeral: 'II' },
  { id: 'einkauf', label: 'Einkauf', numeral: 'III' },
  { id: 'rezepte', label: 'Rezepte', numeral: 'IV' },
  { id: 'vorrat', label: 'Vorrat', numeral: 'V' },
  { id: 'personen', label: 'Personen', numeral: 'VI' },
  { id: 'zutaten', label: 'Zutaten', numeral: 'VII' },
  { id: 'daten', label: 'Daten', numeral: 'VIII' },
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
                <a
                  className="register__tab"
                  href={WEEK_CHAPTERS.has(n.id) && WEEK_CHAPTERS.has(section) ? href(n.id, week) : href(n.id)}
                  aria-current={active === n.id ? 'page' : undefined}
                >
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
    </>
  );
}
