import { useMemo } from 'react';
import { Empty } from '../components/ui';
import { WEEKDAYS, addDays, formatLong, weekLabel } from '../lib/dates';
import { formatAmount, formatDuration } from '../lib/format';
import {
  buildPrepPlan,
  sessionOffsets,
  type ComponentKind,
  type PrepEntry,
  type PrepPlan,
  type PrepUse,
  type PrepVerdict,
  whenLabel,
} from '../lib/mealprep';
import { CATEGORY_LABEL } from '../lib/labels';
import { href } from '../router';
import { useWeekResult } from '../state/hooks';
import { useStore } from '../state/store';

const VERDICT: Record<PrepVerdict, { title: string; text: string }> = {
  lohnt: {
    title: 'Komplett vorkochen',
    text: 'Am Wochenende vorgekocht, an Werktagen nur mehrfach gegessen oder parallel zu anderen gekocht.',
  },
  teilweise: { title: 'Gemeinsam vorbereiten', text: 'Beilagen oder Gemüse, die mehrere Mahlzeiten brauchen.' },
  vorabend: { title: 'Am Vorabend ansetzen', text: 'Muss über Nacht quellen oder ziehen.' },
  bedingt: {
    title: 'Nur verschoben',
    text: 'Ließe sich vorkochen, verschiebt die Arbeit aber nur auf einen anderen Werktag.',
  },
  frisch: { title: 'Lieber frisch', text: 'Fisch oder Gerichte ohne Vorbereitungstag davor.' },
  unnoetig: {
    title: 'Nicht nötig',
    text: 'Frisch genauso schnell, Wochenende oder nur für diese eine Mahlzeit vorzubereiten.',
  },
};
const VERDICT_ORDER: PrepVerdict[] = ['lohnt', 'teilweise', 'vorabend', 'bedingt', 'frisch', 'unnoetig'];

const KIND: Record<ComponentKind, { title: string; suffix: string }> = {
  kochen: { title: 'Beilagen vorkochen', suffix: 'roh abwiegen und garen' },
  schneiden: { title: 'Gemüse waschen und schneiden', suffix: '' },
  waschen: { title: 'Salat waschen und trocken schleudern', suffix: '' },
};

const RATING: Record<Exclude<PrepPlan['rating'], 'leer'>, string> = {
  lohnt: 'Lohnt sich diese Woche',
  bedingt: 'Lohnt sich bedingt',
  kaum: 'Lohnt sich diese Woche kaum',
};

export function MealPrepView({ weekStart }: { weekStart: string }) {
  const { plan, week, catalog } = useWeekResult(weekStart);
  const settings = useStore((s) => s.shopping);
  const { setEntry, setShopping } = useStore.getState();
  const prep = useMemo(() => buildPrepPlan(plan, week, catalog, settings), [plan, week, catalog, settings]);
  const active = prep.sessions.filter((s) => s.dishes.length || s.components.length);
  const recipeLink = (u: PrepUse) =>
    `${href('rezepte', u.recipe.id)}?woche=${weekStart}&tag=${u.dayIndex}&slot=${u.slot}`;

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Meal Prep</h1>
          <nav className="week-nav" aria-label="Woche wechseln">
            <a className="btn btn--icon" href={href('mealprep', addDays(weekStart, -7))} aria-label="Vorherige Woche">
              ‹
            </a>
            <span className="week-nav__label" aria-live="polite">
              {weekLabel(weekStart)}
            </span>
            <a className="btn btn--icon" href={href('mealprep', addDays(weekStart, 7))} aria-label="Nächste Woche">
              ›
            </a>
          </nav>
        </div>
      </header>

      {prep.rating === 'leer' ? (
        <Empty>
          Für diese Woche ist noch nichts geplant. <a href={href('woche', weekStart)}>Zum Wochenplan</a>
        </Empty>
      ) : (
        <>
          <section className={`prep-verdict prep-verdict--${prep.rating}`} aria-labelledby="prep-urteil">
            <div>
              <h2 id="prep-urteil">{RATING[prep.rating]}</h2>
              <p>{verdictText(prep)}</p>
            </div>
            <dl className="leaders">
              <div>
                <dt>Kochzeit Mo–Fr ohne Vorbereitung</dt>
                <dd>{formatDuration(prep.weekdayMinutes)}</dd>
              </div>
              <div>
                <dt>davon gespart</dt>
                <dd>− {formatDuration(prep.weekdaySaved)}</dd>
              </div>
              {active
                .filter((s) => !isWeekend(s.dayOffset))
                .map((s) => (
                  <div key={s.dayOffset}>
                    <dt>Vorbereiten am {dayName(weekStart, s.dayOffset)}</dt>
                    <dd>+ {formatDuration(s.minutes)}</dd>
                  </div>
                ))}
              <div className="leaders__key">
                <dt>Kochzeit Mo–Fr mit Vorbereitung</dt>
                <dd>{formatDuration(prep.weekdayMinutes - prep.weekdayRelief)}</dd>
              </div>
              {active
                .filter((s) => isWeekend(s.dayOffset))
                .map((s) => (
                  <div key={s.dayOffset}>
                    <dt>dafür am {dayName(weekStart, s.dayOffset)}</dt>
                    <dd>{formatDuration(s.minutes)}</dd>
                  </div>
                ))}
            </dl>
          </section>

          {settings.freshTripEnabled && !isWeekend(settings.freshTripDay) && (
            <label className="check prep-option">
              <input
                type="checkbox"
                checked={!!settings.prepLateWeekEarly}
                onChange={(e) => setShopping({ prepLateWeekEarly: e.target.checked })}
              />{' '}
              Ende der Woche kaum Zeit: Gerichte für die Tage nach dem Frischeinkauf schon am{' '}
              {dayName(weekStart, sessionOffsets(settings)[0])} vorkochen und einfrieren, wo nötig
            </label>
          )}

          {active.length > 0 && (
            <div className="prep-sessions">
              {active.map((s) => (
                <section key={s.dayOffset} className="card prep-session" aria-labelledby={`session-${s.dayOffset}`}>
                  <header className="trip__header">
                    <div>
                      <h2 id={`session-${s.dayOffset}`}>{formatLong(addDays(weekStart, s.dayOffset))}</h2>
                      <p className="muted small">
                        {s.trip === 'frisch'
                          ? 'nach dem Frischeinkauf'
                          : s.dayOffset === settings.mainTripDay
                            ? 'nach dem Haupteinkauf'
                            : `mit dem Einkauf vom ${dayName(weekStart, settings.mainTripDay)}`}
                      </p>
                    </div>
                    <p className="trip__total">ca. {formatDuration(s.minutes)}</p>
                  </header>

                  {s.dishes.length > 0 && (
                    <div className="shop-group">
                      <h3>Komplett vorkochen</h3>
                      <ul className="prep-list">
                        {s.dishes.map((d) => (
                          <li key={`${d.recipe.id}-${d.freeze}`}>
                            <a href={recipeLink(d.uses[0])}>{d.recipe.name}</a>
                            <span className="prep-list__meta">
                              {d.portions} {d.portions === 1 ? 'Portion' : 'Portionen'} für{' '}
                              {d.uses.map(whenLabel).join(', ')}
                              {d.freeze && ' · einfrieren'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(['kochen', 'schneiden', 'waschen'] as const).map((kind) => {
                    const comps = s.components.filter((c) => c.kind === kind);
                    if (!comps.length) return null;
                    return (
                      <div key={kind} className="shop-group">
                        <h3>{KIND[kind].title}</h3>
                        <ul className="prep-list">
                          {comps.map((c) => {
                            const ing = catalog.ingredients.get(c.ingredientId);
                            return (
                              <li key={c.ingredientId}>
                                <span>
                                  <strong>{ing?.name ?? c.ingredientId}</strong> {formatAmount(c.amount, ing)}
                                  {KIND[kind].suffix && <span className="muted"> – {KIND[kind].suffix}</span>}
                                </span>
                                <span className="prep-list__meta">
                                  für {[...new Set(c.uses.map(whenLabel))].join(', ')}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          )}

          {prep.evenings.length > 0 && (
            <section className="card" aria-labelledby="prep-vorabend">
              <h2 id="prep-vorabend">Am Vorabend</h2>
              <ul className="prep-list">
                {prep.evenings.map((e) => (
                  <li key={`${e.dayIndex}-${e.slot}`}>
                    <span>
                      <strong>{eveningName(e.dayIndex)}:</strong> <a href={recipeLink(e)}>{e.recipe.name}</a>
                    </span>
                    <span className="prep-list__meta">
                      für {whenLabel(e)} · {e.evening}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {prep.doubles.length > 0 && (
            <section className="card" aria-labelledby="prep-doppelt">
              <h2 id="prep-doppelt">Doppelt kochen?</h2>
              <p className="muted small">
                Ein Gericht in doppelter Menge zu kochen und zweimal zu essen, spart am meisten: gekocht wird nur
                einmal. Diese Mahlzeiten ließen sich so ersetzen.
              </p>
              <ul className="prep-list">
                {prep.doubles.map((d) => {
                  const otherSource =
                    d.recipe.category && d.target.recipe.category && d.recipe.category !== d.target.recipe.category;
                  return (
                    <li key={`${d.target.dayIndex}-${d.target.slot}`} className="prep-double">
                      <span>
                        <strong>{d.recipe.name}</strong> ({whenLabel(d.source)}) doppelt kochen und am{' '}
                        {whenLabel(d.target)} statt „{d.target.recipe.name}“ essen
                        {d.freeze && ', die zweite Portion einfrieren'}.
                        <span className="prep-list__meta">
                          {' '}
                          Spart dort {formatDuration(d.saves)}
                          {otherSource &&
                            ` · Proteinquelle wechselt von ${CATEGORY_LABEL[d.target.recipe.category!]} zu ${CATEGORY_LABEL[d.recipe.category!]}`}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => setEntry(weekStart, d.target.dayIndex, d.target.slot, { recipeId: d.recipe.id })}
                      >
                        Einplanen
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="card" aria-labelledby="prep-mahlzeiten">
            <h2 id="prep-mahlzeiten">Alle Mahlzeiten der Woche</h2>
            <table className="prep-table">
              <thead>
                <tr>
                  <th scope="col">Wann</th>
                  <th scope="col">Gericht</th>
                  <th scope="col">Einschätzung</th>
                  <th scope="col" className="num">
                    Zeit
                  </th>
                  <th scope="col" className="num">
                    Ersparnis
                  </th>
                </tr>
              </thead>
              {VERDICT_ORDER.map((v) => {
                const rows = prep.entries.filter((e) => e.verdict === v);
                if (!rows.length) return null;
                return (
                  <tbody key={v}>
                    <tr className="group-row">
                      <th scope="colgroup" colSpan={5}>
                        {VERDICT[v].title} ({rows.length}) <span className="muted small">– {VERDICT[v].text}</span>
                      </th>
                    </tr>
                    {rows.map((e) => (
                      <EntryRow key={`${e.dayIndex}-${e.slot}`} entry={e} href={recipeLink(e)} label={whenLabel(e)} />
                    ))}
                  </tbody>
                );
              })}
            </table>
          </section>

          <section className="card prep-storage" aria-labelledby="prep-aufbewahrung">
            <h2 id="prep-aufbewahrung">Aufbewahrung</h2>
            <ul>
              <li>
                Gekochtes rasch abkühlen lassen und spätestens nach zwei Stunden in den Kühlschrank stellen. Reis und
                andere Getreide besonders zügig, flach ausgebreitet.
              </li>
              <li>Portionsweise in verschlossene Dosen füllen; was eingefroren wird, mit Datum beschriften.</li>
              <li>
                Vorgekochtes innerhalb von drei Tagen essen und beim Aufwärmen richtig durcherhitzen. Eingefrorenes am
                Vorabend in den Kühlschrank stellen.
              </li>
              <li>
                Geschnittenes Gemüse mit einem Blatt Küchenpapier in der Dose lagern, Salat trocken; Dressings und
                Saucen getrennt aufbewahren.
              </li>
            </ul>
            <p className="muted small">
              Vorbereitet wird an den Einkaufstagen, die du in der Einkaufsliste einstellst. Gerichte werden dem letzten
              Einkaufstag davor zugeordnet. Die Zeiten sind Schätzungen: Garzeiten laufen parallel, die Handarbeit
              nacheinander.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

function EntryRow({ entry: e, href: link, label }: { entry: PrepEntry; href: string; label: string }) {
  return (
    <tr>
      <td className="prep-table__when">{label}</td>
      <th scope="row">
        <a href={link}>{e.recipe.name}</a>
      </th>
      <td>
        {e.reason}
        {e.alternatives.length > 0 && (
          <span className="prep-table__alt">
            Vorkochbar wäre z. B.{' '}
            {e.alternatives.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ' oder '}
                <a href={href('rezepte', r.id)}>{r.name}</a>
              </span>
            ))}
            .
          </span>
        )}
      </td>
      <td className="num">{formatDuration(e.totalMinutes)}</td>
      <td className="num">{e.savedMinutes ? formatDuration(e.savedMinutes) : '–'}</td>
    </tr>
  );
}

/** Abend vor dem Esstag: „Sonntagabend“ für Montag */
const eveningName = (dayIndex: number) => `${WEEKDAYS[(dayIndex + 6) % 7]}abend`;
const isWeekend = (dayOffset: number) => dayOffset < 0 || dayOffset >= 5;
const dayName = (weekStart: string, dayOffset: number) => formatLong(addDays(weekStart, dayOffset)).split(',')[0];

function verdictText(p: PrepPlan): string {
  const relief = formatDuration(p.weekdayRelief);
  const weekend = p.weekendSessionMinutes
    ? ` Dafür planst du am Wochenende etwa ${formatDuration(p.weekendSessionMinutes)} zum Vorkochen ein.`
    : '';
  const doubles = p.doubles.length ? ' Noch mehr bringt es, Gerichte doppelt zu kochen – Vorschläge siehe unten.' : '';
  if (p.rating === 'kaum')
    return `Unter der Woche wirst du kaum entlastet: Die Gerichte sind schnell gemacht, enthalten Fisch oder lassen sich nicht vorkochen.${doubles}`;
  if (p.rating === 'lohnt')
    return `Unter der Woche stehst du ${relief} weniger in der Küche; am Esstag wird nur noch aufgewärmt oder angerichtet.${weekend}${doubles}`;
  return `Unter der Woche stehst du ${relief} weniger in der Küche – eine kleine Entlastung.${weekend}${doubles}`;
}
