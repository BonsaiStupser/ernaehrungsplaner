import { useMemo, useState } from 'react';
import { MacroLine } from '../components/NutrientTable';
import { TipList } from '../components/TipList';
import { Field, Tabs } from '../components/ui';
import { formatAmount } from '../lib/format';
import {
  CARB_GROUPS,
  FAT_GROUPS,
  FLAVORS,
  METHODS,
  PROTEIN_GROUPS,
  VEG_GROUPS,
  buildRecipeFromKit,
  type KitSelection,
} from '../lib/builder';
import { PlateKcal } from '../components/PlateKcal';
import { portionNutrients } from '../lib/portions';
import { recipeTips } from '../lib/tips';
import { href, navigate } from '../router';
import { useCatalog, useIngredients } from '../state/hooks';
import { useStore } from '../state/store';
import type { Ingredient, IngredientGroup, MealType } from '../types';
import { ROLE_LABEL } from '../lib/labels';

type Part = 'protein' | 'carb' | 'veg' | 'fat';

const PART_GROUPS: Record<Part, IngredientGroup[]> = {
  protein: PROTEIN_GROUPS,
  carb: CARB_GROUPS,
  veg: VEG_GROUPS,
  fat: FAT_GROUPS,
};

const PART_TITLE: Record<Part, string> = {
  protein: '1. Proteinquelle',
  carb: '2. Sättigungsbeilage',
  veg: '3. Gemüse & Obst',
  fat: '4. Fett & Topping',
};

const PART_MAX: Record<Part, number> = { protein: 2, carb: 2, veg: 4, fat: 2 };

export function BuilderView() {
  const catalog = useCatalog();
  const ingredients = useIngredients();
  const saveRecipe = useStore((s) => s.saveRecipe);
  const [sel, setSel] = useState<KitSelection>({
    mealType: 'hauptgericht',
    method: 'pfanne',
    flavor: 'mediterran',
    protein: [],
    carb: [],
    veg: [],
    fat: [],
  });
  const [filter, setFilter] = useState<Record<Part, string>>({
    protein: '',
    carb: '',
    veg: '',
    fat: '',
  });

  const toggle = (part: Part, id: string) =>
    setSel((s) => {
      const list = s[part];
      if (list.includes(id)) return { ...s, [part]: list.filter((x) => x !== id) };
      if (list.length >= PART_MAX[part]) return { ...s, [part]: [...list.slice(1), id] };
      return { ...s, [part]: [...list, id] };
    });

  const recipe = useMemo(() => buildRecipeFromKit(sel, catalog), [sel, catalog]);
  const nutrients = useMemo(() => portionNutrients(recipe.ingredients, catalog), [recipe, catalog]);
  const tips = useMemo(() => recipeTips(recipe, catalog), [recipe, catalog]);
  const ready = sel.protein.length > 0 && (sel.mealType !== 'hauptgericht' || sel.veg.length > 0);

  const options = (part: Part): Ingredient[] => {
    const q = filter[part].trim().toLowerCase();
    return ingredients.filter(
      (i) =>
        PART_GROUPS[part].includes(i.group) &&
        !(part === 'protein' && i.group === 'milchprodukt' && i.nutrients.protein < 8) &&
        (!q || i.name.toLowerCase().includes(q)),
    );
  };

  const save = (edit: boolean) => {
    saveRecipe(recipe);
    navigate(edit ? href('rezepte', recipe.id, 'bearbeiten') : href('rezepte', recipe.id));
  };

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Baukasten</h1>
          <p className="muted">
            Wähle je Baustein eine Zutat – Mengen, Gewürze und Kochschritte werden nach dem Portionsbaukasten ergänzt.
            Danach kannst du alles im Editor verfeinern.
          </p>
        </div>
      </header>

      <div className="editor-layout">
        <div className="stack">
          <section className="card">
            <h2>Art des Gerichts</h2>
            <Tabs<MealType>
              label="Mahlzeit"
              value={sel.mealType}
              onChange={(v) => setSel((s) => ({ ...s, mealType: v }))}
              options={[
                { value: 'hauptgericht', label: 'Hauptgericht' },
                { value: 'fruehstueck', label: 'Frühstück' },
                { value: 'snack', label: 'Snack' },
              ]}
            />
            {sel.mealType === 'hauptgericht' && (
              <div className="form-grid mt">
                <Field label="Zubereitung">
                  {(id) => (
                    <select
                      id={id}
                      value={sel.method}
                      onChange={(e) =>
                        setSel((s) => ({
                          ...s,
                          method: e.target.value as KitSelection['method'],
                        }))
                      }
                    >
                      {METHODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Geschmacksrichtung">
                  {(id) => (
                    <select
                      id={id}
                      value={sel.flavor}
                      onChange={(e) => setSel((s) => ({ ...s, flavor: e.target.value }))}
                    >
                      {FLAVORS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
            )}
          </section>

          {(Object.keys(PART_TITLE) as Part[]).map((part) => (
            <section key={part} className="card">
              <h2>{PART_TITLE[part]}</h2>
              <p className="muted small">Bis zu {PART_MAX[part]} auswählen.</p>
              <input
                type="search"
                placeholder="Filtern …"
                aria-label={`${PART_TITLE[part]} filtern`}
                value={filter[part]}
                onChange={(e) => setFilter((f) => ({ ...f, [part]: e.target.value }))}
              />
              <div className="chips" role="group" aria-label={PART_TITLE[part]}>
                {options(part).map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    className="chip"
                    aria-pressed={sel[part].includes(i.id)}
                    onClick={() => toggle(part, i.id)}
                  >
                    {i.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="sidebar">
          <section className="card sticky">
            <h2>Vorschau</h2>
            {ready ? (
              <>
                <h3>{recipe.name}</h3>
                <p>
                  <MacroLine n={nutrients} /> <span className="muted small">pro Portion</span>
                </p>
                <p className="muted small">
                  <PlateKcal ingredients={recipe.ingredients} />
                </p>
                <p className="muted small">Mengen für 2 Portionen:</p>
                <ul className="plain-list small">
                  {recipe.ingredients.map((ri) => {
                    const ing = catalog.ingredients.get(ri.ingredientId);
                    return (
                      <li key={ri.ingredientId}>
                        {formatAmount(ri.amount, ing)} {ing?.name}{' '}
                        <span className="muted">({ROLE_LABEL[ri.role]})</span>
                      </li>
                    );
                  })}
                </ul>
                <h3>Schritte</h3>
                <ol className="small">
                  {recipe.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <TipList tips={tips} catalog={catalog} />
                <div className="toolbar">
                  <button type="button" className="btn btn--primary" onClick={() => save(false)}>
                    Speichern
                  </button>
                  <button type="button" className="btn" onClick={() => save(true)}>
                    Speichern &amp; bearbeiten
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">
                Wähle mindestens eine Proteinquelle
                {sel.mealType === 'hauptgericht' ? ' und ein Gemüse' : ''}.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
