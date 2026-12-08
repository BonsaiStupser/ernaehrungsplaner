import { useMemo, useState } from 'react';
import { MacroLine, NutrientTable } from '../components/NutrientTable';
import { TipList } from '../components/TipList';
import { IngredientDialog } from '../components/IngredientDialog';
import { OffImportDialog } from '../components/OffImportDialog';
import { Field, IngredientInput, NumberInput } from '../components/ui';
import { importNote, type OffImport } from '../lib/off';
import { categoryFor } from '../lib/builder';
import { formatAmount } from '../lib/format';
import { mustUseUp, noticeableLeftover, packFit } from '../lib/packs';
import { PlateKcal } from '../components/PlateKcal';
import { portionNutrients } from '../lib/portions';
import { recipeTips } from '../lib/tips';
import { href, navigate } from '../router';
import { useCatalog, useIngredients } from '../state/hooks';
import { useStore } from '../state/store';
import {
  RECIPE_SERVINGS,
  type Ingredient,
  type MealType,
  type ProteinCategory,
  type Recipe,
  type RecipeIngredient,
  type Role,
} from '../types';
import { CATEGORY_LABEL, MEAL_LABEL, ROLE_LABEL } from '../lib/labels';

function blankRecipe(): Recipe {
  return {
    id: `eigen-${Date.now().toString(36)}`,
    name: '',
    mealType: 'hauptgericht',
    prepMinutes: 15,
    cookMinutes: 20,
    difficulty: 1,
    tags: [],
    ingredients: [],
    steps: [''],
    origin: 'eigen',
  };
}

export function RecipeEditor({ id, copyFrom }: { id?: string; copyFrom?: string }) {
  const catalog = useCatalog();
  const ingredients = useIngredients();
  const saveRecipe = useStore((s) => s.saveRecipe);
  const [draft, setDraft] = useState<Recipe>(() => {
    if (id) {
      const r = catalog.recipes.get(id);
      if (r) return structuredClone(r);
    }
    if (copyFrom) {
      const r = catalog.recipes.get(copyFrom);
      if (r)
        return {
          ...structuredClone(r),
          id: `eigen-${Date.now().toString(36)}`,
          name: `${r.name} (Variante)`,
          origin: 'eigen',
        };
    }
    return blankRecipe();
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState<'suchen' | 'scannen' | null>(null);
  const [imported, setImported] = useState<OffImport | null>(null);

  const set = (patch: Partial<Recipe>) => setDraft((d) => ({ ...d, ...patch }));
  const setIng = (i: number, patch: Partial<RecipeIngredient>) =>
    set({
      ingredients: draft.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)),
    });

  const nutrients = useMemo(() => portionNutrients(draft.ingredients, catalog), [draft.ingredients, catalog]);
  const tips = useMemo(() => recipeTips(draft, catalog), [draft, catalog]);

  /** given: gerade erst angelegte Zutat, die der Katalog in diesem Render noch nicht kennt */
  const addIngredient = (ingId: string, given?: Ingredient) => {
    const ing = given ?? catalog.ingredients.get(ingId);
    if (!ing) return;
    const role: Role = ['gemuese', 'blattsalat', 'obst'].includes(ing.group)
      ? 'veg'
      : ['getreide', 'kartoffel', 'brot'].includes(ing.group)
        ? 'carb'
        : ['oel-fett', 'nuss-saat'].includes(ing.group)
          ? 'fat'
          : ['kraeuter', 'gewuerz', 'wuerzsauce', 'backzutat', 'sonstiges'].includes(ing.group)
            ? 'extra'
            : 'protein';
    // Startmengen je Portion, im Rezept für RECIPE_SERVINGS Portionen
    const perPortion = role === 'veg' ? 150 : role === 'protein' ? 150 : role === 'carb' ? 60 : role === 'fat' ? 8 : 3;
    const amount = perPortion * RECIPE_SERVINGS;
    const next = [...draft.ingredients, { ingredientId: ingId, amount, role }];
    const patch: Partial<Recipe> = { ingredients: next };
    if (role === 'protein' && !draft.category && draft.mealType === 'hauptgericht') patch.category = categoryFor(ing);
    set(patch);
  };

  const save = () => {
    const errs: string[] = [];
    if (!draft.name.trim()) errs.push('Bitte einen Namen eingeben.');
    if (!draft.ingredients.length) errs.push('Bitte mindestens eine Zutat hinzufügen.');
    if (draft.ingredients.some((i) => !(i.amount > 0))) errs.push('Alle Mengen müssen größer als 0 sein.');
    setErrors(errs);
    if (errs.length) return;
    const clean: Recipe = {
      ...draft,
      name: draft.name.trim(),
      steps: draft.steps.map((s) => s.trim()).filter(Boolean),
      tags: draft.tags.map((t) => t.trim()).filter(Boolean),
      category: draft.mealType === 'hauptgericht' ? draft.category : undefined,
    };
    saveRecipe(clean);
    navigate(href('rezepte', clean.id));
  };

  const isNew = !id;
  return (
    <div className="page">
      <nav className="breadcrumbs" aria-label="Brotkrümelnavigation">
        <a href={id ? href('rezepte', id) : href('rezepte')}>‹ Zurück</a>
      </nav>
      <header className="page__header">
        <div>
          <h1>{isNew ? 'Neues Rezept' : 'Rezept bearbeiten'}</h1>
          {id && catalog.recipes.get(id)?.origin === 'basis' && (
            <p className="muted small">
              Änderungen an Basisrezepten lassen sich in der Rezeptliste wieder zurücksetzen.
            </p>
          )}
        </div>
        <div className="toolbar">
          <button type="button" className="btn btn--primary" onClick={save}>
            Speichern
          </button>
        </div>
      </header>

      {errors.length > 0 && (
        <div className="callout callout--error" role="alert">
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="editor-layout">
        <div className="stack">
          <section className="card">
            <h2>Grunddaten</h2>
            <div className="form-grid">
              <Field label="Name" className="span-2">
                {(fid) => (
                  <input id={fid} value={draft.name} onChange={(e) => set({ name: e.target.value })} required />
                )}
              </Field>
              <Field label="Mahlzeit">
                {(fid) => (
                  <select
                    id={fid}
                    value={draft.mealType}
                    onChange={(e) => set({ mealType: e.target.value as MealType })}
                  >
                    {Object.entries(MEAL_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              {draft.mealType === 'hauptgericht' && (
                <Field label="Proteinquelle" hint="Für die Abwechslung im Wochenplan">
                  {(fid) => (
                    <select
                      id={fid}
                      value={draft.category ?? ''}
                      onChange={(e) =>
                        set({
                          category: (e.target.value || undefined) as ProteinCategory | undefined,
                        })
                      }
                    >
                      <option value="">–</option>
                      {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              )}
              <Field label="Vorbereitung">
                {(fid) => (
                  <NumberInput
                    id={fid}
                    value={draft.prepMinutes}
                    min={0}
                    unit="min"
                    onChange={(v) => set({ prepMinutes: v })}
                  />
                )}
              </Field>
              <Field label="Garzeit">
                {(fid) => (
                  <NumberInput
                    id={fid}
                    value={draft.cookMinutes}
                    min={0}
                    unit="min"
                    onChange={(v) => set({ cookMinutes: v })}
                  />
                )}
              </Field>
              <Field label="Schwierigkeit">
                {(fid) => (
                  <select
                    id={fid}
                    value={draft.difficulty}
                    onChange={(e) => set({ difficulty: Number(e.target.value) as 1 | 2 | 3 })}
                  >
                    <option value={1}>einfach</option>
                    <option value={2}>mittel</option>
                    <option value={3}>anspruchsvoll</option>
                  </select>
                )}
              </Field>
              <Field
                label="Stichwörter"
                hint="Kommagetrennt, z. B. meal-prep, einfrieren, mitnehmen, wochenende. „frisch“ schließt ein Rezept vom Vorkochen aus."
              >
                {(fid) => (
                  <input
                    id={fid}
                    value={draft.tags.join(', ')}
                    onChange={(e) =>
                      set({
                        tags: e.target.value.split(',').map((t) => t.trimStart()),
                      })
                    }
                  />
                )}
              </Field>
              <Field label="Beschreibung" className="span-all">
                {(fid) => (
                  <textarea
                    id={fid}
                    rows={2}
                    value={draft.description ?? ''}
                    onChange={(e) => set({ description: e.target.value || undefined })}
                  />
                )}
              </Field>
            </div>
          </section>

          <section className="card">
            <h2>Zutaten für {RECIPE_SERVINGS} Portionen</h2>
            <p className="muted small">
              Rohgewicht für das ganze Rezept – gekocht wird immer genau diese Menge, im Plan wird nichts umgerechnet.
              „Aufbrauchen“: Die angebrochene Packung soll im Rezept leer werden (Standard bei Frischem und Konserven);
              Lagerware wie Reis oder Couscous darf übrig bleiben. Die Rolle dient der Einordnung und dem Austausch.
            </p>
            {draft.ingredients.length > 0 && (
              <div className="table-scroll">
                <table className="edit-table ingredient-table">
                  <thead>
                    <tr>
                      <th scope="col">Zutat</th>
                      <th scope="col">Menge</th>
                      <th scope="col">Rolle</th>
                      <th scope="col" title="Packung im Rezept aufbrauchen">
                        Aufbr.
                      </th>
                      <th scope="col">Hinweis</th>
                      <th scope="col">
                        <span className="visually-hidden">Aktionen</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.ingredients.map((ri, i) => {
                      const ing = catalog.ingredients.get(ri.ingredientId);
                      const name = ing?.name ?? ri.ingredientId;
                      const useUp = mustUseUp(ri, ing);
                      const fit = ing && useUp ? packFit(ing, ri.amount) : undefined;
                      const packed = fit && Math.max(1, Math.round(ri.amount / fit.packAmount)) * fit.packAmount;
                      return (
                        <tr key={i}>
                          <td>
                            <IngredientInput
                              ingredients={ingredients}
                              value={ri.ingredientId}
                              onChange={(v) => setIng(i, { ingredientId: v })}
                              ariaLabel={`Zutat ${i + 1}`}
                            />
                          </td>
                          <td>
                            <NumberInput
                              value={ri.amount}
                              min={0}
                              step={1}
                              unit="g"
                              ariaLabel={`Menge ${name}`}
                              onChange={(v) => setIng(i, { amount: v })}
                            />
                            {noticeableLeftover(fit, ri.amount) && (
                              <span className="edit-table__pack">
                                Rest {formatAmount(fit!.leftover)}{' '}
                                <button
                                  type="button"
                                  className="link"
                                  title={`Auf ${formatAmount(packed!)} (ganze Packungen à ${formatAmount(fit!.packAmount)}) setzen`}
                                  onClick={() => setIng(i, { amount: packed! })}
                                >
                                  → {formatAmount(packed!)}
                                </button>
                              </span>
                            )}
                          </td>
                          <td>
                            <select
                              aria-label={`Rolle ${name}`}
                              value={ri.role}
                              onChange={(e) => setIng(i, { role: e.target.value as Role })}
                            >
                              {Object.entries(ROLE_LABEL).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="center">
                            <input
                              type="checkbox"
                              aria-label={`${name} aufbrauchen`}
                              checked={useUp}
                              onChange={() => setIng(i, { useUp: !useUp })}
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Hinweis ${name}`}
                              value={ri.note ?? ''}
                              placeholder="z. B. gewürfelt"
                              onChange={(e) => setIng(i, { note: e.target.value || undefined })}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn--icon btn--small"
                              aria-label={`${name} entfernen`}
                              onClick={() =>
                                set({
                                  ingredients: draft.ingredients.filter((_, j) => j !== i),
                                })
                              }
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
            )}
            <Field label="Zutat hinzufügen">
              {(fid) => (
                <IngredientInput
                  id={fid}
                  ingredients={ingredients}
                  value=""
                  onChange={(v) => addIngredient(v)}
                  clearOnSelect
                />
              )}
            </Field>
            <p className="muted small">
              Nicht dabei?{' '}
              <button type="button" className="link" onClick={() => setImporting('suchen')}>
                In Open Food Facts suchen
              </button>{' '}
              oder{' '}
              <button type="button" className="link" onClick={() => setImporting('scannen')}>
                Barcode scannen
              </button>
              .
            </p>
            {importing && (
              <OffImportDialog
                initialMode={importing}
                onClose={() => setImporting(null)}
                onImport={(result) => {
                  setImporting(null);
                  setImported(result);
                }}
                onExisting={(ingredient) => {
                  setImporting(null);
                  addIngredient(ingredient.id, ingredient);
                }}
              />
            )}
            {imported && (
              <IngredientDialog
                initial={imported.ingredient}
                note={importNote(imported)}
                onSaved={(saved) => addIngredient(saved.id, saved)}
                onClose={() => setImported(null)}
              />
            )}
          </section>

          <section className="card">
            <h2>Zubereitung</h2>
            <ol className="step-editor">
              {draft.steps.map((s, i) => (
                <li key={i}>
                  <textarea
                    aria-label={`Schritt ${i + 1}`}
                    rows={2}
                    value={s}
                    onChange={(e) =>
                      set({
                        steps: draft.steps.map((x, j) => (j === i ? e.target.value : x)),
                      })
                    }
                  />
                  <span className="step-editor__actions">
                    <button
                      type="button"
                      className="btn btn--icon btn--small"
                      aria-label={`Schritt ${i + 1} nach oben`}
                      disabled={i === 0}
                      onClick={() => {
                        const steps = [...draft.steps];
                        [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
                        set({ steps });
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon btn--small"
                      aria-label={`Schritt ${i + 1} entfernen`}
                      onClick={() => set({ steps: draft.steps.filter((_, j) => j !== i) })}
                    >
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn--small" onClick={() => set({ steps: [...draft.steps, ''] })}>
              + Schritt
            </button>
            <Field label="Tipp" className="mt">
              {(fid) => (
                <textarea
                  id={fid}
                  rows={2}
                  value={draft.tips ?? ''}
                  onChange={(e) => set({ tips: e.target.value || undefined })}
                />
              )}
            </Field>
          </section>
        </div>

        <aside className="sidebar">
          <section className="card sticky">
            <h2>Nährwerte pro Portion</h2>
            <p>
              <MacroLine n={nutrients} />
            </p>
            <p className="muted small">
              <PlateKcal ingredients={draft.ingredients} />
            </p>
            <TipList tips={tips} catalog={catalog} />
            <details>
              <summary>Alle Nährstoffe</summary>
              <NutrientTable values={nutrients} compact />
            </details>
          </section>
        </aside>
      </div>
    </div>
  );
}
