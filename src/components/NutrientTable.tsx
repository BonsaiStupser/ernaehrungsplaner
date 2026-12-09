import { NUTRIENT_KEYS, type NutrientKey, type Nutrients } from '../types';
import { NUTRIENT_META, formatNumber, formatNutrient } from '../lib/nutrition';
import { MACRO_KEYS, type MacroKey, type NutrientTarget, macroGoalText, rateMacro, rateNutrient } from '../lib/targets';

const GROUPS = ['Energie & Makros', 'Mineralstoffe', 'Spurenelemente', 'Vitamine', 'Fettsäuren'] as const;

const STATUS_LABEL = {
  ok: 'im Zielbereich',
  low: 'zu niedrig',
  high: 'über dem Richtwert',
  none: '',
};

export function NutrientTable({
  values,
  targets,
  caption,
  compact,
  only,
}: {
  values: Nutrients;
  targets?: Partial<Record<NutrientKey, NutrientTarget>>;
  caption?: string;
  compact?: boolean;
  only?: NutrientKey[];
}) {
  const keys = only ?? NUTRIENT_KEYS;
  return (
    <div className={compact ? 'nutrients nutrients--compact' : 'nutrients'}>
      {GROUPS.map((group) => {
        const rows = keys.filter((k) => NUTRIENT_META[k].group === group);
        if (!rows.length) return null;
        return (
          <table key={group} className="nutrients__table">
            <caption>
              {caption ? `${caption} – ` : ''}
              {group}
            </caption>
            <thead className="visually-hidden">
              <tr>
                <th scope="col">Nährstoff</th>
                <th scope="col">Menge</th>
                {targets && <th scope="col">Anteil am Ziel</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => {
                const t = targets?.[k];
                const v = values[k];
                const status = rateNutrient(v, t);
                const ref = t?.min ?? t?.max;
                const pct = ref ? Math.round((v / ref) * 100) : undefined;
                return (
                  <tr key={k} className={`status-${status}`}>
                    <th scope="row" title={t?.basis}>
                      {NUTRIENT_META[k].label}
                    </th>
                    <td className="num">{formatNutrient(k, v)}</td>
                    {targets && (
                      <td className="nutrients__bar-cell">
                        {t && pct !== undefined ? (
                          <>
                            <span className="bar" aria-hidden="true">
                              <span className="bar__fill" style={{ width: `${Math.min(100, pct)}%` }} />
                            </span>
                            <span className="nutrients__pct">
                              {t.min !== undefined
                                ? `${pct} %`
                                : `max. ${formatNumber(t.max!, NUTRIENT_META[k].decimals)}`}
                              <span className="visually-hidden"> – {STATUS_LABEL[status]}</span>
                              {status !== 'ok' && status !== 'none' && (
                                <span className="badge" aria-hidden="true">
                                  {status === 'low' ? '↓' : '↑'}
                                </span>
                              )}
                            </span>
                          </>
                        ) : (
                          <span className="muted">–</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}

/**
 * Kompakte Makrozeile, z. B. „2.100 kcal · 120 g Protein · 70 g Fett · 240 g KH“. Mit Zielen steht hinter
 * jedem Makro der Zielbereich und ob er erreicht ist.
 */
export function MacroLine({
  n,
  goalKcal,
  macros,
}: {
  n: Nutrients;
  goalKcal?: number;
  macros?: Record<MacroKey, NutrientTarget>;
}) {
  return (
    <span className="macro-line">
      <span>
        <strong>{formatNumber(n.kcal)}</strong>
        {goalKcal !== undefined && <span className="muted">/{formatNumber(goalKcal)}</span>} kcal
      </span>
      {MACRO_KEYS.map((k) =>
        macros ? (
          <MacroCheck key={k} macro={k} value={n[k]} target={macros[k]} />
        ) : (
          <span key={k}>
            {formatNumber(n[k])} g {MACRO_LABEL[k]}
          </span>
        ),
      )}
    </span>
  );
}

const MACRO_LABEL: Record<MacroKey, string> = { protein: 'Protein', fat: 'Fett', carbs: 'KH' };
const MACRO_NAME: Record<MacroKey, string> = { protein: 'Protein', fat: 'Fett', carbs: 'Kohlenhydrate' };
const MACRO_SHORT: Record<MacroKey, string> = { protein: 'P', fat: 'F', carbs: 'KH' };
const MACRO_STATUS = {
  ok: { mark: '✓', text: 'erreicht' },
  low: { mark: '↓', text: 'zu wenig' },
  high: { mark: '↑', text: 'zu viel' },
};

/** Beschreibung für Tooltip und Screenreader, z. B. „Protein 87 g, Ziel ≥ 80 g: erreicht“ */
function macroCheckText(macro: MacroKey, value: number, target: NutrientTarget): string {
  const status = MACRO_STATUS[rateMacro(value, target)].text;
  return `${MACRO_NAME[macro]} ${formatNumber(value)} g, Ziel ${macroGoalText(target)} g: ${status}`;
}

/** Ein Makro mit Ziel und Haken bzw. Pfeil, z. B. „87/≥ 80 g Protein ✓“; kurz: „P 87 ✓“ */
export function MacroCheck({
  macro,
  value,
  target,
  short,
}: {
  macro: MacroKey;
  value: number;
  target: NutrientTarget;
  short?: boolean;
}) {
  const status = rateMacro(value, target);
  return (
    <span className={`macro-check macro-check--${status}`} title={macroCheckText(macro, value, target)}>
      {short ? (
        <>
          {MACRO_SHORT[macro]} {formatNumber(value)}
        </>
      ) : (
        <>
          {formatNumber(value)}
          <span className="muted">/{macroGoalText(target)}</span> g {MACRO_LABEL[macro]}
        </>
      )}{' '}
      <span className="macro-check__mark" aria-hidden="true">
        {MACRO_STATUS[status].mark}
      </span>
      <span className="visually-hidden">{MACRO_STATUS[status].text}</span>
    </span>
  );
}
