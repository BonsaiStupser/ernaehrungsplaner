import { useMemo, useState } from 'react';
import { Empty, Fold, PageHeader } from '../components/ui';
import { formatAmount } from '../lib/format';
import { WEEKDAYS, WEEKDAYS_SHORT, addDays, formatLong, weekLabel } from '../lib/dates';
import { formatEuro } from '../lib/nutrition';
import { SLOT_LABEL } from '../lib/portions';
import {
  SHOP_ORDER,
  TRIP_TIME_LABEL,
  buildShopping,
  chosenPack,
  type ShoppingLine,
  type TripList,
} from '../lib/shopping';
import { href } from '../router';
import { useWeekResult } from '../state/hooks';
import { useStore } from '../state/store';
import type { PantryItem, TripTime } from '../types';

const TRIP_TITLE = { haupt: 'Haupteinkauf', frisch: 'Frischeinkauf' };
const TRIP_TEXT = {
  haupt: 'Alles Haltbare für die Woche plus Frisches für die ersten Tage.',
  frisch: 'Salat, Kräuter, Fisch & Co. für die zweite Wochenhälfte – damit nichts welkt oder verdirbt.',
};

function dayName(offset: number): string {
  return offset < 0 ? `${WEEKDAYS[offset + 7]} davor` : WEEKDAYS[offset];
}

export function ShoppingView({ weekStart }: { weekStart: string }) {
  const { plan, week, catalog } = useWeekResult(weekStart);
  const pantry = useStore((s) => s.pantry);
  const staplesMissing = useStore((s) => s.staplesMissing);
  const settings = useStore((s) => s.shopping);
  const checked = useStore((s) => s.checked);
  const { setShopping, toggleChecked, clearChecked, addToPantry, toggleStaple } = useStore.getState();
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () => buildShopping(plan, week, catalog, pantry, staplesMissing, settings),
    [plan, week, catalog, pantry, staplesMissing, settings],
  );
  const total = result.trips.reduce((a, t) => a + t.total.cost, 0);
  const missingPrices = result.trips.reduce((a, t) => a + t.total.missingPrices, 0);
  const tripSummary = [
    `${dayName(settings.mainTripDay)}`,
    settings.freshTripEnabled ? `${WEEKDAYS[settings.freshTripDay]}` : '',
  ]
    .filter(Boolean)
    .join(' + ');
  const planned = plan.days.some((d) => Object.keys(d).length);

  const checkKey = (line: ShoppingLine) => `${weekStart}|${line.key}`;

  const markBought = (trip: TripList) => {
    const bought = trip.lines.filter((l) => l.toBuy > 0);
    if (!confirm(`${bought.length} Posten als eingekauft in den Vorrat übernehmen?`)) return;
    const items: PantryItem[] = bought.map((l) => {
      const pack = chosenPack(l);
      const amount = pack ? pack.count * pack.packAmount : l.toBuy;
      return {
        ingredientId: l.ingredient.id,
        amount,
        expires: l.ingredient.shelfDays < 120 ? addDays(trip.date, l.ingredient.shelfDays) : undefined,
      };
    });
    addToPantry(items);
    if (trip.trip === 'haupt') for (const s of result.staples) toggleStaple(s.id);
    clearChecked(`${weekStart}|${trip.trip}`);
  };

  const asText = () => {
    const out: string[] = [`Einkauf ${weekLabel(weekStart)}`];
    for (const t of result.trips) {
      out.push('', `${TRIP_TITLE[t.trip]} (${dayName(t.dayOffset)}, ${TRIP_TIME_LABEL[t.time]})`);
      let cat = '';
      for (const l of t.lines.filter((x) => x.toBuy > 0)) {
        if (l.ingredient.shop !== cat) {
          cat = l.ingredient.shop;
          out.push(`– ${cat}`);
        }
        const p = chosenPack(l);
        out.push(
          `[ ] ${l.ingredient.name}: ${formatAmount(l.toBuy, l.ingredient)}${p ? ` (${p.count}× ${formatAmount(p.packAmount)})` : ''}`,
        );
      }
      if (t.trip === 'haupt') for (const s of result.staples) out.push(`[ ] ${s.name} (Grundvorrat)`);
    }
    return out.join('\n');
  };

  const copy = async () => {
    await navigator.clipboard.writeText(asText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="page">
      <PageHeader
        title="Einkaufsliste"
        info={
          <p>
            Haupteinkauf für alles Haltbare und Frisches der ersten Tage, Frischeinkauf für die zweite Wochenhälfte.
            Vorrat wird angerechnet, Grundvorrat (Salz, Öl …) nur, wenn er unter „Vorrat“ als leer markiert ist. Preise
            sind Richtwerte: je Zutat der günstigste übliche Preis.
          </p>
        }
        actions={
          <>
            <button type="button" className="btn" onClick={copy} disabled={!planned}>
              {copied ? 'Kopiert ✓' : 'Als Text kopieren'}
            </button>
            <button type="button" className="btn hide-phone" onClick={() => window.print()} disabled={!planned}>
              Drucken
            </button>
          </>
        }
      >
        <nav className="week-nav" aria-label="Woche wechseln">
          <a className="btn btn--icon" href={href('einkauf', addDays(weekStart, -7))} aria-label="Vorherige Woche">
            ‹
          </a>
          <span className="week-nav__label" aria-live="polite">
            {weekLabel(weekStart)}
          </span>
          <a className="btn btn--icon" href={href('einkauf', addDays(weekStart, 7))} aria-label="Nächste Woche">
            ›
          </a>
        </nav>
      </PageHeader>

      <Fold title="Einkaufstage" summary={tripSummary} className="card no-print" level={2}>
        <div className="form-grid">
          <label>
            Haupteinkauf
            <select value={settings.mainTripDay} onChange={(e) => setShopping({ mainTripDay: Number(e.target.value) })}>
              <option value={-2}>Samstag davor</option>
              {WEEKDAYS.slice(0, 3).map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <TimeSelect
            label="Uhrzeit Haupteinkauf"
            value={settings.mainTripTime}
            onChange={(mainTripTime) => setShopping({ mainTripTime })}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={settings.freshTripEnabled}
              onChange={(e) => setShopping({ freshTripEnabled: e.target.checked })}
            />{' '}
            Frischeinkauf zur Wochenmitte
          </label>
          {settings.freshTripEnabled && (
            <label>
              Frischeinkauf
              <select
                value={settings.freshTripDay}
                onChange={(e) => setShopping({ freshTripDay: Number(e.target.value) })}
              >
                {WEEKDAYS.slice(1, 6).map((d, i) => (
                  <option key={d} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}
          {settings.freshTripEnabled && (
            <TimeSelect
              label="Uhrzeit Frischeinkauf"
              value={settings.freshTripTime}
              onChange={(freshTripTime) => setShopping({ freshTripTime })}
            />
          )}
        </div>
        <p className="muted small">
          Sonntags sind die Läden zu. Eine Zutat kommt in den Frischeinkauf, wenn sie bis zu ihrem Kochtag sonst zu alt
          wäre. Mahlzeiten vor der Einkaufszeit zählen zum vorherigen Einkauf.
        </p>
      </Fold>

      {!planned ? (
        <Empty>
          Für diese Woche ist noch nichts geplant. <a href={href('woche', weekStart)}>Zum Wochenplan</a>
        </Empty>
      ) : (
        <>
          <p className="shop-total no-print">
            Woche gesamt ca. <strong>{formatEuro(total)}</strong>
            {missingPrices > 0 && <span className="muted small"> · {missingPrices} ohne Preis</span>}
          </p>

          <div className="trips">
            {result.trips.map((trip) => (
              <section
                key={trip.trip}
                className="card trip"
                aria-labelledby={`trip-${trip.trip}`}
                data-week={weekLabel(weekStart)}
              >
                <header className="trip__header">
                  <div>
                    <h2 id={`trip-${trip.trip}`}>{TRIP_TITLE[trip.trip]}</h2>
                    <p className="muted small">
                      {formatLong(trip.date)}, {TRIP_TIME_LABEL[trip.time]}
                      <span className="no-print"> · {TRIP_TEXT[trip.trip]}</span>
                    </p>
                  </div>
                  <p className="trip__total">{formatEuro(trip.total.cost)}</p>
                </header>
                {trip.lines.length === 0 && (trip.trip !== 'haupt' || !result.staples.length) ? (
                  <Empty>Nichts zu kaufen.</Empty>
                ) : (
                  <>
                    <div className="trip__groups">
                      {SHOP_ORDER.map((cat) => {
                        const lines = trip.lines.filter((l) => l.ingredient.shop === cat);
                        if (!lines.length) return null;
                        return (
                          <div key={cat} className="shop-group">
                            <h3>{cat}</h3>
                            <ul className="shop-list">
                              {lines.map((l) => (
                                <ShopItem
                                  key={l.key}
                                  line={l}
                                  checked={!!checked[checkKey(l)]}
                                  onToggle={() => toggleChecked(checkKey(l))}
                                  weekStart={weekStart}
                                  catalogName={(id) => catalog.recipes.get(id)?.name ?? id}
                                />
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                      {trip.trip === 'haupt' && result.staples.length > 0 && (
                        <div className="shop-group">
                          <h3>Grundvorrat auffüllen</h3>
                          <ul className="shop-list">
                            {result.staples.map((s) => (
                              <li key={s.id} className="shop-item">
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={!!checked[`${weekStart}|haupt|staple|${s.id}`]}
                                    onChange={() => toggleChecked(`${weekStart}|haupt|staple|${s.id}`)}
                                  />
                                  <span className="shop-item__text">
                                    <span className="shop-item__name">{s.name}</span>
                                  </span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn--primary btn--block no-print"
                      onClick={() => markBought(trip)}
                      title="Alles aus diesem Einkauf in den Vorrat übernehmen"
                    >
                      Eingekauft → Vorrat
                    </button>
                  </>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ShopItem({
  line,
  checked,
  onToggle,
  catalogName,
}: {
  line: ShoppingLine;
  checked: boolean;
  onToggle: () => void;
  weekStart: string;
  catalogName: (id: string) => string;
}) {
  const pack = chosenPack(line);
  const covered = line.toBuy <= 0;
  const byDay = new Map<string, number>();
  for (const u of line.uses) {
    const k = `${WEEKDAYS_SHORT[u.dayIndex]} ${SLOT_LABEL[u.slot]}: ${catalogName(u.recipeId)}`;
    byDay.set(k, (byDay.get(k) ?? 0) + u.amount);
  }
  return (
    <li className={covered ? 'shop-item shop-item--covered' : checked ? 'shop-item shop-item--checked' : 'shop-item'}>
      <label>
        <input type="checkbox" checked={checked || covered} disabled={covered} onChange={onToggle} />
        <span className="shop-item__text">
          <span className="shop-item__name">{line.ingredient.name}</span>{' '}
          <span className="shop-item__amount">
            {covered ? 'aus dem Vorrat' : formatAmount(line.toBuy, line.ingredient)}
          </span>
          {pack && (
            <span className="shop-item__pack">
              {' '}
              · {pack.count}× {formatAmount(pack.packAmount)}
              <span className="shop-item__price"> · {formatEuro(pack.cost)}</span>
            </span>
          )}
        </span>
      </label>
      <details className="shop-item__details">
        <summary>
          <span className="visually-hidden">Details zu {line.ingredient.name}</span>
          <span aria-hidden="true">Details</span>
        </summary>
        <ul className="plain-list small">
          {[...byDay].map(([k, v]) => (
            <li key={k}>
              {k} – {formatAmount(v, line.ingredient)}
            </li>
          ))}
          {line.fromPantry > 0 && <li>davon {formatAmount(line.fromPantry, line.ingredient)} aus dem Vorrat</li>}
        </ul>
      </details>
      {line.hints.map((h) => (
        <p key={h} className="shop-item__hint small">
          {h}
        </p>
      ))}
    </li>
  );
}

function TimeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TripTime | undefined;
  onChange: (v: TripTime) => void;
}) {
  return (
    <label>
      {label}
      <select value={value ?? 'vor-mittag'} onChange={(e) => onChange(e.target.value as TripTime)}>
        {(Object.keys(TRIP_TIME_LABEL) as TripTime[]).map((t) => (
          <option key={t} value={t}>
            {TRIP_TIME_LABEL[t]}
          </option>
        ))}
      </select>
    </label>
  );
}
