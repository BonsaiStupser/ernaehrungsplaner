import { NUTRIENT_KEYS, type NutrientKey, type Nutrients } from '../types';
import { NUTRIENT_META, formatNumber, formatNutrient } from '../lib/nutrition';
import { type NutrientTarget, rateNutrient } from '../lib/targets';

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

/** Kompakte Makrozeile, z. B. „2.100 kcal · 120 g P · 70 g F · 240 g KH“. */
export function MacroLine({ n, goal }: { n: Nutrients; goal?: { kcal: number; protein: number } }) {
  return (
    <span className="macro-line">
      <span>
        <strong>{formatNumber(n.kcal)}</strong>
        {goal && <span className="muted">/{formatNumber(goal.kcal)}</span>} kcal
      </span>
      <span>
        <strong>{formatNumber(n.protein)}</strong>
        {goal && <span className="muted">/{formatNumber(goal.protein)}</span>} g Protein
      </span>
      <span>{formatNumber(n.fat)} g Fett</span>
      <span>{formatNumber(n.carbs)} g KH</span>
    </span>
  );
}
