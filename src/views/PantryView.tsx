import { useState } from 'react';
import { IngredientDialog } from '../components/IngredientDialog';
import { OffImportDialog } from '../components/OffImportDialog';
import { Empty, Field, IngredientInput, NumberInput } from '../components/ui';
import { importNote, type OffImport } from '../lib/off';
import type { Ingredient } from '../types';
import { formatAmount } from '../lib/format';
import { daysBetween, todayIso } from '../lib/dates';
import { SHOP_ORDER } from '../lib/shopping';
import { href } from '../router';
import { useCatalog, useIngredients } from '../state/hooks';
import { useStore } from '../state/store';

export function PantryView() {
  const catalog = useCatalog();
  const ingredients = useIngredients();
  const pantry = useStore((s) => s.pantry);
  const staplesMissing = useStore((s) => s.staplesMissing);
  const { upsertPantry, removePantry, toggleStaple, setPantry } = useStore.getState();
  const [ingId, setIngId] = useState('');
  const [amount, setAmount] = useState<number | undefined>();
  const [expires, setExpires] = useState('');
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [imported, setImported] = useState<OffImport | null>(null);
  const today = todayIso();

  /** Gescannte Zutat ins Formular übernehmen; Menge = eine Packung, falls bekannt */
  const prefill = (ingredient: Ingredient, packGrams?: number) => {
    setIngId(ingredient.id);
    setAmount(packGrams ?? ingredient.packs[0]?.amount);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingId || !amount) return;
    upsertPantry({
      ingredientId: ingId,
      amount,
      expires: expires || undefined,
    });
    setIngId('');
    setAmount(undefined);
    setExpires('');
  };

  const selected = catalog.ingredients.get(ingId);
  const rows = pantry
    .map((p, index) => ({
      p,
      index,
      ing: catalog.ingredients.get(p.ingredientId),
    }))
    .filter((r) => !query || r.ing?.name.toLowerCase().includes(query.toLowerCase()))
    .sort(
      (a, b) =>
        (a.p.expires ?? '9999').localeCompare(b.p.expires ?? '9999') ||
        (a.ing?.name ?? '').localeCompare(b.ing?.name ?? '', 'de'),
    );
  const staples = ingredients
    .filter((i) => i.staple)
    .sort((a, b) => SHOP_ORDER.indexOf(a.shop) - SHOP_ORDER.indexOf(b.shop) || a.name.localeCompare(b.name, 'de'));

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Vorrat</h1>
          <p className="muted">
            Was hier steht, wird von der <a href={href('einkauf')}>Einkaufsliste</a> abgezogen. Gekochte Mahlzeiten
            buchen ihre Zutaten automatisch aus.
          </p>
        </div>
      </header>

      <div className="two-col">
        <section className="card">
          <div className="card__head">
            <h2>Vorräte</h2>
            <button type="button" className="btn btn--small" onClick={() => setScanning(true)}>
              Barcode scannen
            </button>
          </div>
          <form className="form-grid form-grid--inline pantry-form" onSubmit={add}>
            <Field label="Zutat">
              {(id) => (
                <IngredientInput
                  id={id}
                  ingredients={ingredients.filter((i) => !i.staple)}
                  value={ingId}
                  onChange={setIngId}
                />
              )}
            </Field>
            <Field
              label="Menge"
              hint={selected?.piece ? `1 ${selected.piece.label} ≈ ${selected.piece.grams} g` : undefined}
            >
              {(id) => (
                <NumberInput
                  id={id}
                  value={amount}
                  onChange={setAmount}
                  onClear={() => setAmount(undefined)}
                  min={0}
                  unit="g"
                />
              )}
            </Field>
            <Field label="Haltbar bis">
              {(id) => <input id={id} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />}
            </Field>
            <button type="submit" className="btn btn--primary" disabled={!ingId || !amount}>
              Hinzufügen
            </button>
          </form>

          {pantry.length > 0 && (
            <input
              type="search"
              placeholder="Vorrat durchsuchen …"
              aria-label="Vorrat durchsuchen"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {rows.length ? (
            <div className="table-scroll">
              <table className="edit-table">
                <thead>
                  <tr>
                    <th scope="col">Zutat</th>
                    <th scope="col">Menge</th>
                    <th scope="col">Haltbar bis</th>
                    <th scope="col">
                      <span className="visually-hidden">Aktionen</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, index, ing }) => {
                    const left = p.expires ? daysBetween(today, p.expires) : undefined;
                    return (
                      <tr
                        key={`${p.ingredientId}-${index}`}
                        className={
                          left !== undefined && left < 0
                            ? 'status-high'
                            : left !== undefined && left <= 3
                              ? 'status-low'
                              : undefined
                        }
                      >
                        <th scope="row">
                          {ing?.name ?? p.ingredientId}
                          {ing?.piece && <span className="muted small"> {formatAmount(p.amount, ing)}</span>}
                        </th>
                        <td>
                          <NumberInput
                            value={Math.round(p.amount)}
                            min={0}
                            unit="g"
                            ariaLabel={`Menge ${ing?.name}`}
                            onChange={(v) => upsertPantry({ ...p, amount: v }, index)}
                          />
                        </td>
                        <td>
                          <input
                            type="date"
                            aria-label={`Haltbar bis, ${ing?.name}`}
                            value={p.expires ?? ''}
                            onChange={(e) => upsertPantry({ ...p, expires: e.target.value || undefined }, index)}
                          />
                          {left !== undefined && (
                            <span className="small muted">
                              {' '}
                              {left < 0 ? 'abgelaufen' : left === 0 ? 'heute' : `noch ${left} T.`}
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn--icon btn--small"
                            aria-label={`${ing?.name} entfernen`}
                            onClick={() => removePantry(index)}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Kein Vorrat erfasst.</Empty>
          )}
          {pantry.some((p) => p.expires && p.expires < today) && (
            <button
              type="button"
              className="btn btn--small"
              onClick={() => setPantry(pantry.filter((p) => !p.expires || p.expires >= today))}
            >
              Abgelaufenes entfernen
            </button>
          )}
        </section>

        <section className="card">
          <h2>Grundvorrat</h2>
          <p className="muted small">
            Gewürze, Öle und Saucen gelten als vorhanden. Hake an, was leer ist – es erscheint dann beim nächsten
            Haupteinkauf.
          </p>
          <ul className="check-list">
            {staples.map((s) => (
              <li key={s.id}>
                <label className="check">
                  <input type="checkbox" checked={staplesMissing.includes(s.id)} onChange={() => toggleStaple(s.id)} />{' '}
                  {s.name}
                  {staplesMissing.includes(s.id) && <span className="pill">fehlt</span>}
                </label>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {scanning && (
        <OffImportDialog
          initialMode="scannen"
          onClose={() => setScanning(false)}
          onImport={(result) => {
            setScanning(false);
            setImported(result);
          }}
          onExisting={(ingredient) => {
            setScanning(false);
            prefill(ingredient);
          }}
        />
      )}
      {imported && (
        <IngredientDialog
          initial={imported.ingredient}
          note={importNote(imported)}
          onSaved={(saved) => prefill(saved, imported.packGrams)}
          onClose={() => setImported(null)}
        />
      )}
    </div>
  );
}
