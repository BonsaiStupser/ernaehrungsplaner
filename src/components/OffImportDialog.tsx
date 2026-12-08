import { useMemo, useRef, useState } from 'react';
import { GROUP_LABEL } from '../lib/labels';
import { NUTRIENT_META, formatNumber } from '../lib/nutrition';
import {
  OFF_ATTRIBUTION,
  OffError,
  fetchProduct,
  offBrand,
  offNutrients,
  offName,
  offPackGrams,
  offToIngredient,
  searchProducts,
  suggestTemplates,
  type OffImport,
  type OffProduct,
} from '../lib/off';
import { useIngredients } from '../state/hooks';
import type { Ingredient } from '../types';
import { BarcodeScanner } from './BarcodeScanner';
import { Dialog, Empty, Tabs } from './ui';

type Mode = 'suchen' | 'scannen';

/**
 * Lebensmittel aus Open Food Facts übernehmen: suchen oder Barcode scannen, Vorlage für fehlende Nährstoffe
 * wählen, dann weiter im Zutaten-Dialog (onImport). Kennt die App den Barcode schon, geht es mit dieser
 * Zutat weiter (onExisting).
 */
export function OffImportDialog({
  initialMode = 'suchen',
  onClose,
  onImport,
  onExisting,
}: {
  initialMode?: Mode;
  onClose: () => void;
  onImport: (result: OffImport) => void;
  onExisting: (ingredient: Ingredient) => void;
}) {
  const ingredients = useIngredients();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OffProduct[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState('');
  const [product, setProduct] = useState<OffProduct | null>(null);
  const [scanKey, setScanKey] = useState(0);
  const abort = useRef<AbortController | null>(null);

  const run = async <T,>(work: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError('');
    try {
      return await work(ctrl.signal);
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setError(e instanceof OffError ? e.message : 'Unerwarteter Fehler bei Open Food Facts.');
      return undefined;
    } finally {
      if (abort.current === ctrl) setBusy(false);
    }
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const hits = await run((signal) => searchProducts(query, signal));
    if (hits) setResults(hits);
  };

  const lookup = async (code: string) => {
    setNotFound('');
    const known = ingredients.find((i) => i.barcode === code);
    if (known) return onExisting(known);
    const p = await run((signal) => fetchProduct(code, signal));
    if (p === null) setNotFound(code);
    else if (p) setProduct(p);
  };

  const close = () => {
    abort.current?.abort();
    onClose();
  };

  return (
    <Dialog open wide title={product ? 'Produkt übernehmen' : 'Aus Open Food Facts'} onClose={close}>
      {product ? (
        <ProductPreview
          product={product}
          ingredients={ingredients}
          onBack={() => setProduct(null)}
          onImport={onImport}
          onExisting={onExisting}
        />
      ) : (
        <>
          <Tabs
            label="Art der Suche"
            value={mode}
            options={[
              { value: 'suchen', label: 'Suchen' },
              { value: 'scannen', label: 'Barcode scannen' },
            ]}
            onChange={(m) => {
              setMode(m as Mode);
              setError('');
              setNotFound('');
            }}
          />
          {mode === 'suchen' ? (
            <>
              <form className="move-form__row off-search" onSubmit={search}>
                <input
                  type="search"
                  aria-label="Produkt suchen"
                  placeholder="z. B. Skyr, Haferflocken, Kidneybohnen …"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn btn--primary" disabled={!query.trim() || busy}>
                  Suchen
                </button>
              </form>
              {busy && <p className="muted">Suche läuft …</p>}
              {results && !busy && (
                <>
                  {results.length ? (
                    <ul className="pick-list off-results">
                      {results.map((p) => (
                        <li key={p.code}>
                          <button type="button" className="pick off-result" onClick={() => setProduct(p)}>
                            {p.image_front_small_url ? (
                              <img src={p.image_front_small_url} alt="" loading="lazy" className="off-result__img" />
                            ) : (
                              <span className="off-result__img" aria-hidden="true" />
                            )}
                            <span>
                              <span className="pick__name">{offName(p)}</span>
                              <span className="pick__meta">
                                {[
                                  offBrand(p),
                                  offPackGrams(p) && `${offPackGrams(p)} g`,
                                  `${formatNumber(offNutrients(p).kcal ?? 0)} kcal/100 g`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>Nichts gefunden. Anderen Begriff versuchen oder den Barcode scannen.</Empty>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {!notFound && !busy && <BarcodeScanner key={scanKey} onDetected={lookup} />}
              {busy && <p className="muted">Produkt wird gesucht …</p>}
              {notFound && (
                <div className="callout callout--warn">
                  <p>Der Barcode {notFound} ist in Open Food Facts nicht bekannt.</p>
                  <button
                    type="button"
                    className="btn btn--small"
                    onClick={() => {
                      setNotFound('');
                      setScanKey((k) => k + 1);
                    }}
                  >
                    Nochmal scannen
                  </button>{' '}
                  <button type="button" className="btn btn--small" onClick={() => setMode('suchen')}>
                    Nach Namen suchen
                  </button>
                </div>
              )}
            </>
          )}
          {error && (
            <p className="callout callout--error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <p className="muted small off-attribution">{OFF_ATTRIBUTION}. Angaben der Hersteller ohne Gewähr.</p>
    </Dialog>
  );
}

const PREVIEW_KEYS = ['kcal', 'protein', 'fat', 'carbs', 'fiber', 'sugar', 'satFat', 'sodium'] as const;

function ProductPreview({
  product,
  ingredients,
  onBack,
  onImport,
  onExisting,
}: {
  product: OffProduct;
  ingredients: Ingredient[];
  onBack: () => void;
  onImport: (result: OffImport) => void;
  onExisting: (ingredient: Ingredient) => void;
}) {
  const suggestions = useMemo(() => suggestTemplates(product, ingredients), [product, ingredients]);
  const [templateId, setTemplateId] = useState(suggestions[0]?.id ?? '');
  const template = ingredients.find((i) => i.id === templateId);
  const result = offToIngredient(product, template);
  const n = offNutrients(product);
  const known = ingredients.find((i) => i.barcode === product.code);
  const others = ingredients.filter((i) => !i.custom && !i.partialNutrients && !suggestions.includes(i));

  return (
    <div className="off-preview">
      <div className="off-preview__head">
        {product.image_front_small_url && (
          <img src={product.image_front_small_url} alt="" className="off-preview__img" />
        )}
        <div>
          <h3 className="off-preview__name">{result.ingredient.name}</h3>
          <p className="muted small">
            Barcode {product.code}
            {result.packGrams ? ` · Packung ${result.packGrams} g` : ''}
          </p>
        </div>
      </div>

      {known && (
        <p className="callout">
          Schon als Zutat vorhanden: <strong>{known.name}</strong>.{' '}
          <button type="button" className="link" onClick={() => onExisting(known)}>
            Diese verwenden
          </button>
        </p>
      )}

      <table className="off-preview__table">
        <caption className="visually-hidden">Nährwerte je 100 g laut Packung</caption>
        <tbody>
          {PREVIEW_KEYS.map((k) => (
            <tr key={k}>
              <th scope="row">{NUTRIENT_META[k].label}</th>
              <td className="num">
                {n[k] !== undefined
                  ? `${formatNumber(n[k]!, NUTRIENT_META[k].decimals)} ${NUTRIENT_META[k].unit}`
                  : '–'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Nährwerte je 100 g laut Packung.</p>

      <label htmlFor="off-template" className="off-preview__label">
        Vorlage für fehlende Nährstoffe
      </label>
      <select id="off-template" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
        <option value="">Keine Vorlage (Vitamine und Mineralstoffe fehlen)</option>
        {suggestions.length > 0 && (
          <optgroup label="Passend">
            {suggestions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Alle Zutaten">
          {others.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </optgroup>
      </select>
      <p className="muted small">
        Auf Packungen stehen meist nur Energie und Makros. Vitamine und Mineralstoffe übernimmt die App von einer
        ähnlichen Zutat aus den USDA-Daten, ebenso Gruppe und Haltbarkeit
        {template ? ` (hier: ${GROUP_LABEL[template.group]}, ${template.shelfDays} Tage)` : ''}.
        {!template && result.missing.length > 0 && ` Ohne Vorlage fehlen ${result.missing.length} Nährstoffe.`}
      </p>

      <div className="toolbar off-preview__actions">
        <button type="button" className="btn" onClick={onBack}>
          Zurück
        </button>
        <button type="button" className="btn btn--primary" onClick={() => onImport(result)}>
          Weiter: prüfen &amp; speichern
        </button>
      </div>
    </div>
  );
}
