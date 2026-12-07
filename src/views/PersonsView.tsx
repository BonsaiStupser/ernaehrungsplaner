import { useState } from 'react';
import { NutrientTable } from '../components/NutrientTable';
import { Field, IngredientInput, NumberInput } from '../components/ui';
import { daysBetween, formatShort, todayIso } from '../lib/dates';
import { formatNumber } from '../lib/nutrition';
import {
  GOAL_PRESETS,
  PAL_OPTIONS,
  computeTargets,
  deficitForKgPerWeek,
  goalWarnings,
  kgPerWeekForDeficit,
  matchingPreset,
  presetPatch,
  type GoalPreset,
} from '../lib/targets';
import { weeklyTrend } from '../lib/weight';
import { useIngredients } from '../state/hooks';
import { useStore } from '../state/store';
import type { Person, WeightEntry } from '../types';

export function PersonsView() {
  const persons = useStore((s) => s.persons);
  const { addPerson, removePerson } = useStore.getState();
  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Personen</h1>
          <p className="muted">
            Aus diesen Angaben berechnet der Planer Kalorien-, Protein- und Nährstoffziele und wie groß der Teller jeder
            Person ist.
          </p>
        </div>
        <div className="toolbar">
          <button type="button" className="btn" onClick={() => addPerson()}>
            Person hinzufügen
          </button>
        </div>
      </header>
      {persons.map((p) => (
        <PersonCard
          key={p.id}
          person={p}
          onRemove={persons.length > 1 ? () => confirm(`${p.name} entfernen?`) && removePerson(p.id) : undefined}
        />
      ))}
    </div>
  );
}

function PersonCard({ person, onRemove }: { person: Person; onRemove?: () => void }) {
  const ingredients = useIngredients();
  const { savePerson, addWeight, removeWeight } = useStore.getState();
  const today = todayIso();
  const t = computeTargets(person, today);
  const set = (patch: Partial<Person>) => savePerson({ ...person, ...patch, placeholder: false });
  const [wDate, setWDate] = useState(today);
  const [wKg, setWKg] = useState<number | undefined>();
  const [wWaist, setWWaist] = useState<number | undefined>();

  const trend = weeklyTrend(person.weightLog, today);
  const expected = kgPerWeekForDeficit(person.deficitKcal);
  const goal = matchingPreset(person);
  const warnings = goalWarnings(person, t);
  const proteinPerBodyKg = t.protein / person.weightKg;
  let advice = '';
  if (trend) {
    const loss = -trend.kgPerWeek;
    const maxLoss = person.weightKg * 0.01;
    if (expected > 0 && loss < expected * 0.5)
      advice = `Du nimmst ${formatNumber(loss, 2)} kg/Woche ab, erwartet sind ${formatNumber(expected, 2)} kg. Prüfe zuerst, ob Portionen und Extras eingehalten werden; sonst das Defizit um 100–150 kcal erhöhen oder den Aktivitätsfaktor eine Stufe senken.`;
    else if (loss > maxLoss || (expected > 0 && loss > expected * 1.6))
      advice = `Du nimmst ${formatNumber(loss, 2)} kg/Woche ab – schneller als geplant (${formatNumber(expected, 2)} kg). Um Muskelmasse zu schützen, das Defizit um 100–200 kcal verringern.`;
    else
      advice = `Trend ${formatNumber(trend.kgPerWeek, 2)} kg/Woche – passt zum geplanten Defizit (${formatNumber(-expected, 2)} kg). Weiter so!`;
  }

  const headingId = `person-${person.id}`;
  return (
    <section className="card person" aria-labelledby={headingId}>
      <header className="person__header">
        <h2 id={headingId}>
          {person.name}
          {person.placeholder && <span className="pill">Platzhalterwerte – bitte anpassen</span>}
        </h2>
        {onRemove && (
          <button type="button" className="btn btn--danger btn--small" onClick={onRemove}>
            Entfernen
          </button>
        )}
      </header>

      <div className="person__layout">
        <div>
          <h3>Körperdaten</h3>
          <div className="form-rows">
            <Field label="Name">
              {(id) => <input id={id} value={person.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>
            <Field label="Geschlecht">
              {(id) => (
                <select id={id} value={person.sex} onChange={(e) => set({ sex: e.target.value as Person['sex'] })}>
                  <option value="m">männlich</option>
                  <option value="w">weiblich</option>
                </select>
              )}
            </Field>
            <Field label="Geburtsjahr" hint={`${t.age} Jahre`}>
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.birthYear}
                  min={1920}
                  max={2020}
                  onChange={(v) => set({ birthYear: v })}
                />
              )}
            </Field>
            <Field label="Größe">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.heightCm}
                  unit="cm"
                  min={120}
                  max={230}
                  onChange={(v) => set({ heightCm: v })}
                />
              )}
            </Field>
            <Field label="Gewicht" hint="Wird mit jedem Eintrag im Verlauf aktualisiert">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.weightKg}
                  step={0.1}
                  unit="kg"
                  min={30}
                  onChange={(v) => set({ weightKg: v })}
                />
              )}
            </Field>
            <Field label="Körperfett" hint="Optional; verbessert Grundumsatz und Proteinbedarf">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.bodyFatPct}
                  step={0.5}
                  unit="%"
                  min={3}
                  max={60}
                  onChange={(v) => set({ bodyFatPct: v })}
                  onClear={() => set({ bodyFatPct: undefined })}
                />
              )}
            </Field>
            <Field label="Aktivität (PAL)" className="field--wide">
              {(id) => (
                <select id={id} value={person.pal} onChange={(e) => set({ pal: Number(e.target.value) })}>
                  {!PAL_OPTIONS.some((o) => o.value === person.pal) && (
                    <option value={person.pal}>{formatNumber(person.pal, 2)} (eigener Wert)</option>
                  )}
                  {PAL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {person.sex === 'w' && (
              <label className="check form-rows__check">
                <input
                  type="checkbox"
                  checked={person.menstruating}
                  onChange={(e) => set({ menstruating: e.target.checked })}
                />{' '}
                menstruiert (höherer Eisenbedarf)
              </label>
            )}
          </div>

          <h3>Ziele</h3>
          <div className="goal-presets" role="group" aria-label="Ziel wählen">
            {(Object.keys(GOAL_PRESETS) as GoalPreset[]).map((g) => (
              <button
                key={g}
                type="button"
                className="btn btn--small"
                aria-pressed={goal === g}
                onClick={() => set(presetPatch(person, g))}
              >
                {GOAL_PRESETS[g].label}
              </button>
            ))}
          </div>
          <p className="muted small">
            {goal
              ? GOAL_PRESETS[goal].text
              : 'Eigene Werte. Ein Klick auf ein Ziel setzt Defizit, Protein und Fett auf passende Startwerte.'}
          </p>
          <div className="form-rows">
            <Field label="Gewicht pro Woche" hint="Positiv = abnehmen, negativ = zunehmen">
              {(id) => (
                <NumberInput
                  id={id}
                  value={Math.round(expected * 100) / 100}
                  step={0.05}
                  min={-1}
                  max={1.5}
                  unit="kg"
                  onChange={(v) => set({ deficitKcal: deficitForKgPerWeek(v) })}
                />
              )}
            </Field>
            <Field label="Kaloriendefizit" hint="Pro Tag unter dem Gesamtumsatz; negativ = Überschuss">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.deficitKcal}
                  step={50}
                  unit="kcal"
                  onChange={(v) => set({ deficitKcal: v })}
                />
              )}
            </Field>
            <Field label="Kalorien fest" hint="Überschreibt die Berechnung">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.kcalOverride}
                  step={10}
                  unit="kcal"
                  placeholder={String(Math.round(t.tdee - person.deficitKcal))}
                  onChange={(v) => set({ kcalOverride: v })}
                  onClear={() => set({ kcalOverride: undefined })}
                />
              )}
            </Field>
            <Field
              label="Protein"
              hint={`${person.bodyFatPct ? 'je kg fettfreie Masse' : 'je kg Körpergewicht'}: ${t.protein} g am Tag${
                person.bodyFatPct ? ` ≈ ${formatNumber(proteinPerBodyKg, 1)} g je kg Körpergewicht` : ''
              }`}
            >
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.proteinPerKg}
                  step={0.1}
                  unit="g/kg"
                  onChange={(v) => set({ proteinPerKg: v })}
                />
              )}
            </Field>
            <Field label="Fett mindestens">
              {(id) => (
                <NumberInput
                  id={id}
                  value={person.fatMinPerKg}
                  step={0.05}
                  unit="g/kg"
                  onChange={(v) => set({ fatMinPerKg: v })}
                />
              )}
            </Field>
            <Field label="Ballaststoffe">
              {(id) => (
                <NumberInput id={id} value={person.fiberTarget} unit="g" onChange={(v) => set({ fiberTarget: v })} />
              )}
            </Field>
          </div>
          {warnings.map((w) => (
            <p key={w} className="callout callout--warn small">
              {w}
            </p>
          ))}
          <GoalHelp />

          <h3>Feste tägliche Extras</h3>
          <p className="muted small">
            Werden jeden Tag mitgerechnet, z. B. Shake nach dem Training oder Milch im Kaffee.
          </p>
          {person.extras.length > 0 && (
            <div className="extras__row extras__head" aria-hidden="true">
              <span>Bezeichnung</span>
              <span>Zutat</span>
              <span>Menge</span>
              <span />
            </div>
          )}
          <ul className="extras">
            {person.extras.map((x, i) => (
              <li key={x.id} className="extras__row">
                <input
                  aria-label="Bezeichnung"
                  value={x.label}
                  onChange={(e) =>
                    set({
                      extras: person.extras.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)),
                    })
                  }
                />
                <IngredientInput
                  ariaLabel="Zutat"
                  ingredients={ingredients}
                  value={x.ingredientId}
                  onChange={(v) =>
                    set({
                      extras: person.extras.map((y, j) => (j === i ? { ...y, ingredientId: v } : y)),
                    })
                  }
                />
                <NumberInput
                  ariaLabel="Menge"
                  value={x.amount}
                  unit="g"
                  onChange={(v) =>
                    set({
                      extras: person.extras.map((y, j) => (j === i ? { ...y, amount: v } : y)),
                    })
                  }
                />
                <button
                  type="button"
                  className="btn btn--icon btn--small"
                  aria-label={`${x.label} entfernen`}
                  onClick={() => set({ extras: person.extras.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn--small"
            onClick={() =>
              set({
                extras: [
                  ...person.extras,
                  {
                    id: `x${Date.now().toString(36)}`,
                    label: 'Neues Extra',
                    ingredientId: 'banane',
                    amount: 100,
                  },
                ],
              })
            }
          >
            + Extra
          </button>
        </div>

        <div>
          <h3>Berechnete Ziele</h3>
          <dl className="leaders">
            <div>
              <dt>Grundumsatz</dt>
              <dd>{formatNumber(t.bmr)} kcal</dd>
            </div>
            <div>
              <dt>Gesamtumsatz</dt>
              <dd>{formatNumber(t.tdee)} kcal</dd>
            </div>
            <div className="leaders__key">
              <dt>Zielkalorien</dt>
              <dd>{formatNumber(t.kcal)} kcal</dd>
            </div>
            <div className="leaders__key">
              <dt>Protein</dt>
              <dd>{t.protein} g</dd>
            </div>
            <div>
              <dt>Fett mindestens</dt>
              <dd>{t.fatMin} g</dd>
            </div>
            <div>
              <dt>Kohlenhydrate ca.</dt>
              <dd>{t.carbs} g</dd>
            </div>
            {t.leanMass && (
              <div>
                <dt>Fettfreie Masse</dt>
                <dd>{formatNumber(t.leanMass, 1)} kg</dd>
              </div>
            )}
          </dl>
          <p className="muted small">
            Grundumsatz als Mittel aus Mifflin-St Jeor und Katch-McArdle (mit Körperfettangabe), Gesamtumsatz =
            Grundumsatz × PAL.
          </p>

          <h3>Gewichtsverlauf</h3>
          <form
            className="form-grid form-grid--inline weight-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!wKg) return;
              addWeight(person.id, { date: wDate, kg: wKg, waistCm: wWaist });
              setWKg(undefined);
              setWWaist(undefined);
            }}
          >
            <Field label="Datum">
              {(id) => (
                <input id={id} type="date" value={wDate} max={today} onChange={(e) => setWDate(e.target.value)} />
              )}
            </Field>
            <Field label="Gewicht">
              {(id) => (
                <NumberInput
                  id={id}
                  value={wKg}
                  step={0.1}
                  unit="kg"
                  onChange={setWKg}
                  onClear={() => setWKg(undefined)}
                />
              )}
            </Field>
            <Field label="Bauchumfang">
              {(id) => (
                <NumberInput
                  id={id}
                  value={wWaist}
                  step={0.5}
                  unit="cm"
                  onChange={setWWaist}
                  onClear={() => setWWaist(undefined)}
                />
              )}
            </Field>
            <button type="submit" className="btn btn--primary" disabled={!wKg}>
              Eintragen
            </button>
          </form>
          {person.weightLog.length > 1 && <WeightChart log={person.weightLog} />}
          {advice && <p className="callout">{advice}</p>}
          {!trend && (
            <p className="muted small">
              Wiege dich 2–3× pro Woche morgens nüchtern. Nach zwei Wochen erscheint hier eine Auswertung.
            </p>
          )}
          {person.weightLog.length > 0 && (
            <details>
              <summary>Alle Einträge ({person.weightLog.length})</summary>
              <ul className="plain-list small">
                {[...person.weightLog].reverse().map((w) => (
                  <li key={w.date}>
                    {formatShort(w.date)}: {formatNumber(w.kg, 1)} kg
                    {w.waistCm ? `, ${formatNumber(w.waistCm, 1)} cm` : ''}{' '}
                    <button type="button" className="link" onClick={() => removeWeight(person.id, w.date)}>
                      löschen
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <details className="mt">
            <summary>Nährstoff-Referenzwerte</summary>
            <NutrientTable
              values={
                Object.fromEntries(Object.entries(t.nutrients).map(([k, v]) => [k, v?.min ?? v?.max ?? 0])) as never
              }
              only={Object.keys(t.nutrients) as never}
              compact
            />
            <p className="muted small">
              Referenzwerte nach D-A-CH bzw. EFSA; Natrium und gesättigte Fettsäuren sind Obergrenzen.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}

function WeightChart({ log }: { log: WeightEntry[] }) {
  const w = 320;
  const h = 120;
  const pad = 24;
  const first = log[0].date;
  const xs = log.map((e) => daysBetween(first, e.date));
  const maxX = Math.max(1, xs[xs.length - 1]);
  const kgs = log.map((e) => e.kg);
  const lo = Math.floor(Math.min(...kgs) - 0.5);
  const hi = Math.ceil(Math.max(...kgs) + 0.5);
  const x = (d: number) => pad + (d / maxX) * (w - pad * 2);
  const y = (kg: number) => h - pad + ((lo - kg) / (hi - lo)) * (h - pad * 1.5);
  const points = log.map((e, i) => `${x(xs[i])},${y(e.kg)}`).join(' ');
  const last = log[log.length - 1];
  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`Gewicht von ${formatNumber(log[0].kg, 1)} kg am ${formatShort(first)} auf ${formatNumber(last.kg, 1)} kg am ${formatShort(last.date)}`}
      >
        <line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} className="chart__axis" />
        <text x={pad} y={h - 6} className="chart__label">
          {formatShort(first)}
        </text>
        <text x={w - pad} y={h - 6} className="chart__label" textAnchor="end">
          {formatShort(last.date)}
        </text>
        <text x={4} y={y(hi) + 4} className="chart__label">
          {hi}
        </text>
        <text x={4} y={y(lo)} className="chart__label">
          {lo}
        </text>
        <polyline points={points} className="chart__line" />
        {log.map((e, i) => (
          <circle key={e.date} cx={x(xs[i])} cy={y(e.kg)} r={3} className="chart__dot" />
        ))}
      </svg>
    </figure>
  );
}

/** Erklärungen zu den Eingaben, aufklappbar */
function GoalHelp() {
  return (
    <details className="goal-help">
      <summary>Was bedeuten die Werte?</summary>
      <dl>
        <dt>Aktivität (PAL)</dt>
        <dd>
          Faktor auf den Grundumsatz. Bürojob ohne Sport ≈ 1,4; Bürojob mit 2–3× Training pro Woche ≈ 1,5; viel Bewegung
          im Alltag oder fast tägliches Training ≈ 1,6–1,75. Im Zweifel niedriger wählen und nach zwei Wochen am
          Gewichtsverlauf prüfen.
        </dd>
        <dt>Körperfett</dt>
        <dd>
          Optional. Mit Angabe rechnet der Planer Grundumsatz und Protein über die fettfreie Masse – bei viel Körperfett
          deutlich genauer. Messung z. B. mit Körperfettwaage (morgens, gleiche Bedingungen) oder Maßband-Formel; ein
          grober Schätzwert genügt.
        </dd>
        <dt>Defizit und Gewicht pro Woche</dt>
        <dd>
          1 kg Körpergewicht entspricht etwa 7.700 kcal, 0,5 kg pro Woche also rund 550 kcal Defizit am Tag. Mehr als 1
          % des Körpergewichts pro Woche kostet Muskeln. Zum Halten 0, zum Aufbauen ein kleiner Überschuss (negativ).
        </dd>
        <dt>Protein</dt>
        <dd>
          Mindestens 0,8 g je kg Körpergewicht (DGE). Ohne Trainingsziel reichen 1,0–1,2 g/kg; mit Krafttraining 1,6–2,2
          g/kg, im Defizit eher am oberen Ende. Mit Körperfettangabe bezieht sich der Wert auf die fettfreie Masse –
          dann sind höhere Zahlen normal (2,2 g/kg fettfreie Masse ≈ 1,6–1,8 g/kg Körpergewicht).
        </dd>
        <dt>Fett und Ballaststoffe</dt>
        <dd>
          Mindestens 0,8 g Fett je kg Körpergewicht hält Hormone und Vitaminaufnahme im Lot. Ballaststoffe: 30 g am Tag
          (DGE).
        </dd>
      </dl>
    </details>
  );
}
