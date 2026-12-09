import { type HTMLAttributes, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MacroCheck, MacroLine, NutrientTable } from '../components/NutrientTable';
import { Dialog, Empty, Fold, PageHeader, Tabs } from '../components/ui';
import { useLongPressDrag } from '../components/useLongPressDrag';
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, formatShort, mondayOf, todayIso, weekLabel } from '../lib/dates';
import { formatAmount } from '../lib/format';
import { formatNumber } from '../lib/nutrition';
import { autoFill, canMove, fitsSlot, suggestionsFor } from '../lib/planner';
import { SLOT_LABEL, type DayResult, type PersonDay, type PersonPortion, sameShares } from '../lib/portions';
import { MACRO_KEYS, rateNutrient, type PersonTargets } from '../lib/targets';
import { href, navigate } from '../router';
import { PHONE_QUERY, useMediaQuery, usePlannerContext, useRecipes, useWeekResult } from '../state/hooks';
import { useStore } from '../state/store';
import { NUTRIENT_KEYS, SLOTS, type Nutrients, type PlanEntry, type Slot } from '../types';

interface Target {
  day: number;
  slot: Slot;
}

/** Auf dem Handy: ein Tag ausführlich oder die ganze Woche als Raster (Wahl bleibt im Browser gespeichert). */
type PhoneView = 'tag' | 'woche';
const PHONE_VIEW_KEY = 'ernaehrungsplaner-wochenansicht';

export function WeekView({ weekStart }: { weekStart: string }) {
  const { plan, week, catalog } = useWeekResult(weekStart);
  const persons = useStore((s) => s.persons);
  const seed = useStore((s) => s.seed);
  const plans = useStore((s) => s.plans);
  const fillSlots = useStore((s) => s.fillSlots);
  const { setPlan, setEntry, patchEntry, moveEntry, copyWeek, reseed, consume, addToPantry, setFillSlots } =
    useStore.getState();
  const ctx = usePlannerContext(weekStart);
  const [picking, setPicking] = useState<Target | null>(null);
  const [editing, setEditing] = useState<Target | null>(null);
  const today = todayIso();

  const filled = plan.days.reduce((n, d) => n + SLOTS.filter((s) => d[s]).length, 0);
  const fillable = plan.days.some((d) => fillSlots.some((s) => !d[s]));
  const nextWeek = addDays(weekStart, 7);

  const closeMenu = (e: React.MouseEvent) => e.currentTarget.closest('details')?.removeAttribute('open');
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

  const phone = useMediaQuery(PHONE_QUERY);
  const [phoneView, setPhoneView] = useState<PhoneView>(() =>
    localStorage.getItem(PHONE_VIEW_KEY) === 'woche' ? 'woche' : 'tag',
  );
  const choosePhoneView = (v: PhoneView) => {
    setPhoneView(v);
    localStorage.setItem(PHONE_VIEW_KEY, v);
  };
  const partial = [
    ...new Set(
      week.days
        .flatMap((d) => d.entries.flatMap((e) => e.lines))
        .map((l) => catalog.ingredients.get(l.ingredientId))
        .filter((i) => i?.partialNutrients)
        .map((i) => i!.name),
    ),
  ];
  const handlers: MealHandlers = {
    onPick: (day, slot) => setPicking({ day, slot }),
    onEdit: (day, slot) => setEditing({ day, slot }),
    onToggleLock: (day, slot) => patchEntry(weekStart, day, slot, { locked: !plan.days[day][slot]?.locked }),
    onToggleCooked: (day, slot) => toggleCooked(day, slot, plan.days[day][slot]!),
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
      <PageHeader
        title="Wochenplan"
        info={
          <p>
            „Vorschlagen“ füllt die freien {fillSlots.map((sl) => SLOT_LABEL[sl]).join(', ') || 'Mahlzeiten'} der Woche
            und achtet auf Abwechslung: kein Gericht doppelt, nicht dasselbe wie in den letzten Wochen, genug Fisch und
            Vegetarisches. Gesperrte (🔒) und gekochte (✓) Mahlzeiten bleiben immer stehen; gekocht bucht die Zutaten
            aus dem Vorrat aus.
          </p>
        }
        actions={
          <div className="btn-row btn-row--main">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => fill(false)}
              disabled={!fillable}
              title={`Plant freie ${fillSlots.map((s) => SLOT_LABEL[s]).join(', ') || 'Mahlzeiten'} – unter ⋯ änderbar`}
            >
              Vorschlagen
            </button>
            <details className="menu">
              <summary className="btn btn--icon" aria-label="Weitere Aktionen">
                ⋯
              </summary>
              <div className="menu__list">
                <button
                  type="button"
                  onClick={(e) => {
                    closeMenu(e);
                    fill(true);
                  }}
                  disabled={!fillSlots.length}
                >
                  Alles neu vorschlagen
                </button>
                <fieldset className="menu__group">
                  <legend>Vorschlagen für</legend>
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
                <button
                  type="button"
                  onClick={(e) => {
                    closeMenu(e);
                    copy();
                  }}
                  disabled={!filled}
                >
                  In nächste Woche kopieren
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    closeMenu(e);
                    clear();
                  }}
                  disabled={!filled}
                >
                  Woche leeren
                </button>
              </div>
            </details>
          </div>
        }
      >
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
      </PageHeader>

      {phone && (
        <Tabs
          label="Ansicht"
          value={phoneView}
          onChange={choosePhoneView}
          options={[
            { value: 'tag', label: 'Tag' },
            { value: 'woche', label: 'Woche' },
          ]}
          fill
        />
      )}
      {phone && phoneView === 'woche' ? (
        <WeekGrid
          weekStart={weekStart}
          today={today}
          days={plan.days}
          onPick={handlers.onPick}
          onEdit={handlers.onEdit}
          onMove={(from, to) => moveEntry(weekStart, from, to)}
        />
      ) : phone ? (
        <WeekDays
          key={weekStart}
          weekStart={weekStart}
          today={today}
          days={plan.days}
          results={week.days}
          {...handlers}
        />
      ) : (
        <WeekTable
          weekStart={weekStart}
          today={today}
          days={plan.days}
          results={week.days}
          {...handlers}
          onMove={(from, to) => moveEntry(weekStart, from, to)}
        />
      )}

      {partial.length > 0 && (
        <p className="callout callout--warn">
          Unvollständige Nährwerte (aus Open Food Facts ohne Vorlage): {partial.join(', ')}. Vitamine und Mineralstoffe
          dieser Zutaten fehlen im Wochenschnitt – unter „Zutaten“ ergänzen.
        </p>
      )}
      <section className="card fold-list" aria-labelledby="wochenschnitt">
        <h2 id="wochenschnitt" className="fold-list__title">
          Wochenschnitt
        </h2>
        {persons.map((person) => {
          const targets = week.days[0]?.persons.find((p) => p.personId === person.id)?.targets;
          if (!targets) return null;
          const days = week.plannedDays[person.id];
          const values = week.average[person.id];
          return (
            <Fold
              key={person.id}
              level={3}
              title={person.name}
              summary={
                days
                  ? `Ø ${formatNumber(values.kcal)}/${formatNumber(targets.kcal)} kcal · ${offTarget(values, targets).length} außerhalb`
                  : 'noch nichts geplant'
              }
            >
              {days ? (
                <WeekNutrients values={values} targets={targets} days={days} />
              ) : (
                <Empty>Noch kein Tag mit Mittag- oder Abendessen geplant.</Empty>
              )}
            </Fold>
          );
        })}
      </section>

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

/** Nährstoffe mit Referenzwert, die im Schnitt außerhalb des Zielbereichs liegen. */
function offTarget(values: Nutrients, targets: PersonTargets) {
  return NUTRIENT_KEYS.filter((k) => {
    const status = targets.nutrients[k] && rateNutrient(values[k], targets.nutrients[k]);
    return status === 'low' || status === 'high';
  });
}

/** Kurzfassung: Makros und nur die Nährstoffe außerhalb des Zielbereichs, alles Weitere aufklappbar. */
function WeekNutrients({ values, targets, days }: { values: Nutrients; targets: PersonTargets; days: number }) {
  const rated = NUTRIENT_KEYS.filter((k) => targets.nutrients[k]);
  const off = offTarget(values, targets);
  return (
    <>
      <p>
        <MacroLine n={values} goalKcal={targets.kcal} macros={targets.macros} />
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

/** Die Woche als Raster: Tage nebeneinander, Mahlzeiten als Zeilen, Tagesbilanz je Person als Fußzeile. */
function WeekTable({
  weekStart,
  today,
  days,
  results,
  onMove,
  ...handlers
}: MealHandlers & {
  weekStart: string;
  today: string;
  days: Partial<Record<Slot, PlanEntry>>[];
  results: DayResult[];
  onMove: (from: [number, Slot], to: [number, Slot]) => void;
}) {
  const persons = useStore((s) => s.persons);
  const byId = useRecipeMap();
  // Drag & Drop: Mahlzeiten tauschen (gesperrte und gekochte bleiben, Hauptgerichte nur auf Mittag/Abend)
  const [dragging, setDragging] = useState<[number, Slot] | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const movable = (e: PlanEntry | undefined) => !!e && !e.locked && !e.cooked;
  const canDrop = (day: number, slot: Slot) => !!dragging && canMove(days, dragging, [day, slot], byId);
  const todayClass = (i: number) => (addDays(weekStart, i) === today ? 'is-today' : undefined);

  // Alle Kästchen gleich hoch: Zeilen erst natürlich messen, dann auf die höchste setzen.
  // Nach jedem Rendern und bei Größenänderung (Fenster, Schrift geladen) neu.
  const tableRef = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const fit = () => {
      table.style.removeProperty('--meal-row');
      const rows = [...table.tBodies[0].rows].map((r) => r.getBoundingClientRect().height);
      table.style.setProperty('--meal-row', `${Math.ceil(Math.max(...rows))}px`);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(table);
    return () => observer.disconnect();
  });

  return (
    <table className="week-table" ref={tableRef}>
      <caption className="visually-hidden">Wochenplan {weekLabel(weekStart)}</caption>
      <thead>
        <tr>
          <td />
          {days.map((_, i) => (
            <th key={i} scope="col" className={todayClass(i)}>
              <span className="week-table__day">{WEEKDAYS[i]}</span>
              <span className="week-table__date">{formatShort(addDays(weekStart, i))}</span>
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
                  <MealContent
                    entry={entry}
                    name={recipe?.name}
                    weekStart={weekStart}
                    day={i}
                    slot={slot}
                    portions={results[i].entries.find((e) => e.slot === slot)?.portions}
                    compact
                    {...handlers}
                    drag={
                      movable(entry)
                        ? {
                            draggable: true,
                            title: 'Zum Tauschen auf eine andere Mahlzeit ziehen',
                            onDragStart: (e) => {
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', `${i}|${slot}`);
                              setDragging([i, slot]);
                            },
                            onDragEnd: () => {
                              setDragging(null);
                              setOver(null);
                            },
                          }
                        : undefined
                    }
                  />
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
              const off = Math.abs(pd.nutrients.kcal - pd.goalKcal) > pd.goalKcal * 0.1;
              return (
                <td
                  key={i}
                  className={[todayClass(i), off && 'warn'].filter(Boolean).join(' ') || undefined}
                  title={dayNotes(pd, !!days[i].snack).join(' – ') || undefined}
                >
                  <DayTotal pd={pd} hasSnack={!!days[i].snack} short />
                </td>
              );
            })}
          </tr>
        ))}
      </tfoot>
    </table>
  );
}

/** Kurze Spaltenköpfe fürs Handy-Raster */
const GRID_SLOT_LABEL: Record<Slot, string> = {
  fruehstueck: 'Früh',
  mittag: 'Mittag',
  abend: 'Abend',
  snack: 'Snack',
};

const slotKey = (day: number, slot: Slot) => `${day}|${slot}`;
const parseKey = (key: string): [number, Slot] => {
  const [day, slot] = key.split('|');
  return [Number(day), slot as Slot];
};

/**
 * Handy-Ansicht der ganzen Woche: Tage als Zeilen, Mahlzeiten als Spalten, nur die Rezeptnamen.
 * Gedrückt halten und ziehen verschiebt oder tauscht (Regeln wie am Desktop), Antippen öffnet das Menü der Mahlzeit.
 */
function WeekGrid({
  weekStart,
  today,
  days,
  onPick,
  onEdit,
  onMove,
}: Pick<MealHandlers, 'onPick' | 'onEdit'> & {
  weekStart: string;
  today: string;
  days: Partial<Record<Slot, PlanEntry>>[];
  onMove: (from: [number, Slot], to: [number, Slot]) => void;
}) {
  const byId = useRecipeMap();
  const canDrop = (from: string, to: string) => canMove(days, parseKey(from), parseKey(to), byId);
  const { dragging, over, handle, containerRef, ghostRef, onClickCapture } = useLongPressDrag({
    canDrop,
    onDrop: (from, to) => onMove(parseKey(from), parseKey(to)),
  });
  const draggedEntry = dragging ? days[parseKey(dragging)[0]][parseKey(dragging)[1]] : undefined;

  return (
    <div
      ref={containerRef}
      className={dragging ? 'week-grid is-dragging' : 'week-grid'}
      onClickCapture={onClickCapture}
    >
      <table className="week-grid__table">
        <caption className="visually-hidden">Wochenplan {weekLabel(weekStart)}</caption>
        <thead>
          <tr>
            <td />
            {SLOTS.map((slot) => (
              <th key={slot} scope="col" aria-label={SLOT_LABEL[slot]}>
                {GRID_SLOT_LABEL[slot]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day, i) => {
            const date = addDays(weekStart, i);
            return (
              <tr key={i} className={date === today ? 'is-today' : undefined}>
                <th scope="row" aria-label={`${WEEKDAYS[i]}, ${formatShort(date)}`}>
                  <span className="week-grid__day">{WEEKDAYS_SHORT[i]}</span>
                  <span className="week-grid__date">{Number(date.slice(8))}.</span>
                </th>
                {SLOTS.map((slot) => {
                  const key = slotKey(i, slot);
                  const entry = day[slot];
                  const what = `${WEEKDAYS[i]} ${SLOT_LABEL[slot]}`;
                  const movable = !!entry && !entry.locked && !entry.cooked;
                  return (
                    <td
                      key={slot}
                      data-drop={key}
                      className={
                        [
                          entry?.cooked && 'meal--cooked',
                          dragging === key && 'drag-source',
                          dragging && dragging !== key && canDrop(dragging, key) && 'drop-target',
                          over === key && 'drop-over',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                    >
                      {entry ? (
                        <button
                          type="button"
                          className="week-grid__meal"
                          onClick={() => onEdit(i, slot)}
                          aria-label={`${what}: ${byId.get(entry.recipeId)?.name ?? 'Unbekanntes Rezept'}${entry.cooked ? ', gekocht' : ''}${entry.locked ? ', gesperrt' : ''}${entry.swaps?.length ? ', Zutaten getauscht' : ''}${entry.amounts ? ', Mengen angepasst' : ''}`}
                          {...(movable ? handle(key) : {})}
                        >
                          <span className="week-grid__name">
                            {(entry.cooked || entry.locked || !!entry.swaps?.length || !!entry.amounts) && (
                              <span className="week-grid__marks" aria-hidden="true">
                                {entry.cooked && '✓'}
                                {entry.locked && '🔒'}
                                {!!entry.swaps?.length && '⇄'}
                                {entry.amounts && '±'}
                              </span>
                            )}
                            {byId.get(entry.recipeId)?.name ?? 'Unbekanntes Rezept'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="week-grid__add"
                          onClick={() => onPick(i, slot)}
                          aria-label={`${what} wählen`}
                        >
                          +
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small week-grid__hint">
        Gedrückt halten und ziehen verschiebt eine Mahlzeit oder tauscht sie. Antippen: entfernen, anderes Rezept wählen
        oder Rezept öffnen. ✓ gekocht, 🔒 gesperrt, ⇄ Zutaten getauscht, ± Mengen angepasst.
      </p>
      <div ref={ghostRef} className="drag-ghost" aria-hidden="true">
        {draggedEntry && byId.get(draggedEntry.recipeId)?.name}
      </div>
    </div>
  );
}

/** Alle Rezepte (auch ausgeblendete) nach ID. */
function useRecipeMap() {
  const recipes = useRecipes(true);
  return useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
}

interface MealHandlers {
  onPick: (day: number, slot: Slot) => void;
  onEdit: (day: number, slot: Slot) => void;
  onToggleLock: (day: number, slot: Slot) => void;
  onToggleCooked: (day: number, slot: Slot) => void;
}

/** Eine Mahlzeit im Plan: Name, Vermerke, Teller je Person und Aktionen (oder „+ wählen“). */
function MealContent({
  entry,
  name,
  weekStart,
  day,
  slot,
  portions,
  compact,
  drag,
  onPick,
  onEdit,
  onToggleLock,
  onToggleCooked,
}: MealHandlers & {
  entry: PlanEntry | undefined;
  name: string | undefined;
  weekStart: string;
  day: number;
  slot: Slot;
  portions: PersonPortion[] | undefined;
  /** Wochenraster: Teller nur als kcal-Zahlen (Namen im Tooltip) */
  compact?: boolean;
  drag?: HTMLAttributes<HTMLDivElement> & { draggable?: boolean };
}) {
  const persons = useStore((s) => s.persons);
  const nameOf = (id: string) => persons.find((x) => x.id === id)?.name ?? 'Person';
  const what = `${WEEKDAYS[day]} ${SLOT_LABEL[slot]}`;
  if (!entry)
    return (
      <button
        type="button"
        className="btn btn--dashed meal__add"
        onClick={() => onPick(day, slot)}
        aria-label={`${what} wählen`}
      >
        + wählen
      </button>
    );
  return (
    <div className={drag ? 'meal meal--draggable' : 'meal'} {...drag}>
      <a
        draggable={false}
        className="meal__name"
        href={`${href('rezepte', entry.recipeId)}?woche=${weekStart}&tag=${day}&slot=${slot}`}
      >
        {name ?? 'Unbekanntes Rezept'}
      </a>
      {portions && portions.length > 0 && (
        <span
          className="meal__plates"
          title={`Pro Teller: ${portions.map((pp) => `${nameOf(pp.personId)}: ${formatNumber(pp.nutrients.kcal)} kcal`).join(', ')}`}
        >
          {sameShares(portions) ? (
            <span>je {formatNumber(portions[0].nutrients.kcal)} kcal</span>
          ) : compact ? (
            <span>{portions.map((pp) => formatNumber(pp.nutrients.kcal)).join(' / ')} kcal</span>
          ) : (
            <span>
              {portions.map((pp) => `${nameOf(pp.personId)}: ${formatNumber(pp.nutrients.kcal)}`).join(' · ')} kcal
            </span>
          )}
        </span>
      )}
      {(entry.swaps?.length || entry.amounts) && (
        <span className="meal__notes">
          {entry.swaps?.length ? <span>getauscht</span> : null}
          {entry.amounts ? <span>Mengen angepasst</span> : null}
        </span>
      )}
      <span className="meal__actions">
        <button
          type="button"
          className="btn btn--icon btn--small"
          aria-pressed={!!entry.cooked}
          onClick={() => onToggleCooked(day, slot)}
          title={
            entry.cooked ? 'Als nicht gekocht markieren' : 'Als gekocht markieren (bucht Zutaten aus dem Vorrat aus)'
          }
          aria-label={`${what} gekocht`}
        >
          ✓
        </button>
        <button
          type="button"
          className="btn btn--icon btn--small"
          aria-pressed={!!entry.locked}
          onClick={() => onToggleLock(day, slot)}
          title={entry.locked ? 'Entsperren' : 'Sperren – bleibt bei „Alles neu vorschlagen“ stehen'}
          aria-label={`${what} sperren`}
        >
          {entry.locked ? '🔒' : '🔓'}
        </button>
        <button
          type="button"
          className="btn btn--icon btn--small"
          onClick={() => onEdit(day, slot)}
          aria-label={`${what} bearbeiten`}
        >
          ⋯
        </button>
      </span>
    </div>
  );
}

/** Hinweise zur Tagesbilanz einer Person (am Desktop als Tooltip, auf dem Handy sichtbar). */
function dayNotes(pd: PersonDay, hasSnack: boolean): string[] {
  const notes: string[] = [];
  if (pd.nutrients.kcal - pd.goalKcal < -pd.goalKcal * 0.1 && !hasSnack) notes.push('Tipp: Snack ergänzen');
  return notes;
}

/** Tagesbilanz: kcal gegen das Ziel, darunter Protein, Fett und KH mit Haken (erreicht) oder Pfeil. */
function DayTotal({ pd, hasSnack, short }: { pd: PersonDay; hasSnack: boolean; short?: boolean }) {
  const diff = pd.nutrients.kcal - pd.goalKcal;
  const off = Math.abs(diff) > pd.goalKcal * 0.1;
  return (
    <span className="day-total">
      <span>
        <strong>{formatNumber(pd.nutrients.kcal)}</strong>/{formatNumber(pd.goalKcal)} kcal
      </span>
      {off && (
        <span className="day-total__diff">
          {diff > 0 ? '+' : '−'}
          {formatNumber(Math.abs(diff))} kcal{diff < 0 && !hasSnack ? ' · Snack?' : ''}
        </span>
      )}
      <span className="day-total__macros">
        {MACRO_KEYS.map((k) => (
          <MacroCheck key={k} macro={k} value={pd.nutrients[k]} target={pd.targets.macros[k]} short={short} />
        ))}
      </span>
    </span>
  );
}

/**
 * Handy-Ansicht: ein Tag auf einmal. Oben die Wochentage zum Antippen (oder seitlich wischen),
 * darunter die vier Mahlzeiten und die Tagesbilanz je Person.
 */
function WeekDays({
  weekStart,
  today,
  days,
  results,
  ...handlers
}: MealHandlers & {
  weekStart: string;
  today: string;
  days: Partial<Record<Slot, PlanEntry>>[];
  results: DayResult[];
}) {
  const persons = useStore((s) => s.persons);
  const byId = useRecipeMap();
  const todayIndex = days.findIndex((_, i) => addDays(weekStart, i) === today);
  const [selected, setSelected] = useState(Math.max(0, todayIndex));
  const [touchX, setTouchX] = useState<number | null>(null);
  const day = days[selected];
  const result = results[selected];
  const go = (delta: number) => setSelected((d) => Math.min(days.length - 1, Math.max(0, d + delta)));

  return (
    <section
      className="week-days"
      aria-label={`Wochenplan ${weekLabel(weekStart)}`}
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
        setTouchX(null);
      }}
    >
      <div className="day-strip">
        {days.map((d, i) => {
          const count = SLOTS.filter((sl) => d[sl]).length;
          return (
            <button
              key={i}
              type="button"
              className={i === todayIndex ? 'day-strip__day is-today' : 'day-strip__day'}
              aria-pressed={i === selected}
              aria-label={`${WEEKDAYS[i]}, ${formatShort(addDays(weekStart, i))}, ${count} Mahlzeiten`}
              onClick={() => setSelected(i)}
            >
              <span className="day-strip__name">{WEEKDAYS_SHORT[i]}</span>
              <span className="day-strip__date">{Number(addDays(weekStart, i).slice(8))}.</span>
              <span className="day-strip__dots" aria-hidden="true">
                {'•'.repeat(count)}
              </span>
            </button>
          );
        })}
      </div>
      <h2 className="week-days__title">
        {WEEKDAYS[selected]}
        <span className="muted"> · {formatShort(addDays(weekStart, selected))}</span>
        {selected === todayIndex && <span className="pill">Heute</span>}
      </h2>
      <ul className="day-meals">
        {SLOTS.map((slot) => {
          const entry = day[slot];
          return (
            <li key={slot} className={entry?.cooked ? 'day-meal meal--cooked' : 'day-meal'}>
              <span className="day-meal__slot">{SLOT_LABEL[slot]}</span>
              <MealContent
                entry={entry}
                name={entry && byId.get(entry.recipeId)?.name}
                weekStart={weekStart}
                day={selected}
                slot={slot}
                portions={result.entries.find((e) => e.slot === slot)?.portions}
                {...handlers}
              />
            </li>
          );
        })}
      </ul>
      <div className="day-balance">
        {persons.map((p) => {
          const pd = result.persons.find((x) => x.personId === p.id);
          if (!pd?.plannedSlots.length) return null;
          const off = Math.abs(pd.nutrients.kcal - pd.goalKcal) > pd.goalKcal * 0.1;
          return (
            <div key={p.id} className={off ? 'day-balance__person warn' : 'day-balance__person'}>
              <strong className="day-balance__name">{p.name}</strong>
              <DayTotal pd={pd} hasSnack={!!day.snack} />
              {dayNotes(pd, !!day.snack).length > 0 && (
                <span className="day-balance__notes">{dayNotes(pd, !!day.snack).join(' · ')}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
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
  const { patchEntry, setEntry, moveEntry } = useStore.getState();
  const { catalog, plan } = useWeekResult(weekStart);
  const recipe = catalog.recipes.get(entry.recipeId);
  // Ziele zum Verschieben/Tauschen – dieselben Regeln wie beim Ziehen mit der Maus
  const from: [number, Slot] = [target.day, target.slot];
  const moveTargets = plan.days.flatMap((d, day) =>
    SLOTS.filter((slot) => canMove(plan.days, from, [day, slot], catalog.recipes)).map((slot) => ({
      key: `${day}|${slot}`,
      label: `${WEEKDAYS[day]}, ${SLOT_LABEL[slot]}${d[slot] ? ` – tauschen mit ${catalog.recipes.get(d[slot]!.recipeId)?.name ?? 'Rezept'}` : ''}`,
    })),
  );
  const [moveTo, setMoveTo] = useState('');

  return (
    <Dialog
      open
      title={recipe?.name ?? 'Mahlzeit'}
      onClose={onClose}
      footer={
        <div className="entry-actions">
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
            Rezept öffnen
          </a>
        </div>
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
      {moveTargets.length > 0 && (
        <div className="move-form">
          <label htmlFor="move-target">Verschieben oder tauschen</label>
          <div className="move-form__row">
            <select id="move-target" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value="">Tag und Mahlzeit wählen …</option>
              {moveTargets.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              disabled={!moveTo}
              onClick={() => {
                const [day, slot] = moveTo.split('|');
                moveEntry(weekStart, from, [Number(day), slot as Slot]);
                onClose();
              }}
            >
              Verschieben
            </button>
          </div>
        </div>
      )}
      {(entry.locked || entry.cooked) && (
        <p className="muted small">Gesperrte oder gekochte Mahlzeiten bleiben an ihrem Platz.</p>
      )}
    </Dialog>
  );
}
