import { useState } from 'react';
import { IngredientDialog } from '../components/IngredientDialog';
import { OffImportDialog } from '../components/OffImportDialog';
import { Empty, Fold, IngredientInput, NumberInput, PageHeader } from '../components/ui';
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

  const missingCount = staples.filter((x) => staplesMissing.includes(x.id)).length;
  const status = (left: number | undefined) =>
    left === undefined ? '' : left < 0 ? 'abgel.' : left === 0 ? 'heute' : `${left} T.`;

  return (
    <div className="page">
      <PageHeader
        title="Vorrat"
        info={
          <p>
            Was hier steht, wird von der <a href={href('einkauf')}>Einkaufsliste</a> abgezogen. Gekochte Mahlzeiten
            buchen ihre Zutaten automatisch aus; „Eingekauft“ in der Einkaufsliste trägt alles hier ein.
          </p>
        }
      />

      <div className="two-col">
        <section className="card" aria-label="Vorräte">
          <form className="pantry-form" onSubmit={add}>
            <label className="pantry-form__ing">
              <span>Zutat</span>
              <IngredientInput ingredients={ingredients.filter((i) => !i.staple)} value={ingId} onChange={setIngId} />
            </label>
            <label>
              <span>
                Menge
                {selected?.piece && (
                  <span className="muted small">
                    {' '}
                    (1 {selected.piece.label} ≈ {selected.piece.grams} g)
                  </span>
                )}
              </span>
              <NumberInput value={amount} onChange={setAmount} onClear={() => setAmount(undefined)} min={0} unit="g" />
            </label>
            <label>
              <span>Haltbar bis</span>
              <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </label>
            <div className="pantry-form__actions">
              <button type="submit" className="btn btn--primary" disabled={!ingId || !amount}>
                Hinzufügen
              </button>
              <button type="button" className="btn" onClick={() => setScanning(true)}>
                Scannen
              </button>
            </div>
          </form>

          {pantry.length > 5 && (
            <input
              type="search"
              className="pantry-search"
              placeholder="Vorrat durchsuchen …"
              aria-label="Vorrat durchsuchen"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {rows.length ? (
            <ul className="pantry-list">
              {rows.map(({ p, index, ing }) => {
                const left = p.expires ? daysBetween(today, p.expires) : undefined;
                const tone =
                  left !== undefined && left < 0
                    ? ' status-high'
                    : left !== undefined && left <= 3
                      ? ' status-low'
                      : '';
                return (
                  <li key={`${p.ingredientId}-${index}`} className={`pantry-item${tone}`}>
                    <span className="pantry-item__name">
                      {ing?.name ?? p.ingredientId}
                      {ing?.piece && <span className="muted small"> {formatAmount(p.amount, ing)}</span>}
                    </span>
                    <span className="pantry-item__amount">
                      <NumberInput
                        value={Math.round(p.amount)}
                        min={0}
                        unit="g"
                        ariaLabel={`Menge ${ing?.name}`}
                        onChange={(v) => upsertPantry({ ...p, amount: v }, index)}
                      />
                    </span>
                    <span className="pantry-item__date">
                      <input
                        type="date"
                        aria-label={`Haltbar bis, ${ing?.name}`}
                        value={p.expires ?? ''}
                        onChange={(e) => upsertPantry({ ...p, expires: e.target.value || undefined }, index)}
                      />
                    </span>
                    <span className="pantry-item__status small">{status(left)}</span>
                    <button
                      type="button"
                      className="btn btn--icon btn--small btn--ghost pantry-item__remove"
                      aria-label={`${ing?.name} entfernen`}
                      onClick={() => removePantry(index)}
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>{query ? 'Nichts gefunden.' : 'Kein Vorrat erfasst.'}</Empty>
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

        <Fold className="card" title="Grundvorrat" summary={missingCount ? `${missingCount} fehlen` : 'alles da'}>
          <p className="muted small">
            Gilt als vorhanden. Was leer ist, abhaken – es kommt auf den nächsten Haupteinkauf.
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
        </Fold>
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
