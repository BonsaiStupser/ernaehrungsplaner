import { useMemo, useState } from 'react';
import { MacroLine, NutrientTable } from '../components/NutrientTable';
import { Dialog, Empty } from '../components/ui';
import { WEEKDAYS, addDays, formatShort, mondayOf, todayIso, weekLabel } from '../lib/dates';
import { formatAmount } from '../lib/format';
import { buildPrepPlan, type PrepVerdict } from '../lib/mealprep';
import { formatNumber } from '../lib/nutrition';
import { autoFill, canMove, fitsSlot, suggestionsFor } from '../lib/planner';
import { SLOT_LABEL, type DayResult } from '../lib/portions';
import { rateNutrient, type PersonTargets } from '../lib/targets';
import { href, navigate } from '../router';
import { usePlannerContext, useRecipes, useWeekResult } from '../state/hooks';
import { useStore } from '../state/store';
import { NUTRIENT_KEYS, SLOTS, type Nutrients, type PlanEntry, type Slot } from '../types';

interface Target {
  day: number;
  slot: Slot;
}

export function WeekView({ weekStart }: { weekStart: string }) {
  const { plan, week, catalog } = useWeekResult(weekStart);
  const persons = useStore((s) => s.persons);
  const seed = useStore((s) => s.seed);
  const plans = useStore((s) => s.plans);
  const shopping = useStore((s) => s.shopping);
  const fillSlots = useStore((s) => s.fillSlots);
  const { setPlan, setEntry, patchEntry, moveEntry, copyWeek, reseed, consume, addToPantry, setFillSlots } =
    useStore.getState();
  const ctx = usePlannerContext(weekStart);
  const [picking, setPicking] = useState<Target | null>(null);
  const [editing, setEditing] = useState<Target | null>(null);
  const today = todayIso();

  const prep = useMemo(() => buildPrepPlan(plan, week, catalog, shopping), [plan, week, catalog, shopping]);
  const prepMark = (day: number, slot: Slot) => {
    const e = prep.entries.find((x) => x.dayIndex === day && x.slot === slot);
    return e && (PREP_MARK[e.verdict] ?? (e.evening ? 'am Vorabend' : undefined));
  };

  const filled = plan.days.reduce((n, d) => n + SLOTS.filter((s) => d[s]).length, 0);
  const fillable = plan.days.some((d) => fillSlots.some((s) => !d[s]));
  const nextWeek = addDays(weekStart, 7);

  const fill = (overwrite: boolean) => {
    if (overwrite && !confirm('Alle nicht gesperrten Mahlzeiten dieser Woche neu vorschlagen lassen?')) return;
    const s = overwrite ? reseed() : seed;
    setPlan(autoFill(plan, ctx, s, overwrite, fillSlots));
  };

  const clear = () => {
    if (!confirm('Alle nicht gesperrten Mahlzeiten dieser Woche entfernen?')) return;
    setPlan({
      ...plan,
      days: plan.days.map((d) => Object.fromEntries(Object.entries(d).filter(([, e]) => e?.locked))),
    });
  };

  const copy = () => {
    const target = plans[nextWeek];
    const hasContent = target?.days.some((d) => Object.keys(d).length);
    if (hasContent && !confirm(`Die Woche ${weekLabel(nextWeek)} ist schon geplant. Überschreiben?`)) return;
    copyWeek(weekStart, nextWeek);
    navigate(href('woche', nextWeek));
  };

  const toggleCooked = (day: number, slot: Slot, entry: PlanEntry) => {
    const lines =
      week.days[day].entries
        .find((e) => e.slot === slot)
        ?.lines.map((l) => ({ ingredientId: l.ingredientId, amount: l.amount })) ?? [];
    if (!entry.cooked) consume(lines);
    else addToPantry(lines);
    patchEntry(weekStart, day, slot, { cooked: !entry.cooked });
  };

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Wochenplan</h1>
          <nav className="week-nav" aria-label="Woche wechseln">
            <a className="btn btn--icon" href={href('woche', addDays(weekStart, -7))} aria-label="Vorherige Woche">
              ‹
            </a>
            <span className="week-nav__label" aria-live="polite">
              {weekLabel(weekStart)}
            </span>
            <a className="btn btn--icon" href={href('woche', nextWeek)} aria-label="Nächste Woche">
              ›
            </a>
            {mondayOf(today) !== weekStart && (
              <a className="btn btn--ghost btn--small" href={href('woche', mondayOf(today))}>
                Diese Woche
              </a>
            )}
          </nav>
        </div>
        <div className="toolbar">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => fill(false)}
            disabled={!fillable}
            title={`Plant ${fillSlots.map((s) => SLOT_LABEL[s]).join(', ') || 'nichts'} – unter „Mehr“ änderbar`}
          >
            Automatisch füllen
          </button>
          <button type="button" className="btn" onClick={() => fill(true)} disabled={!fillSlots.length}>
            Neu vorschlagen
          </button>
          <details className="menu">
            <summary className="btn">Mehr</summary>
            <div className="menu__list">
              <fieldset className="menu__group">
                <legend>Automatisch planen</legend>
                {SLOTS.map((s) => (
                  <label key={s} className="check">
                    <input
                      type="checkbox"
                      checked={fillSlots.includes(s)}
                      onChange={() =>
                        setFillSlots(
                          fillSlots.includes(s)
                            ? fillSlots.filter((x) => x !== s)
                            : SLOTS.filter((x) => x === s || fillSlots.includes(x)),
                        )
                      }
                    />{' '}
                    {SLOT_LABEL[s]}
                  </label>
                ))}
              </fieldset>
              <button type="button" onClick={copy} disabled={!filled}>
                In nächste Woche kopieren
              </button>
              <button type="button" onClick={clear} disabled={!filled}>
                Woche leeren
              </button>
            </div>
          </details>
        </div>
      </header>

      <WeekTable
        weekStart={weekStart}
        today={today}
        days={plan.days}
        results={week.days}
        prepMark={prepMark}
        onPick={(day, slot) => setPicking({ day, slot })}
        onEdit={(day, slot) => setEditing({ day, slot })}
        onToggleLock={(day, slot) => patchEntry(weekStart, day, slot, { locked: !plan.days[day][slot]?.locked })}
        onToggleCooked={(day, slot) => toggleCooked(day, slot, plan.days[day][slot]!)}
        onMove={(from, to) => moveEntry(weekStart, from, to)}
      />

      <div className="week-notes">
        {persons.map((person) => {
          const targets = week.days[0]?.persons.find((p) => p.personId === person.id)?.targets;
          if (!targets) return null;
          return (
            <section key={person.id} className="card">
              <h2>Nährstoffe im Wochenschnitt · {person.name}</h2>
              {week.plannedDays[person.id] ? (
                <WeekNutrients values={week.average[person.id]} targets={targets} days={week.plannedDays[person.id]} />
              ) : (
                <Empty>Noch kein Tag mit Mittag- oder Abendessen geplant.</Empty>
              )}
            </section>
          );
        })}
      </div>

      {picking && (
        <PickDialog
          key={`${picking.day}-${picking.slot}`}
          target={picking}
          weekStart={weekStart}
          onClose={() => setPicking(null)}
          onPick={(recipeId) => {
            const prev = plan.days[picking.day][picking.slot];
            setEntry(weekStart, picking.day, picking.slot, {
              recipeId,
              locked: prev?.locked,
            });
            setPicking(null);
          }}
          ctx={ctx}
        />
      )}

      {editing && plan.days[editing.day][editing.slot] && (
        <EntryDialog
          target={editing}
          entry={plan.days[editing.day][editing.slot]!}
          weekStart={weekStart}
          onClose={() => setEditing(null)}
          onReplace={() => {
            setPicking(editing);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

/** Kurzfassung: Makros und nur die Nährstoffe außerhalb des Zielbereichs, alles Weitere aufklappbar. */
function WeekNutrients({ values, targets, days }: { values: Nutrients; targets: PersonTargets; days: number }) {
  const rated = NUTRIENT_KEYS.filter((k) => targets.nutrients[k]);
  const off = rated.filter((k) => {
    const status = rateNutrient(values[k], targets.nutrients[k]);
    return status === 'low' || status === 'high';
  });
  return (
    <>
      <p>
        <MacroLine n={values} goal={{ kcal: targets.kcal, protein: targets.protein }} />
      </p>
      <p className="muted small">
        Durchschnitt über {days} {days === 1 ? 'Tag' : 'Tage'} mit Mittag- oder Abendessen, inklusive fester Extras.{' '}
        {rated.length - off.length} von {rated.length} Nährstoffen liegen im Zielbereich
        {off.length ? ', außerhalb:' : '.'}
      </p>
      {off.length > 0 && <NutrientTable values={values} targets={targets.nutrients} only={off} compact />}
      <details className="week-nutrients__all">
        <summary>Alle Nährstoffe anzeigen</summary>
        <NutrientTable values={values} targets={targets.nutrients} compact />
      </details>
    </>
  );
}

const PREP_MARK: Partial<Record<PrepVerdict, string>> = {
  lohnt: 'vorkochen',
  teilweise: 'vorbereiten',
  vorabend: 'am Vorabend',
};

/** Die Woche als Raster: Tage nebeneinander, Mahlzeiten als Zeilen, Tagesbilanz je Person als Fußzeile. */
function WeekTable({
  weekStart,
  today,
  days,
  results,
  prepMark,
  onPick,
  onEdit,
  onToggleLock,
  onToggleCooked,
  onMove,
}: {
  weekStart: string;
  today: string;
  days: Partial<Record<Slot, PlanEntry>>[];
  results: DayResult[];
  prepMark: (day: number, slot: Slot) => string | undefined;
  onPick: (day: number, slot: Slot) => void;
  onEdit: (day: number, slot: Slot) => void;
  onToggleLock: (day: number, slot: Slot) => void;
  onToggleCooked: (day: number, slot: Slot) => void;
  onMove: (from: [number, Slot], to: [number, Slot]) => void;
}) {
  const persons = useStore((s) => s.persons);
  const recipes = useRecipes(true);
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  // Drag & Drop: Mahlzeiten tauschen (gesperrte und gekochte bleiben, Hauptgerichte nur auf Mittag/Abend)
  const [dragging, setDragging] = useState<[number, Slot] | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const movable = (e: PlanEntry | undefined) => !!e && !e.locked && !e.cooked;
  const canDrop = (day: number, slot: Slot) => !!dragging && canMove(days, dragging, [day, slot], byId);
  const todayClass = (i: number) => (addDays(weekStart, i) === today ? 'is-today' : undefined);

  return (
    <table className="week-table">
      <caption className="visually-hidden">Wochenplan {weekLabel(weekStart)}</caption>
      <thead>
        <tr>
          <td />
          {days.map((_, i) => (
            <th key={i} scope="col" className={todayClass(i)}>
              <span className="week-table__day">{WEEKDAYS[i]}</span>
              <span className="week-table__date">
                {formatShort(addDays(weekStart, i))}
                {todayClass(i) && <span className="pill">Heute</span>}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SLOTS.map((slot) => (
          <tr key={slot}>
            <th scope="row">{SLOT_LABEL[slot]}</th>
            {days.map((day, i) => {
              const entry = day[slot];
              const recipe = entry && byId.get(entry.recipeId);
              const what = `${WEEKDAYS[i]} ${SLOT_LABEL[slot]}`;
              const mark = entry && prepMark(i, slot);
              return (
                <td
                  key={i}
                  className={
                    [
                      todayClass(i),
                      entry?.cooked && 'meal--cooked',
                      dragging && canDrop(i, slot) && 'drop-target',
                      over === `${i}|${slot}` && 'drop-over',
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                  onDragOver={(e) => {
                    if (!canDrop(i, slot)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setOver(`${i}|${slot}`);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging && canDrop(i, slot)) onMove(dragging, [i, slot]);
                    setDragging(null);
                    setOver(null);
                  }}
                >
                  {entry ? (
                    <div
                      className={movable(entry) ? 'meal meal--draggable' : 'meal'}
                      draggable={movable(entry)}
                      title={movable(entry) ? 'Zum Tauschen auf eine andere Mahlzeit ziehen' : undefined}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `${i}|${slot}`);
                        setDragging([i, slot]);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                    >
                      <a
                        draggable={false}
                        className="meal__name"
                        href={`${href('rezepte', entry.recipeId)}?woche=${weekStart}&tag=${i}&slot=${slot}`}
                      >
                        {recipe?.name ?? 'Unbekanntes Rezept'}
                      </a>
                      {(entry.swaps?.length || entry.amounts || mark) && (
                        <span className="meal__notes">
                          {entry.swaps?.length ? <span>getauscht</span> : null}
                          {entry.amounts ? <span>Mengen angepasst</span> : null}
                          {mark && (
                            <a className="meal__prep" href={href('mealprep', weekStart)}>
                              {mark}
                            </a>
                          )}
                        </span>
                      )}
                      <span className="meal__actions">
                        <button
                          type="button"
                          className="btn btn--icon btn--small"
                          aria-pressed={!!entry.cooked}
                          onClick={() => onToggleCooked(i, slot)}
                          title={
                            entry.cooked
                              ? 'Als nicht gekocht markieren'
                              : 'Als gekocht markieren (bucht Zutaten aus dem Vorrat aus)'
                          }
                          aria-label={`${what} gekocht`}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          className="btn btn--icon btn--small"
                          aria-pressed={!!entry.locked}
                          onClick={() => onToggleLock(i, slot)}
                          title={entry.locked ? 'Entsperren' : 'Sperren – wird beim Neu-Vorschlagen nicht ersetzt'}
                          aria-label={`${what} sperren`}
                        >
                          {entry.locked ? '🔒' : '🔓'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--icon btn--small"
                          onClick={() => onEdit(i, slot)}
                          aria-label={`${what} bearbeiten`}
                        >
                          ⋯
                        </button>
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--dashed meal__add"
                      onClick={() => onPick(i, slot)}
                      aria-label={`${what} wählen`}
                    >
                      + wählen
                    </button>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        {persons.map((p) => (
          <tr key={p.id}>
            <th scope="row">{p.name}</th>
            {results.map((r, i) => {
              const pd = r.persons.find((x) => x.personId === p.id);
              if (!pd?.plannedSlots.length) return <td key={i} className={todayClass(i)} />;
              const diff = pd.nutrients.kcal - pd.goalKcal;
              const off = Math.abs(diff) > pd.goalKcal * 0.1;
              const hasSnack = !!days[i].snack;
              return (
                <td
                  key={i}
                  className={[todayClass(i), off && 'warn'].filter(Boolean).join(' ') || undefined}
                  title={[
                    `${formatNumber(pd.nutrients.fat)} g Fett, ${formatNumber(pd.nutrients.carbs)} g Kohlenhydrate`,
                    persons.length > 1 && `${Math.round(pd.share * 100)} % von jedem Gericht`,
                    pd.limited && 'Telleranteil begrenzt – Bedarf sehr unterschiedlich',
                    diff < -pd.goalKcal * 0.1 && !hasSnack && 'Tipp: Snack ergänzen',
                  ]
                    .filter(Boolean)
                    .join(' – ')}
                >
                  <span className="day-total">
                    <span>
                      <strong>{formatNumber(pd.nutrients.kcal)}</strong>/{formatNumber(pd.goalKcal)} kcal
                    </span>
                    <span>
                      <strong>{formatNumber(pd.nutrients.protein)}</strong>/{formatNumber(pd.goalProtein)} g Protein
                    </span>
                    {off && (
                      <span className="day-total__diff">
                        {diff > 0 ? '+' : '−'}
                        {formatNumber(Math.abs(diff))} kcal{diff < 0 && !hasSnack ? ' · Snack?' : ''}
                      </span>
                    )}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tfoot>
    </table>
  );
}

function PickDialog({
  target,
  weekStart,
  onClose,
  onPick,
  ctx,
}: {
  target: Target;
  weekStart: string;
  onClose: () => void;
  onPick: (recipeId: string) => void;
  ctx: ReturnType<typeof usePlannerContext>;
}) {
  const { plan } = useWeekResult(weekStart);
  const seed = useStore((s) => s.seed);
  const recipes = useRecipes();
  const [query, setQuery] = useState('');
  const [allTypes, setAllTypes] = useState(false);

  const suggestions = useMemo(
    () => suggestionsFor(plan, target.day, target.slot, ctx, 6, seed),
    [plan, target, ctx, seed],
  );
  const q = query.trim().toLowerCase();
  const results = recipes
    .filter(
      (r) =>
        (allTypes || fitsSlot(r, target.slot)) &&
        (!q || r.name.toLowerCase().includes(q) || r.tags.some((t) => t.includes(q))),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));

  return (
    <Dialog open title={`${SLOT_LABEL[target.slot]} am ${WEEKDAYS[target.day]}`} onClose={onClose} wide>
      {!q && (
        <section>
          <h3>Vorschläge</h3>
          <ul className="pick-list">
            {suggestions.map((s) => (
              <li key={s.recipe.id}>
                <button type="button" className="pick" onClick={() => onPick(s.recipe.id)}>
                  <span className="pick__name">{s.recipe.name}</span>
                  <span className="pick__meta">
                    {s.recipe.prepMinutes + s.recipe.cookMinutes} min
                    {s.reasons.length ? ` · ${s.reasons.join(' · ')}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Alle Rezepte</h3>
        <div className="filters">
          <input
            type="search"
            placeholder="Rezept oder Stichwort suchen …"
            aria-label="Rezept suchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <label className="check">
            <input type="checkbox" checked={allTypes} onChange={(e) => setAllTypes(e.target.checked)} /> alle
            Mahlzeitarten
          </label>
        </div>
        {results.length ? (
          <ul className="pick-list pick-list--compact">
            {results.map((r) => (
              <li key={r.id}>
                <button type="button" className="pick" onClick={() => onPick(r.id)}>
                  <span className="pick__name">{r.name}</span>
                  <span className="pick__meta">{r.prepMinutes + r.cookMinutes} min</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Kein passendes Rezept.</Empty>
        )}
      </section>
    </Dialog>
  );
}

function EntryDialog({
  target,
  entry,
  weekStart,
  onClose,
  onReplace,
}: {
  target: Target;
  entry: PlanEntry;
  weekStart: string;
  onClose: () => void;
  onReplace: () => void;
}) {
  const { patchEntry, setEntry } = useStore.getState();
  const { catalog } = useWeekResult(weekStart);
  const recipe = catalog.recipes.get(entry.recipeId);

  return (
    <Dialog
      open
      title={recipe?.name ?? 'Mahlzeit'}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => {
              setEntry(weekStart, target.day, target.slot, null);
              onClose();
            }}
          >
            Entfernen
          </button>
          <button type="button" className="btn" onClick={onReplace}>
            Anderes Rezept
          </button>
          <a
            className="btn btn--primary"
            href={`${href('rezepte', entry.recipeId)}?woche=${weekStart}&tag=${target.day}&slot=${target.slot}`}
          >
            Rezept &amp; Zutaten tauschen
          </a>
        </>
      }
    >
      <p className="muted">
        {WEEKDAYS[target.day]}, {SLOT_LABEL[target.slot]}
      </p>
      {entry.swaps?.length ? (
        <p>
          Getauscht:{' '}
          {entry.swaps
            .map((s) => `${catalog.ingredients.get(s.from)?.name} → ${catalog.ingredients.get(s.to)?.name}`)
            .join(', ')}{' '}
          <button
            type="button"
            className="link"
            onClick={() =>
              patchEntry(weekStart, target.day, target.slot, {
                swaps: undefined,
              })
            }
          >
            zurücksetzen
          </button>
        </p>
      ) : null}
      {entry.amounts ? (
        <p>
          Mengen angepasst:{' '}
          {Object.entries(entry.amounts)
            .map(([id, amount]) => `${catalog.ingredients.get(id)?.name ?? id} ${formatAmount(amount)}`)
            .join(', ')}{' '}
          <button
            type="button"
            className="link"
            onClick={() => patchEntry(weekStart, target.day, target.slot, { amounts: undefined })}
          >
            zurücksetzen
          </button>
        </p>
      ) : null}
    </Dialog>
  );
}
