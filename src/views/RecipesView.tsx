import { useMemo, useState } from 'react';
import { Empty, PageHeader, Tabs } from '../components/ui';
import { ingredientsNutrients, plateKcalText } from '../lib/portions';
import { href } from '../router';
import { useCatalog, usePlateShares, useRecipes } from '../state/hooks';
import { useStore } from '../state/store';
import { RECIPE_SERVINGS, type MealType } from '../types';
import { CATEGORY_LABEL } from '../lib/labels';

type MealFilter = MealType | 'alle';

export function RecipesView() {
  const recipes = useRecipes();
  const allRecipes = useRecipes(true);
  const catalog = useCatalog();
  const favorites = useStore((s) => s.favorites);
  const plates = usePlateShares();
  const hidden = useStore((s) => s.hiddenRecipes);
  const { restoreRecipe, resetRecipe } = useStore.getState();
  const modified = allRecipes.filter((r) => r.origin === 'basis' && r.modified);
  const [meal, setMeal] = useState<MealFilter>('alle');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [maxTime, setMaxTime] = useState(0);
  const [onlyFav, setOnlyFav] = useState(false);
  const [onlyOwn, setOnlyOwn] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [category, maxTime, onlyFav, onlyOwn].filter(Boolean).length;

  // kcal des ganzen Gerichts, wie im Plan auf die Zahl der Personen umgerechnet
  const scale = plates.length ? plates.length / RECIPE_SERVINGS : 1 / RECIPE_SERVINGS;
  const kcal = useMemo(
    () => new Map(allRecipes.map((r) => [r.id, ingredientsNutrients(r.ingredients, catalog).kcal * scale])),
    [allRecipes, catalog, scale],
  );

  const q = query.trim().toLowerCase();
  const list = recipes
    .filter((r) => meal === 'alle' || r.mealType === meal)
    .filter((r) => !category || r.category === category)
    .filter((r) => !maxTime || r.prepMinutes + r.cookMinutes <= maxTime)
    .filter((r) => !onlyFav || favorites.includes(r.id))
    .filter((r) => !onlyOwn || r.origin === 'eigen' || r.modified)
    .filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => catalog.ingredients.get(i.ingredientId)?.name.toLowerCase().includes(q)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));

  return (
    <div className="page">
      <PageHeader
        title="Rezepte"
        info={
          <p>
            {recipes.length} Rezepte. Mengen gelten für 2 Portionen; gekocht wird immer das ganze Rezept. Die kcal
            stehen pro Teller, aufgeteilt wie unter „Personen“ eingestellt.
          </p>
        }
        actions={
          <a className="btn btn--primary" href={href('rezepte', 'neu')}>
            Neues Rezept
          </a>
        }
      />

      <div className="filters card">
        <Tabs<MealFilter>
          label="Mahlzeitart"
          value={meal}
          onChange={setMeal}
          fill
          options={[
            { value: 'alle', label: 'Alle' },
            { value: 'fruehstueck', label: 'Frühstück' },
            { value: 'hauptgericht', label: 'Hauptgerichte', short: 'Haupt' },
            { value: 'snack', label: 'Snacks' },
          ]}
        />
        <div className="filters__search">
          <input
            type="search"
            placeholder="Name, Stichwort oder Zutat …"
            aria-label="Rezepte durchsuchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            aria-expanded={showFilters}
            aria-controls="rezept-filter"
            onClick={() => setShowFilters((x) => !x)}
          >
            Filter{activeFilters ? ` (${activeFilters})` : ''}
          </button>
        </div>
        {showFilters && (
          <div id="rezept-filter" className="filters__more">
            <select aria-label="Proteinquelle" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Alle Proteinquellen</option>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select aria-label="Maximale Zeit" value={maxTime} onChange={(e) => setMaxTime(Number(e.target.value))}>
              <option value={0}>Beliebige Zeit</option>
              <option value={15}>bis 15 min</option>
              <option value={30}>bis 30 min</option>
              <option value={45}>bis 45 min</option>
            </select>
            <div className="chip-row">
              <button type="button" className="chip" aria-pressed={onlyFav} onClick={() => setOnlyFav((x) => !x)}>
                ★ Favoriten
              </button>
              <button type="button" className="chip" aria-pressed={onlyOwn} onClick={() => setOnlyOwn((x) => !x)}>
                Eigene &amp; geänderte
              </button>
            </div>
          </div>
        )}
      </div>

      {list.length ? (
        <ul className="recipe-grid">
          {list.map((r) => {
            return (
              <li key={r.id} className="card recipe-card">
                <a href={href('rezepte', r.id)} className="recipe-card__link">
                  <span className="recipe-card__name">
                    {favorites.includes(r.id) && <span aria-label="Favorit">★ </span>}
                    {r.name}
                  </span>
                </a>
                <span className="recipe-card__meta">
                  {r.prepMinutes + r.cookMinutes} min · {plateKcalText(kcal.get(r.id)!, plates)}
                </span>
                <span className="recipe-card__tags">
                  {r.category && <span className="pill pill--soft">{CATEGORY_LABEL[r.category]}</span>}
                  {r.origin === 'eigen' && <span className="pill">eigen</span>}
                  {r.origin === 'basis' && r.modified && <span className="pill">geändert</span>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Keine Rezepte gefunden.</Empty>
      )}

      {hidden.length > 0 && (
        <details className="card">
          <summary>{hidden.length} ausgeblendete Basisrezepte</summary>
          <ul className="plain-list">
            {hidden.map((id) => (
              <li key={id}>
                {catalog.recipes.get(id)?.name ?? id}{' '}
                <button type="button" className="link" onClick={() => restoreRecipe(id)}>
                  wiederherstellen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {modified.length > 0 && (
        <details className="card">
          <summary>Geänderte Basisrezepte zurücksetzen</summary>
          <ul className="plain-list">
            {modified.map((r) => (
              <li key={r.id}>
                {r.name}{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => confirm(`„${r.name}“ auf das Original zurücksetzen?`) && resetRecipe(r.id)}
                >
                  auf Original zurücksetzen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
