import { useState } from 'react';
import { NutrientTable } from '../components/NutrientTable';
import { Field, Fold, IngredientInput, NumberInput, PageHeader, Tabs, Titled } from '../components/ui';
import { todayIso } from '../lib/dates';
import { formatNumber, nutrientsFor } from '../lib/nutrition';
import { plateShares } from '../lib/portions';
import {
  GOAL_PRESETS,
  PAL_OPTIONS,
  computeTargets,
  deficitForKgPerWeek,
  goalWarnings,
  kgPerWeekForDeficit,
  macroGoalText,
  matchingPreset,
  nearestPal,
  presetPatch,
  type GoalPreset,
} from '../lib/targets';
import { useCatalog, useIngredients } from '../state/hooks';
import { useStore } from '../state/store';
import type { FixedExtra, Person } from '../types';

export function PersonsView() {
  const persons = useStore((s) => s.persons);
  const { addPerson, removePerson } = useStore.getState();
  const [selected, setSelected] = useState(persons[0]?.id ?? '');
  const person = persons.find((p) => p.id === selected) ?? persons[0];
  return (
    <div className="page">
      <PageHeader
        title="Personen"
        info={
          <p>
            Aus Körperdaten und Ziel berechnet der Planer Kalorien- und Nährstoffziele. Die Aufteilung legt fest, wie
            viel jede Person von jedem Gericht bekommt.
          </p>
        }
      />
      {persons.length > 1 && <PlateSplit persons={persons} />}
      <div className="person-switch">
        {persons.length > 1 && (
          <Tabs
            label="Person"
            value={person?.id ?? ''}
            onChange={setSelected}
            options={persons.map((p) => ({ value: p.id, label: p.name || 'Ohne Name' }))}
          />
        )}
        <button type="button" className="btn btn--small" onClick={() => setSelected(addPerson())}>
          + Person
        </button>
      </div>
      {person && (
        <PersonCard
          key={person.id}
          person={person}
          onRemove={
            persons.length > 1
              ? () => {
                  if (!confirm(`${person.name} entfernen?`)) return;
                  removePerson(person.id);
                  setSelected(persons.find((p) => p.id !== person.id)!.id);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

/** Wie viel jede Person von jedem Gericht bekommt (Prozent, wird auf 100 % umgerechnet). */
function PlateSplit({ persons }: { persons: Person[] }) {
  const { savePerson } = useStore.getState();
  const shares = plateShares(persons);
  const equal = 100 / persons.length;
  return (
    <section className="card plate-split" aria-labelledby="aufteilung">
      <Titled
        id="aufteilung"
        title="Aufteilung"
        info={
          <p>
            Gekocht wird immer das ganze Rezept; jede Person bekommt diesen Anteil von jedem Gericht. Die Werte werden
            auf 100 % umgerechnet. Ohne Angabe bekommen alle gleich viel.
          </p>
        }
      />
      <ul className="plate-split__list">
        {persons.map((p, i) => (
          <li key={p.id} className="plate-split__row">
            <span className="plate-split__name">{p.name}</span>
            <NumberInput
              value={p.plateShare ?? Math.round(equal)}
              min={5}
              max={95}
              step={5}
              unit="%"
              ariaLabel={`Anteil ${p.name}`}
              onChange={(v) => {
                savePerson({ ...p, plateShare: v });
                // Bei zwei Personen ergänzt die andere auf 100 %
                if (persons.length === 2) {
                  const other = persons[1 - i];
                  savePerson({ ...other, plateShare: 100 - v });
                }
              }}
            />
            <span className="plate-split__result muted small">= {Math.round(shares[i] * 100)} %</span>
          </li>
        ))}
      </ul>
      {persons.some((p) => p.plateShare !== undefined) && (
        <button
          type="button"
          className="link small"
          onClick={() => persons.forEach((p) => savePerson({ ...p, plateShare: undefined }))}
        >
          Alle gleich viel
        </button>
      )}
    </section>
  );
}

function PersonCard({ person, onRemove }: { person: Person; onRemove?: () => void }) {
  const catalog = useCatalog();
  const { savePerson } = useStore.getState();
  const t = computeTargets(person, todayIso());
  const set = (patch: Partial<Person>) => savePerson({ ...person, ...patch, placeholder: false });
  const expected = kgPerWeekForDeficit(person.deficitKcal);
  const goal = matchingPreset(person);
  const warnings = goalWarnings(person, t);
  const proteinPerBodyKg = t.protein / person.weightKg;
  const extraKcal = (x: FixedExtra) => {
    const ing = catalog.ingredients.get(x.ingredientId);
    return ing ? nutrientsFor(ing, x.amount).kcal : 0;
  };
  const extrasTotal = person.extras.reduce((a, x) => a + extraKcal(x), 0);
  const headingId = `person-${person.id}`;
  const deficitText =
    person.deficitKcal > 0
      ? `−${formatNumber(person.deficitKcal)} kcal`
      : person.deficitKcal < 0
        ? `+${formatNumber(-person.deficitKcal)} kcal`
        : 'ohne Defizit';

  return (
    <section className="card person" aria-labelledby={headingId}>
      <header className="person__header">
        <h2 id={headingId}>
          {person.name}
          {person.placeholder && (
            <span className="pill" title="Platzhalterwerte – bitte anpassen">
              Platzhalter
            </span>
          )}
        </h2>
        {onRemove && (
          <button type="button" className="btn btn--ghost btn--small" onClick={onRemove}>
            Entfernen
          </button>
        )}
      </header>
      <p className="person__figures">
        <span>
          Ziel <strong>{formatNumber(t.kcal)} kcal</strong>
        </span>
        <span>Umsatz {formatNumber(t.tdee)} kcal</span>
        {person.extras.length > 0 && <span>davon Extras {formatNumber(extrasTotal)} kcal</span>}
      </p>

      <Fold
        level={3}
        title="Körperdaten"
        open={person.placeholder}
        summary={`${t.age} J. · ${person.heightCm} cm · ${formatNumber(person.weightKg, 1)} kg`}
      >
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
          <Field label="Geburtsjahr">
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
          <Field label="Gewicht">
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
          <Field label="Körperfett (optional)">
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
              <select id={id} value={nearestPal(person.pal)} onChange={(e) => set({ pal: Number(e.target.value) })}>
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
      </Fold>

      <Fold
        level={3}
        title="Ziel"
        summary={`${goal ? GOAL_PRESETS[goal].label : 'eigene Werte'} · ${deficitText}`}
        open={warnings.length > 0}
      >
        <Titled as="h3" title="Vorlage" info={<GoalHelp />} />
        <div className="goal-presets" role="group" aria-label="Ziel wählen">
          {(Object.keys(GOAL_PRESETS) as GoalPreset[]).map((g) => (
            <button
              key={g}
              type="button"
              className="chip"
              aria-pressed={goal === g}
              title={GOAL_PRESETS[g].text}
              onClick={() => set(presetPatch(person, g))}
            >
              {GOAL_PRESETS[g].label}
            </button>
          ))}
        </div>
        <div className="form-rows">
          <Field label="Gewicht pro Woche" hint="positiv = abnehmen">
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
          <Field label="Kaloriendefizit" hint="pro Tag">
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
          <Field label="Kalorien fest" hint="statt Berechnung">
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
        </div>
        {warnings.map((w) => (
          <p key={w} className="callout callout--warn small">
            {w}
          </p>
        ))}
        <details className="mt">
          <summary>Protein, Fett und Ballaststoffe</summary>
          <div className="form-rows">
            <Field
              label="Protein"
              hint={`${t.protein} g am Tag${person.bodyFatPct ? ` ≈ ${formatNumber(proteinPerBodyKg, 1)} g/kg Gewicht` : ''}`}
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
        </details>
      </Fold>

      <Fold
        level={3}
        title="Feste tägliche Extras"
        summary={person.extras.length ? `${person.extras.length} · ${formatNumber(extrasTotal)} kcal` : 'keine'}
      >
        <Extras person={person} kcalOf={extraKcal} onChange={(extras) => set({ extras })} />
      </Fold>

      <Fold level={3} title="Berechnete Ziele & Referenzwerte">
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
          <div>
            <dt>Protein</dt>
            <dd>{macroGoalText(t.macros.protein)} g</dd>
          </div>
          <div>
            <dt>Fett</dt>
            <dd>{macroGoalText(t.macros.fat)} g</dd>
          </div>
          <div>
            <dt>Kohlenhydrate</dt>
            <dd>{macroGoalText(t.macros.carbs)} g</dd>
          </div>
          {t.leanMass && (
            <div>
              <dt>Fettfreie Masse</dt>
              <dd>{formatNumber(t.leanMass, 1)} kg</dd>
            </div>
          )}
        </dl>
        <NutrientTable
          values={Object.fromEntries(Object.entries(t.nutrients).map(([k, v]) => [k, v?.min ?? v?.max ?? 0])) as never}
          only={Object.keys(t.nutrients) as never}
          compact
        />
        <p className="muted small">
          Grundumsatz als Mittel aus Mifflin-St Jeor und Katch-McArdle (mit Körperfett), Gesamtumsatz = Grundumsatz ×
          PAL. Fett höchstens 35 % der Energie, Kohlenhydrate sind der Rest der Zielkalorien. Im Wochenplan gilt ein
          Makro mit 10 % Spielraum als erreicht. Referenzwerte nach D-A-CH bzw. EFSA; Natrium und gesättigte Fettsäuren
          sind Obergrenzen.
        </p>
      </Fold>
    </section>
  );
}

/** Feste Extras: eine Zeile je Extra mit kcal; ✎ öffnet die Bearbeitung. */
function Extras({
  person,
  kcalOf,
  onChange,
}: {
  person: Person;
  kcalOf: (x: FixedExtra) => number;
  onChange: (extras: FixedExtra[]) => void;
}) {
  const ingredients = useIngredients();
  const catalog = useCatalog();
  const [editing, setEditing] = useState<string | null>(null);
  const update = (i: number, patch: Partial<FixedExtra>) =>
    onChange(person.extras.map((y, j) => (j === i ? { ...y, ...patch } : y)));
  return (
    <>
      <p className="muted small">Werden jeden Tag mitgerechnet, z. B. Shake nach dem Training.</p>
      <ul className="extras">
        {person.extras.map((x, i) =>
          editing === x.id ? (
            <li key={x.id} className="extras__edit">
              <input aria-label="Bezeichnung" value={x.label} onChange={(e) => update(i, { label: e.target.value })} />
              <IngredientInput
                ariaLabel="Zutat"
                ingredients={ingredients}
                value={x.ingredientId}
                onChange={(v) => update(i, { ingredientId: v })}
              />
              <NumberInput
                ariaLabel="Menge"
                value={x.amount}
                unit="g"
                min={0}
                onChange={(v) => update(i, { amount: v })}
              />
              <button type="button" className="btn btn--small" onClick={() => setEditing(null)}>
                Fertig
              </button>
            </li>
          ) : (
            <li key={x.id} className="extras__row">
              <span className="extras__text">
                <strong>{x.label}</strong>{' '}
                <span className="muted">
                  {formatNumber(x.amount)} g {catalog.ingredients.get(x.ingredientId)?.name ?? x.ingredientId}
                </span>
              </span>
              <span className="extras__kcal">{formatNumber(kcalOf(x))} kcal</span>
              <button
                type="button"
                className="btn btn--icon btn--small btn--ghost"
                aria-label={`${x.label} bearbeiten`}
                onClick={() => setEditing(x.id)}
              >
                ✎
              </button>
              <button
                type="button"
                className="btn btn--icon btn--small btn--ghost"
                aria-label={`${x.label} entfernen`}
                onClick={() => onChange(person.extras.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </li>
          ),
        )}
      </ul>
      <button
        type="button"
        className="btn btn--small"
        onClick={() => {
          const id = `x${Date.now().toString(36)}`;
          onChange([...person.extras, { id, label: 'Neues Extra', ingredientId: 'banane', amount: 100 }]);
          setEditing(id);
        }}
      >
        + Extra
      </button>
    </>
  );
}

/** Erklärungen zu den Eingaben (hinter dem ⓘ-Knopf) */
function GoalHelp() {
  return (
    <dl className="goal-help">
      <dt>Vorlagen</dt>
      <dd>
        Abnehmen: etwa 0,5 kg pro Woche. Halten: kein Defizit. Muskelaufbau: kleiner Überschuss mit Krafttraining. Eine
        Vorlage setzt Defizit, Protein und Fett auf passende Startwerte.
      </dd>
      <dt>Aktivität (PAL)</dt>
      <dd>
        Bürojob ohne Sport ≈ 1,4; mit 2–3× Training pro Woche ≈ 1,5; viel Bewegung ≈ 1,6–1,75. Im Zweifel niedriger
        wählen.
      </dd>
      <dt>Körperfett</dt>
      <dd>Optional; mit Angabe rechnet der Planer Grundumsatz und Protein über die fettfreie Masse.</dd>
      <dt>Defizit</dt>
      <dd>
        1 kg Körpergewicht ≈ 7.700 kcal, 0,5 kg pro Woche also rund 550 kcal am Tag. Mehr als 1 % des Körpergewichts pro
        Woche kostet Muskeln.
      </dd>
      <dt>Protein, Fett, Ballaststoffe</dt>
      <dd>
        Protein mindestens 0,8 g/kg (DGE), mit Krafttraining 1,6–2,2 g/kg. Fett mindestens 0,8 g/kg, Ballaststoffe 30 g
        am Tag.
      </dd>
    </dl>
  );
}
