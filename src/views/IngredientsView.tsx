import { useState } from 'react';
import { Dialog, Field, NumberInput } from '../components/ui';
import { NUTRIENT_META, formatEuro, formatNumber, zeroNutrients } from '../lib/nutrition';
import { SHOP_ORDER } from '../lib/shopping';
import { defaultUseUp } from '../lib/packs';
import { useIngredients, useRecipes } from '../state/hooks';
import { useStore } from '../state/store';
import { GROUP_LABEL } from '../lib/labels';
import { NUTRIENT_KEYS, STORES, type Ingredient, type IngredientGroup, type ShopCategory } from '../types';

function pricePerKg(i: Ingredient): number | undefined {
  if (!i.packs.length) return undefined;
  return Math.min(...i.packs.map((p) => (p.price / p.amount) * 1000));
}

export function IngredientsView() {
  const ingredients = useIngredients();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [editing, setEditing] = useState<Ingredient | null>(null);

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
            Produkte angepasst); Preise sind Richtwerte und lassen sich anpassen.
          </p>
        </div>
        <div className="toolbar">
          <button type="button" className="btn btn--primary" onClick={() => setEditing(blank())}>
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
                    <button type="button" className="link" onClick={() => setEditing(structuredClone(i))}>
                      {i.name}
                    </button>
                    {i.custom && <span className="pill">eigen</span>}
                    {!i.custom && i.modified && <span className="pill pill--soft">geändert</span>}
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

      {editing && <IngredientDialog key={editing.id || 'neu'} initial={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function slug(name: string): string {
  return (
    'z-' +
    name
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
}

function IngredientDialog({ initial, onClose }: { initial: Ingredient; onClose: () => void }) {
  const [d, setD] = useState<Ingredient>(initial);
  const [error, setError] = useState('');
  const all = useStore((s) => s.ingredients);
  const recipes = useRecipes(true);
  const { saveIngredient, deleteIngredient, resetIngredient } = useStore.getState();
  const isNew = !initial.id;
  const isBase = !isNew && !initial.custom;
  const usedIn = isNew ? [] : recipes.filter((r) => r.ingredients.some((i) => i.ingredientId === initial.id));

  const set = (patch: Partial<Ingredient>) => setD((x) => ({ ...x, ...patch }));
  const setN = (k: string, v: number | undefined) =>
    setD((x) => ({ ...x, nutrients: { ...x.nutrients, [k]: v ?? 0 } }));
  const setPack = (store: (typeof STORES)[number], field: 'amount' | 'price', v: number | undefined) =>
    setD((x) => {
      const existing = x.packs.find((p) => p.store === store) ?? {
        store,
        amount: 0,
        price: 0,
      };
      const updated = { ...existing, [field]: v ?? 0 };
      const packs = [...x.packs.filter((p) => p.store !== store), updated].filter((p) => p.amount > 0 || p.price > 0);
      return { ...x, packs };
    });

  const save = () => {
    if (!d.name.trim()) return setError('Bitte einen Namen eingeben.');
    if (d.packs.some((p) => !(p.amount > 0 && p.price > 0))) return setError('Packungen brauchen Menge und Preis.');
    let id = d.id;
    if (isNew) {
      id = slug(d.name);
      while (all[id]) id += '-2';
    }
    saveIngredient({ ...d, id, name: d.name.trim(), custom: !isBase });
    onClose();
  };

  const groups = ['Energie & Makros', 'Mineralstoffe', 'Spurenelemente', 'Vitamine', 'Fettsäuren'];

  return (
    <Dialog
      open
      wide
      title={isNew ? 'Neue Zutat' : d.name}
      onClose={onClose}
      footer={
        <>
          {isBase && initial.modified && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                resetIngredient(d.id);
                onClose();
              }}
            >
              Auf Basisdaten zurücksetzen
            </button>
          )}
          {!isNew && !isBase && (
            <button
              type="button"
              className="btn btn--danger"
              disabled={usedIn.length > 0}
              title={usedIn.length ? 'Wird in Rezepten verwendet' : undefined}
              onClick={() => {
                if (!confirm(`${d.name} löschen?`)) return;
                deleteIngredient(d.id);
                onClose();
              }}
            >
              Löschen
            </button>
          )}
          <button type="button" className="btn btn--primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      {error && (
        <p className="callout callout--error" role="alert">
          {error}
        </p>
      )}
      <div className="form-grid">
        <Field label="Name" className="span-2">
          {(id) => <input id={id} value={d.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        <Field label="Gruppe">
          {(id) => (
            <select id={id} value={d.group} onChange={(e) => set({ group: e.target.value as IngredientGroup })}>
              {Object.entries(GROUP_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Abteilung im Markt">
          {(id) => (
            <select id={id} value={d.shop} onChange={(e) => set({ shop: e.target.value as ShopCategory })}>
              {SHOP_ORDER.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Haltbarkeit nach Einkauf" hint="Bestimmt Haupt- oder Frischeinkauf">
          {(id) => (
            <NumberInput id={id} value={d.shelfDays} min={1} unit="Tage" onChange={(v) => set({ shelfDays: v })} />
          )}
        </Field>
        <label className="check">
          <input type="checkbox" checked={d.staple} onChange={(e) => set({ staple: e.target.checked })} /> Grundvorrat
          (Gewürz, Öl …)
        </label>
        <Field
          label="Im Rezept aufbrauchen"
          hint="Angebrochene Packung muss leer werden (gilt, wenn das Rezept nichts anderes sagt)"
        >
          {(id) => (
            <select
              id={id}
              value={d.useUp === undefined ? '' : d.useUp ? 'ja' : 'nein'}
              onChange={(e) => set({ useUp: e.target.value === '' ? undefined : e.target.value === 'ja' })}
            >
              <option value="">Automatisch ({defaultUseUp(d) ? 'ja' : 'nein'})</option>
              <option value="ja">Ja</option>
              <option value="nein">Nein, darf übrig bleiben</option>
            </select>
          )}
        </Field>
        <Field label="Stückgewicht" hint="Optional, z. B. 60 g pro Ei">
          {(id) => (
            <NumberInput
              id={id}
              value={d.piece?.grams}
              unit="g"
              min={1}
              onChange={(v) => set({ piece: { grams: v, label: d.piece?.label ?? 'Stück' } })}
              onClear={() => set({ piece: undefined })}
            />
          )}
        </Field>
        {d.piece && (
          <Field label="Stückbezeichnung">
            {(id) => (
              <input
                id={id}
                value={d.piece!.label}
                onChange={(e) => set({ piece: { ...d.piece!, label: e.target.value } })}
              />
            )}
          </Field>
        )}
      </div>

      <h3>Packungen &amp; Preise</h3>
      <div className="table-scroll">
        <table className="edit-table">
          <thead>
            <tr>
              <th scope="col">Markt</th>
              <th scope="col">Inhalt</th>
              <th scope="col">Preis</th>
            </tr>
          </thead>
          <tbody>
            {STORES.map((s) => {
              const p = d.packs.find((x) => x.store === s);
              return (
                <tr key={s}>
                  <th scope="row">{s}</th>
                  <td>
                    <NumberInput
                      value={p?.amount}
                      unit="g"
                      ariaLabel={`Packungsinhalt ${s}`}
                      onChange={(v) => setPack(s, 'amount', v)}
                      onClear={() => setPack(s, 'amount', undefined)}
                    />
                  </td>
                  <td>
                    <NumberInput
                      value={p?.price}
                      step={0.01}
                      unit="€"
                      ariaLabel={`Preis ${s}`}
                      onChange={(v) => setPack(s, 'price', v)}
                      onClear={() => setPack(s, 'price', undefined)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h3>Nährwerte je 100 g</h3>
      <p className="muted small">Quelle: {d.source}</p>
      {groups.map((g) => (
        <fieldset key={g} className="nutrient-fields">
          <legend>{g}</legend>
          <div className="form-grid form-grid--dense">
            {NUTRIENT_KEYS.filter((k) => NUTRIENT_META[k].group === g).map((k) => (
              <Field key={k} label={NUTRIENT_META[k].label}>
                {(id) => (
                  <NumberInput
                    id={id}
                    value={Math.round(d.nutrients[k] * 100) / 100}
                    step={0.1}
                    min={0}
                    unit={NUTRIENT_META[k].unit}
                    onChange={(v) => setN(k, v)}
                    onClear={() => setN(k, undefined)}
                  />
                )}
              </Field>
            ))}
          </div>
        </fieldset>
      ))}
      {usedIn.length > 0 && (
        <p className="muted small">
          Verwendet in {usedIn.length} Rezept(en):{' '}
          {usedIn
            .slice(0, 6)
            .map((r) => r.name)
            .join(', ')}
          {usedIn.length > 6 ? ' …' : ''}
        </p>
      )}
    </Dialog>
  );
}
