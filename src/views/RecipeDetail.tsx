import { useMemo, useState } from 'react';
import { MacroLine, NutrientTable } from '../components/NutrientTable';
import { TipList } from '../components/TipList';
import { Dialog, Empty, Field, NumberInput, Tabs } from '../components/ui';
import { formatAmount } from '../lib/format';
import { WEEKDAYS, addDays, mondayOf, todayIso } from '../lib/dates';
import { mustUseUp, noticeableLeftover, packFit } from '../lib/packs';
import { SLOT_LABEL, computeDay, plateGuide, portionNutrients, type EntryResult } from '../lib/portions';
import { formatNumber } from '../lib/nutrition';
import { applyEntry, convertAmount, swapOptions } from '../lib/swap';
import { recipeTips } from '../lib/tips';
import { href, navigate } from '../router';
import { useCatalog, useWeekPlan } from '../state/hooks';
import { useStore } from '../state/store';
import { CATEGORY_LABEL, MEAL_LABEL, ROLE_LABEL } from '../lib/labels';
import { RECIPE_SERVINGS, SLOTS, type DayPlan, type IngredientSwap, type Recipe, type Role, type Slot } from '../types';

const DIFFICULTY = ['', 'einfach', 'mittel', 'anspruchsvoll'];

function defaultSlot(r: Recipe): Slot {
  return r.mealType === 'fruehstueck' ? 'fruehstueck' : r.mealType === 'snack' ? 'snack' : 'abend';
}

export function RecipeDetail({ id, query }: { id: string; query: URLSearchParams }) {
  const catalog = useCatalog();
  const persons = useStore((s) => s.persons);
  const favorites = useStore((s) => s.favorites);
  const { patchEntry, saveRecipe, toggleFavorite, deleteRecipe, setEntry } = useStore.getState();
  const recipe = catalog.recipes.get(id);

  const weekStart = query.get('woche') ?? '';
  const dayIndex = Number(query.get('tag') ?? -1);
  const slotParam = query.get('slot') as Slot | null;
  const plan = useWeekPlan(weekStart || '1970-01-05');
  const entry = slotParam && SLOTS.includes(slotParam) && dayIndex >= 0 ? plan.days[dayIndex]?.[slotParam] : undefined;
  const inPlan = !!entry && entry.recipeId === id;

  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [personTab, setPersonTab] = useState(persons[0]?.id ?? '');
  const [done, setDone] = useState<Set<number>>(new Set());
  const [planning, setPlanning] = useState(false);

  const day = useMemo(() => {
    if (!recipe) return null;
    const date = inPlan ? addDays(weekStart, dayIndex) : todayIso();
    const d: DayPlan = inPlan ? plan.days[dayIndex] : { [defaultSlot(recipe)]: { recipeId: recipe.id } };
    return computeDay(d, date, persons, catalog);
  }, [recipe, inPlan, plan, weekStart, dayIndex, persons, catalog]);

  if (!recipe || !day) {
    return (
      <div className="page">
        <h1>Rezept nicht gefunden</h1>
        <a href={href('rezepte')}>Zur Rezeptliste</a>
      </div>
    );
  }

  const slot = inPlan ? slotParam! : defaultSlot(recipe);
  const result = day.entries.find((e) => e.slot === slot);
  const swapped = applyEntry(recipe, inPlan ? entry : undefined, catalog);
  const reference = portionNutrients(swapped, catalog);
  const tips = recipeTips({ ...recipe, ingredients: swapped }, catalog);
  const portionFor = (personId: string) => result?.portions.find((p) => p.personId === personId);
  const eating = persons.filter((p) => portionFor(p.id));
  const tabPerson = eating.find((p) => p.id === personTab) ?? eating[0];
  const amountFor = (personId: string, i: number) => portionFor(personId)?.lines[i]?.amount ?? 0;
  // Gekocht wird immer das ganze Rezept; die Spalten je Person zeigen nur, wie viel davon auf den Teller kommt.
  const totalFor = (i: number) => result?.lines[i]?.amount ?? swapped[i].amount;
  // Rezepte gelten für RECIPE_SERVINGS Portionen; bei mehr oder weniger Personen wird umgerechnet
  const servings = persons.length || RECIPE_SERVINGS;
  const scale = servings / RECIPE_SERVINGS;
  /** Menge nur für diese Mahlzeit ändern (undefined = wie im Rezept) */
  const setPlanAmount = (i: number, total: number | undefined) => {
    const key = recipe.ingredients[i].ingredientId;
    const amounts = { ...entry!.amounts };
    if (total === undefined) delete amounts[key];
    else amounts[key] = Math.round((total / scale) * 10) / 10;
    patchEntry(weekStart, dayIndex, slot, { amounts: Object.keys(amounts).length ? amounts : undefined });
  };
  const showPlates = eating.length > 1;
  const columns = 1 + (showPlates ? eating.length : 0);
  const pct = (share: number) => `${Math.round(share * 100)} %`;
  const shareText = eating.map((p) => `${p.name} ca. ${pct(portionFor(p.id)!.share)}`).join(', ');
  const isFav = favorites.includes(recipe.id);

  const doSwap = (toId: string) => {
    if (swapIndex === null) return;
    const original = recipe.ingredients[swapIndex];
    if (inPlan) {
      const swaps: IngredientSwap[] = (entry!.swaps ?? []).filter((s) => s.from !== original.ingredientId);
      if (toId !== original.ingredientId) swaps.push({ from: original.ingredientId, to: toId });
      // Eine angepasste Menge passt nach dem Tausch nicht mehr zur neuen Zutat
      const amounts = { ...entry!.amounts };
      delete amounts[original.ingredientId];
      patchEntry(weekStart, dayIndex, slot, {
        swaps: swaps.length ? swaps : undefined,
        amounts: Object.keys(amounts).length ? amounts : undefined,
      });
    } else {
      const from = catalog.ingredients.get(original.ingredientId)!;
      const to = catalog.ingredients.get(toId)!;
      const ingredients = recipe.ingredients.map((ri, i) =>
        i === swapIndex
          ? {
              ...ri,
              ingredientId: toId,
              amount: convertAmount(from, to, ri.amount, ri.role),
            }
          : ri,
      );
      saveRecipe({ ...recipe, ingredients });
    }
    setSwapIndex(null);
  };

  const rows = swapped.map((ri, i) => ({
    ri,
    i,
    ing: catalog.ingredients.get(ri.ingredientId),
  }));
  const roles: Role[] = ['protein', 'carb', 'veg', 'fat', 'extra'];

  return (
    <div className="page recipe">
      <nav className="breadcrumbs" aria-label="Brotkrümelnavigation">
        {inPlan ? <a href={href('woche', weekStart)}>‹ Wochenplan</a> : <a href={href('rezepte')}>‹ Rezepte</a>}
      </nav>
      <header className="page__header">
        <div>
          <p className="eyebrow">
            {MEAL_LABEL[recipe.mealType]}
            {recipe.category ? ` · ${CATEGORY_LABEL[recipe.category]}` : ''}
            {recipe.origin === 'eigen' ? ' · eigenes Rezept' : ''}
          </p>
          <h1>{recipe.name}</h1>
          <p className="recipe__meta">
            <span>Vorbereitung {recipe.prepMinutes} min</span>
            <span>Garen {recipe.cookMinutes} min</span>
            <span>{DIFFICULTY[recipe.difficulty]}</span>
            {recipe.tags.map((t) => (
              <span key={t} className="pill pill--soft">
                {t}
              </span>
            ))}
          </p>
          {inPlan && (
            <p className="callout">
              Geplant für {WEEKDAYS[dayIndex]}, {SLOT_LABEL[slot]}. Gekocht wird das ganze Rezept
              {showPlates ? `, aufgeteilt nach Kalorienbedarf: ${shareText}.` : '.'}
            </p>
          )}
        </div>
        <div className="toolbar">
          <button type="button" className="btn" aria-pressed={isFav} onClick={() => toggleFavorite(recipe.id)}>
            {isFav ? '★ Favorit' : '☆ Favorit'}
          </button>
          <a className="btn" href={href('rezepte', recipe.id, 'bearbeiten')}>
            Bearbeiten
          </a>
          <a className="btn" href={`${href('rezepte', 'neu')}?kopie=${recipe.id}`}>
            Kopie anlegen
          </a>
          {!inPlan && (
            <button type="button" className="btn btn--primary" onClick={() => setPlanning(true)}>
              Einplanen
            </button>
          )}
        </div>
      </header>

      {recipe.description && <p className="lead">{recipe.description}</p>}

      {showPlates && result && (
        <PlateBox
          result={result}
          names={new Map(eating.map((p) => [p.id, p.name]))}
          cookedWeight={inPlan ? entry!.cookedWeight : undefined}
          potWeight={inPlan ? entry!.potWeight : undefined}
          onWeigh={inPlan ? (patch) => patchEntry(weekStart, dayIndex, slot, patch) : undefined}
        />
      )}

      <div className="recipe__layout">
        <section className="card" aria-labelledby="zutaten">
          <h2 id="zutaten">Zutaten</h2>
          <p className="muted small">
            Mengen für {servings} Portionen – gekocht wird immer das ganze Rezept.
            {showPlates &&
              ` Die Spalten je Person zeigen ungefähr den Teller (nach Kalorienbedarf: ${shareText}).`}{' '}
            {inPlan
              ? 'Mengen und Austausch gelten nur für diese Mahlzeit im Plan – z. B. wenn die Packung im Laden anders groß ist.'
              : 'Ein Austausch ändert das Rezept dauerhaft.'}
          </p>
          <div className="table-scroll">
            <table className="ingredients-table">
              <thead>
                <tr>
                  <th scope="col">Zutat</th>
                  <th scope="col" className="num">
                    {servings} Portionen
                  </th>
                  {showPlates &&
                    eating.map((p) => (
                      <th key={p.id} scope="col" className="num">
                        {p.name} <span className="muted">({pct(portionFor(p.id)!.share)})</span>
                      </th>
                    ))}
                  <th scope="col">
                    <span className="visually-hidden">Tauschen</span>
                  </th>
                </tr>
              </thead>
              {roles.map((role) => {
                const list = rows.filter((r) => r.ri.role === role);
                if (!list.length) return null;
                return (
                  <tbody key={role}>
                    <tr className="group-row">
                      <th scope="colgroup" colSpan={columns + 2}>
                        {ROLE_LABEL[role]}
                      </th>
                    </tr>
                    {list.map(({ ri, i, ing }) => {
                      const isSwapped = ri.ingredientId !== recipe.ingredients[i].ingredientId;
                      const fit = ing && mustUseUp(ri, ing) ? packFit(ing, totalFor(i)) : undefined;
                      const leftover = noticeableLeftover(fit, totalFor(i));
                      const adjusted = inPlan && entry!.amounts?.[recipe.ingredients[i].ingredientId] !== undefined;
                      return (
                        <tr key={i}>
                          <th scope="row">
                            {ing?.name ?? ri.ingredientId}
                            {ri.note && <span className="muted small"> – {ri.note}</span>}
                            {isSwapped && (
                              <span className="pill pill--soft">
                                statt {catalog.ingredients.get(recipe.ingredients[i].ingredientId)?.name}
                              </span>
                            )}
                          </th>
                          <td className="num ingredients-table__total">
                            {inPlan ? (
                              <span className="plan-amount">
                                <NumberInput
                                  value={Math.round(totalFor(i) * 10) / 10}
                                  min={0}
                                  unit="g"
                                  ariaLabel={`Menge ${ing?.name ?? ri.ingredientId} für diese Mahlzeit`}
                                  onChange={(v) => setPlanAmount(i, v)}
                                />
                                {adjusted && (
                                  <button
                                    type="button"
                                    className="btn btn--small btn--ghost"
                                    title={`Wie im Rezept: ${formatAmount(applyEntry(recipe, { swaps: entry!.swaps }, catalog)[i].amount * scale, ing)}`}
                                    onClick={() => setPlanAmount(i, undefined)}
                                  >
                                    ↺
                                  </button>
                                )}
                              </span>
                            ) : (
                              formatAmount(totalFor(i), ing)
                            )}
                            {leftover && (
                              <span
                                className="ingredients-table__pack"
                                title="Diese Zutat soll im Rezept aufgebraucht werden"
                              >
                                {fit!.count}× {formatAmount(fit!.packAmount)}, Rest {formatAmount(fit!.leftover)}
                                {inPlan && (
                                  <>
                                    {' '}
                                    <button
                                      type="button"
                                      className="link"
                                      title="Nur für diese Mahlzeit die ganze Packung verwenden"
                                      onClick={() => setPlanAmount(i, fit!.count * fit!.packAmount)}
                                    >
                                      → {formatAmount(fit!.count * fit!.packAmount)}
                                    </button>
                                  </>
                                )}
                              </span>
                            )}
                          </td>
                          {showPlates &&
                            eating.map((p) => (
                              <td key={p.id} className="num muted">
                                {formatAmount(amountFor(p.id, i), ing)}
                              </td>
                            ))}
                          <td>
                            {!ing?.staple && (
                              <button
                                type="button"
                                className="btn btn--small btn--ghost"
                                onClick={() => setSwapIndex(i)}
                              >
                                Tauschen
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          </div>
        </section>

        <section className="card" aria-labelledby="zubereitung">
          <h2 id="zubereitung">Zubereitung</h2>
          {recipe.steps.length ? (
            <ol className="steps">
              {recipe.steps.map((s, i) => (
                <li key={i} className={done.has(i) ? 'step step--done' : 'step'}>
                  <label>
                    <input
                      type="checkbox"
                      checked={done.has(i)}
                      onChange={() =>
                        setDone((prev) => {
                          const next = new Set(prev);
                          if (next.has(i)) next.delete(i);
                          else next.add(i);
                          return next;
                        })
                      }
                    />
                    <span>{s}</span>
                  </label>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>Noch keine Kochschritte – im Editor ergänzen.</Empty>
          )}
          {recipe.tips && (
            <p className="callout">
              <strong>Tipp:</strong> {recipe.tips}
            </p>
          )}
        </section>

        <section className="card" aria-labelledby="naehrwerte">
          <h2 id="naehrwerte">{tabPerson && showPlates ? 'Nährwerte pro Teller' : 'Nährwerte pro Portion'}</h2>
          {rows.some((r) => r.ing?.partialNutrients) && (
            <p className="callout callout--warn small">
              Nicht alle Nährstoffe bekannt bei:{' '}
              {rows
                .filter((r) => r.ing?.partialNutrients)
                .map((r) => r.ing!.name)
                .join(', ')}
              . Vitamine und Mineralstoffe fallen hier zu niedrig aus.
            </p>
          )}
          {tabPerson && eating.length > 1 && (
            <Tabs
              label="Person"
              value={tabPerson.id}
              options={eating.map((p) => ({ value: p.id, label: p.name }))}
              onChange={setPersonTab}
            />
          )}
          {tabPerson ? (
            <>
              <p>
                <MacroLine n={portionFor(tabPerson.id)!.nutrients} />
              </p>
              <NutrientTable values={portionFor(tabPerson.id)!.nutrients} compact />
            </>
          ) : (
            <>
              <p>
                <MacroLine n={reference} />
              </p>
              <NutrientTable values={reference} compact />
            </>
          )}
        </section>

        <section className="card" aria-labelledby="bewertung">
          <h2 id="bewertung">Einschätzung</h2>
          <TipList tips={tips} catalog={catalog} />
          {recipe.origin === 'eigen' && (
            <button
              type="button"
              className="btn btn--danger btn--small"
              onClick={() => {
                if (!confirm(`„${recipe.name}“ löschen?`)) return;
                deleteRecipe(recipe.id);
                navigate(href('rezepte'));
              }}
            >
              Rezept löschen
            </button>
          )}
        </section>
      </div>

      {swapIndex !== null && (
        <SwapDialog
          recipe={recipe}
          index={swapIndex}
          current={swapped[swapIndex].ingredientId}
          onClose={() => setSwapIndex(null)}
          onPick={doSwap}
        />
      )}
      {planning && (
        <PlanDialog
          recipe={recipe}
          onClose={() => setPlanning(false)}
          onPlan={(w, d, s) => {
            setEntry(w, d, s, { recipeId: recipe.id });
            setPlanning(false);
            navigate(href('woche', w));
          }}
        />
      )}
    </div>
  );
}

function SwapDialog({
  recipe,
  index,
  current,
  onClose,
  onPick,
}: {
  recipe: Recipe;
  index: number;
  current: string;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const catalog = useCatalog();
  const original = recipe.ingredients[index];
  const from = catalog.ingredients.get(original.ingredientId);
  const options = useMemo(() => swapOptions(original, catalog, 15), [original, catalog]);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const others = q
    ? [...catalog.ingredients.values()]
        .filter((i) => i.name.toLowerCase().includes(q) && i.id !== original.ingredientId)
        .slice(0, 12)
        .map((i) => ({
          ingredient: i,
          amount: from ? convertAmount(from, i, original.amount, original.role) : original.amount,
          note: '',
        }))
    : options;

  return (
    <Dialog open title={`${from?.name ?? 'Zutat'} austauschen`} onClose={onClose}>
      <p className="muted small">
        Die Menge wird so umgerechnet, dass{' '}
        {original.role === 'protein'
          ? 'die Eiweißmenge'
          : original.role === 'veg' || original.role === 'extra'
            ? 'das Gewicht'
            : 'die Energie'}{' '}
        gleich bleibt. Angaben für das ganze Rezept ({formatAmount(original.amount)}).
      </p>
      <input
        type="search"
        placeholder="Andere Zutat suchen …"
        aria-label="Zutat suchen"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="pick-list">
        {current !== original.ingredientId && (
          <li>
            <button type="button" className="pick" onClick={() => onPick(original.ingredientId)}>
              <span className="pick__name">Zurück zu {from?.name}</span>
              <span className="pick__meta">{original.amount} g</span>
            </button>
          </li>
        )}
        {others.map((o) => (
          <li key={o.ingredient.id}>
            <button
              type="button"
              className="pick"
              onClick={() => onPick(o.ingredient.id)}
              aria-current={o.ingredient.id === current}
            >
              <span className="pick__name">{o.ingredient.name}</span>
              <span className="pick__meta">
                {formatAmount(o.amount, o.ingredient)}
                {o.note ? ` · ${o.note}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function PlanDialog({
  recipe,
  onClose,
  onPlan,
}: {
  recipe: Recipe;
  onClose: () => void;
  onPlan: (weekStart: string, day: number, slot: Slot) => void;
}) {
  const plans = useStore((s) => s.plans);
  const catalog = useCatalog();
  const catalogName = (rid: string) => catalog.recipes.get(rid)?.name ?? rid;
  const thisWeek = mondayOf(todayIso());
  const upcoming = [0, 1, 2, 3].map((n) => addDays(thisWeek, 7 * n));
  const weeks = [...new Set([...upcoming, ...Object.keys(plans).filter((w) => w >= thisWeek)])].sort();
  const [week, setWeek] = useState(weeks[0] ?? '');
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<Slot>(defaultSlot(recipe));
  const occupied = plans[week]?.days[day]?.[slot];
  return (
    <Dialog
      open
      title="Einplanen"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn--primary" disabled={!week} onClick={() => onPlan(week, day, slot)}>
          {occupied ? 'Ersetzen' : 'Einplanen'}
        </button>
      }
    >
      <div className="form-grid">
        <label>
          Woche
          <select value={week} onChange={(e) => setWeek(e.target.value)}>
            {weeks.map((w) => (
              <option key={w} value={w}>
                ab {w.split('-').reverse().join('.')}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tag
          <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mahlzeit
          <select value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
            {SLOTS.map((s) => (
              <option key={s} value={s}>
                {SLOT_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {occupied && <p className="muted small">Dort ist bereits „{catalogName(occupied.recipeId)}“ eingeplant.</p>}
    </Dialog>
  );
}

/** 5,5 → „5½“ */
function halves(n: number): string {
  const whole = Math.floor(n);
  return n - whole >= 0.5 ? `${whole || ''}½` : String(whole);
}

/**
 * Teller anrichten: Wie viel vom fertigen Gericht bekommt jede Person? Ohne Waage als Faustregel in Kellen,
 * mit gewogenem Gericht in Gramm. Im Plan wird das Gewicht an der Mahlzeit gespeichert.
 */
function PlateBox({
  result,
  names,
  cookedWeight,
  potWeight,
  onWeigh,
}: {
  result: EntryResult;
  names: Map<string, string>;
  cookedWeight?: number;
  potWeight?: number;
  onWeigh?: (patch: { cookedWeight?: number; potWeight?: number }) => void;
}) {
  // Außerhalb des Plans nur vorübergehend (nicht gespeichert)
  const [local, setLocal] = useState<{ cookedWeight?: number; potWeight?: number }>({});
  const weights = onWeigh ? { cookedWeight, potWeight } : local;
  const set = (patch: { cookedWeight?: number; potWeight?: number }) =>
    onWeigh ? onWeigh(patch) : setLocal((l) => ({ ...l, ...patch }));
  const net = weights.cookedWeight ? weights.cookedWeight - (weights.potWeight ?? 0) : undefined;
  const guide = plateGuide(result, net && net > 0 ? net : undefined);

  return (
    <section className="card plate-box" aria-labelledby="teller">
      <h2 id="teller">Teller anrichten</h2>
      <p className="plate-box__rule">
        Von 10 gleich großen Kellen bekommt{' '}
        {guide.map((g, i) => (
          <span key={g.personId}>
            {i > 0 && (i === guide.length - 1 ? ' und ' : ', ')}
            {names.get(g.personId)} <strong>{halves(g.ladles)}</strong>
          </span>
        ))}
        .
      </p>
      <div className="plate-box__weigh">
        <Field label="Fertiges Gericht gewogen">
          {(id) => (
            <NumberInput
              id={id}
              value={weights.cookedWeight}
              min={0}
              unit="g"
              placeholder="z. B. 1450"
              onChange={(v) => set({ cookedWeight: v || undefined })}
              onClear={() => set({ cookedWeight: undefined })}
            />
          )}
        </Field>
        <Field label="davon Topf/Schüssel" hint="leer gewogen; leer lassen, wenn die Waage tariert war">
          {(id) => (
            <NumberInput
              id={id}
              value={weights.potWeight}
              min={0}
              unit="g"
              placeholder="optional"
              onChange={(v) => set({ potWeight: v || undefined })}
              onClear={() => set({ potWeight: undefined })}
            />
          )}
        </Field>
      </div>
      {net !== undefined && net <= 0 && (
        <p className="callout callout--warn">Der Topf wiegt mehr als das Gericht – bitte Gewichte prüfen.</p>
      )}
      <table className="plate-box__table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col" className="num">
              Anteil
            </th>
            {guide[0]?.grams !== undefined && (
              <th scope="col" className="num">
                auf den Teller
              </th>
            )}
            <th scope="col" className="num">
              kcal
            </th>
          </tr>
        </thead>
        <tbody>
          {guide.map((g) => (
            <tr key={g.personId}>
              <th scope="row">{names.get(g.personId)}</th>
              <td className="num">{Math.round(g.share * 100)} %</td>
              {g.grams !== undefined && (
                <td className="num">
                  <strong>{formatNumber(g.grams)} g</strong>
                </td>
              )}
              <td className="num">{formatNumber(g.kcal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Die Anteile richten sich nach dem Kalorienbedarf und gelten für jedes Gericht des Tages. Im Wochenplan wird
        genau so gerechnet.
      </p>
    </section>
  );
}
