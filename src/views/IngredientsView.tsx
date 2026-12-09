import { useState } from 'react';
import { Fold, PageHeader } from '../components/ui';
import { IngredientDialog } from '../components/IngredientDialog';
import { OffImportDialog } from '../components/OffImportDialog';
import { importNote } from '../lib/off';
import { formatEuro, formatNumber, zeroNutrients } from '../lib/nutrition';
import { GROUP_LABEL } from '../lib/labels';
import { useIngredients } from '../state/hooks';
import type { Ingredient, IngredientGroup } from '../types';

function pricePerKg(i: Ingredient): number | undefined {
  if (!i.packs.length) return undefined;
  return Math.min(...i.packs.map((p) => (p.price / p.amount) * 1000));
}

export function IngredientsView() {
  const ingredients = useIngredients();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ ingredient: Ingredient; note?: string } | null>(null);
  const [importing, setImporting] = useState<'suchen' | 'scannen' | null>(null);

  const q = query.trim().toLowerCase();
  const list = q ? ingredients.filter((i) => i.name.toLowerCase().includes(q)) : [];
  const open = (i: Ingredient) => setEditing({ ingredient: structuredClone(i) });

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
      <PageHeader
        title="Zutaten"
        info={
          <p>
            {ingredients.length} Zutaten mit Nährwerten je 100 g, Basisdaten aus USDA FoodData Central (an deutsche
            Produkte angepasst). Preise sind Richtwerte. Weitere Lebensmittel lassen sich aus Open Food Facts suchen
            oder per Barcode übernehmen.
          </p>
        }
        actions={
          <div className="btn-row">
            <button type="button" className="btn btn--primary" onClick={() => setImporting('suchen')}>
              <span className="hide-phone">Aus Open Food Facts</span>
              <span className="show-phone">Online</span>
            </button>
            <button type="button" className="btn" onClick={() => setImporting('scannen')}>
              Scannen
            </button>
            <button type="button" className="btn" onClick={() => setEditing({ ingredient: blank() })}>
              Neu
            </button>
          </div>
        }
      />

      <input
        type="search"
        className="page-search"
        placeholder="Zutat suchen …"
        aria-label="Zutat suchen"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {q ? (
        <div className="card">
          {list.length ? (
            <IngredientTable list={list} onOpen={open} showGroup />
          ) : (
            <p className="empty">Nichts gefunden.</p>
          )}
        </div>
      ) : (
        <div className="card fold-list">
          {(Object.keys(GROUP_LABEL) as IngredientGroup[]).map((g) => {
            const inGroup = ingredients.filter((i) => i.group === g);
            if (!inGroup.length) return null;
            return (
              <Fold key={g} level={3} title={GROUP_LABEL[g]} summary={String(inGroup.length)}>
                <IngredientTable list={inGroup} onOpen={open} />
              </Fold>
            );
          })}
        </div>
      )}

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

/** Zutaten als Tabelle; auf dem Handy je Zutat zwei Zeilen (Name und kcal, darunter die übrigen Werte). */
function IngredientTable({
  list,
  onOpen,
  showGroup,
}: {
  list: Ingredient[];
  onOpen: (i: Ingredient) => void;
  showGroup?: boolean;
}) {
  return (
    <table className="data-table food-table">
      <caption className="visually-hidden">Zutaten mit Nährwerten je 100 g</caption>
      <thead>
        <tr>
          <th scope="col">Zutat</th>
          {showGroup && <th scope="col">Gruppe</th>}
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
            Preis
          </th>
        </tr>
      </thead>
      <tbody>
        {list.map((i) => {
          const ppk = pricePerKg(i);
          return (
            <tr key={i.id}>
              <th scope="row">
                <button type="button" className="link" onClick={() => onOpen(i)}>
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
              {showGroup && <td className="food-table__group">{GROUP_LABEL[i.group]}</td>}
              <td className="num food-table__kcal">{formatNumber(i.nutrients.kcal)}</td>
              <td className="num" data-label="P">
                {formatNumber(i.nutrients.protein, 1)}
              </td>
              <td className="num" data-label="F">
                {formatNumber(i.nutrients.fat, 1)}
              </td>
              <td className="num" data-label="KH">
                {formatNumber(i.nutrients.carbs, 1)}
              </td>
              <td className="num">{i.staple ? 'Vorrat' : `${i.shelfDays} T.`}</td>
              <td className="num">{ppk !== undefined ? `ab ${formatEuro(ppk)}/kg` : '–'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
