import { useState } from 'react';
import { IngredientDialog } from '../components/IngredientDialog';
import { OffImportDialog } from '../components/OffImportDialog';
import { importNote } from '../lib/off';
import { formatEuro, formatNumber, zeroNutrients } from '../lib/nutrition';
import { GROUP_LABEL } from '../lib/labels';
import { useIngredients } from '../state/hooks';
import type { Ingredient } from '../types';

function pricePerKg(i: Ingredient): number | undefined {
  if (!i.packs.length) return undefined;
  return Math.min(...i.packs.map((p) => (p.price / p.amount) * 1000));
}

export function IngredientsView() {
  const ingredients = useIngredients();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [editing, setEditing] = useState<{ ingredient: Ingredient; note?: string } | null>(null);
  const [importing, setImporting] = useState<'suchen' | 'scannen' | null>(null);

  const q = query.trim().toLowerCase();
  const list = ingredients.filter((i) => (!group || i.group === group) && (!q || i.name.toLowerCase().includes(q)));

  const blank = (): Ingredient => ({
    id: '',
    name: '',
    group: 'gemuese',
    shop: 'Obst & Gemüse',
    shelfDays: 7,
    staple: false,
    nutrients: zeroNutrients(),
    source: 'eigene Angabe (Nährwerttabelle der Verpackung)',
    packs: [],
    custom: true,
  });

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Zutaten</h1>
          <p className="muted">
            {ingredients.length} Zutaten mit Nährwerten je 100 g. Basisdaten aus USDA FoodData Central (an deutsche
            Produkte angepasst); Preise sind Richtwerte und lassen sich anpassen. Weitere Lebensmittel lassen sich aus
            Open Food Facts übernehmen.
          </p>
        </div>
        <div className="toolbar">
          <button type="button" className="btn btn--primary" onClick={() => setImporting('suchen')}>
            Aus Open Food Facts
          </button>
          <button type="button" className="btn" onClick={() => setImporting('scannen')}>
            Barcode scannen
          </button>
          <button type="button" className="btn" onClick={() => setEditing({ ingredient: blank() })}>
            Neue Zutat
          </button>
        </div>
      </header>

      <div className="filters card">
        <input
          type="search"
          placeholder="Zutat suchen …"
          aria-label="Zutat suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="Gruppe" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Alle Gruppen</option>
          {Object.entries(GROUP_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <div className="card table-scroll">
        <table className="data-table">
          <caption className="visually-hidden">Zutaten mit Nährwerten je 100 g</caption>
          <thead>
            <tr>
              <th scope="col">Zutat</th>
              <th scope="col">Gruppe</th>
              <th scope="col" className="num">
                kcal
              </th>
              <th scope="col" className="num">
                Protein
              </th>
              <th scope="col" className="num">
                Fett
              </th>
              <th scope="col" className="num">
                KH
              </th>
              <th scope="col" className="num">
                Haltbar
              </th>
              <th scope="col" className="num">
                ab €/kg
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((i) => {
              const ppk = pricePerKg(i);
              return (
                <tr key={i.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="link"
                      onClick={() => setEditing({ ingredient: structuredClone(i) })}
                    >
                      {i.name}
                    </button>
                    {i.custom && <span className="pill">eigen</span>}
                    {!i.custom && i.modified && <span className="pill pill--soft">geändert</span>}
                    {i.partialNutrients && (
                      <span className="pill pill--soft" title="Nicht alle Nährstoffe bekannt">
                        unvollständig
                      </span>
                    )}
                  </th>
                  <td>{GROUP_LABEL[i.group]}</td>
                  <td className="num">{formatNumber(i.nutrients.kcal)}</td>
                  <td className="num">{formatNumber(i.nutrients.protein, 1)}</td>
                  <td className="num">{formatNumber(i.nutrients.fat, 1)}</td>
                  <td className="num">{formatNumber(i.nutrients.carbs, 1)}</td>
                  <td className="num">{i.staple ? 'Vorrat' : `${i.shelfDays} T.`}</td>
                  <td className="num">{ppk !== undefined ? formatEuro(ppk) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {importing && (
        <OffImportDialog
          initialMode={importing}
          onClose={() => setImporting(null)}
          onImport={(result) => {
            setImporting(null);
            setEditing({ ingredient: result.ingredient, note: importNote(result) });
          }}
          onExisting={(ingredient) => {
            setImporting(null);
            setEditing({ ingredient: structuredClone(ingredient) });
          }}
        />
      )}
      {editing && (
        <IngredientDialog
          key={editing.ingredient.id || 'neu'}
          initial={editing.ingredient}
          note={editing.note}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
