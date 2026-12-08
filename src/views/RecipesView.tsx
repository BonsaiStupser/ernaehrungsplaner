import { useMemo, useState } from 'react';
import { Empty, Tabs } from '../components/ui';
import { formatNumber } from '../lib/nutrition';
import { portionNutrients } from '../lib/portions';
import { href } from '../router';
import { useCatalog, usePlateShares, useRecipes } from '../state/hooks';
import { useStore } from '../state/store';
import type { MealType } from '../types';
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

  const nutrients = useMemo(
    () => new Map(allRecipes.map((r) => [r.id, portionNutrients(r.ingredients, catalog)])),
    [allRecipes, catalog],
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
      <header className="page__header">
        <div>
          <h1>Rezepte</h1>
          <p className="muted">
            {recipes.length} Rezepte · Mengen gelten für 2 Portionen.{' '}
            {plates.length > 1
              ? `Gekocht wird das ganze Rezept; kcal pro Teller nach Kalorienbedarf (${plates.map((p) => `${p.person.name} ${Math.round(p.share * 100)} %`).join(', ')}).`
              : 'Nährwerte pro Portion.'}
          </p>
        </div>
        <div className="toolbar">
          <a className="btn btn--primary" href={href('rezepte', 'neu')}>
            Neues Rezept
          </a>
          <a className="btn" href={href('baukasten')}>
            Aus dem Baukasten
          </a>
        </div>
      </header>

      <div className="filters card">
        <Tabs<MealFilter>
          label="Mahlzeitart"
          value={meal}
          onChange={setMeal}
          options={[
            { value: 'alle', label: 'Alle' },
            { value: 'fruehstueck', label: 'Frühstück' },
            { value: 'hauptgericht', label: 'Hauptgerichte' },
            { value: 'snack', label: 'Snacks' },
          ]}
        />
        <input
          type="search"
          placeholder="Name, Stichwort oder Zutat …"
          aria-label="Rezepte durchsuchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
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
        <label className="check">
          <input type="checkbox" checked={onlyFav} onChange={(e) => setOnlyFav(e.target.checked)} /> Favoriten
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyOwn} onChange={(e) => setOnlyOwn(e.target.checked)} /> Eigene &amp;
          geänderte
        </label>
      </div>

      {list.length ? (
        <ul className="recipe-grid">
          {list.map((r) => {
            const n = nutrients.get(r.id)!;
            return (
              <li key={r.id} className="card recipe-card">
                <a href={href('rezepte', r.id)} className="recipe-card__link">
                  <span className="recipe-card__name">
                    {favorites.includes(r.id) && <span aria-label="Favorit">★ </span>}
                    {r.name}
                  </span>
                </a>
                <span className="recipe-card__meta">
                  {r.prepMinutes + r.cookMinutes} min ·{' '}
                  {plates.length > 1
                    ? plates
                        .map(
                          // n gilt pro Portion; wie im Plan kocht man für alle Personen und teilt nach Anteil
                          (p) => `${p.person.name} ${formatNumber(n.kcal * plates.length * p.share)}`,
                        )
                        .join(' · ') + ' kcal'
                    : `${formatNumber(n.kcal)} kcal · ${formatNumber(n.protein)} g Protein`}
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
