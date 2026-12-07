import type { Tip } from '../lib/tips';
import type { Catalog } from '../lib/catalog';
import { href } from '../router';

const ICON = { warnung: '!', hinweis: 'i', gut: '✓' };
const LABEL = { warnung: 'Warnung', hinweis: 'Hinweis', gut: 'Gut' };

export function TipList({
  tips,
  catalog,
  onPick,
}: {
  tips: Tip[];
  catalog: Catalog;
  onPick?: (recipeId: string) => void;
}) {
  if (!tips.length) return null;
  return (
    <ul className="tips">
      {tips.map((t) => (
        <li key={t.id} className={`tip tip--${t.level}`}>
          <span className="tip__icon" aria-hidden="true">
            {ICON[t.level]}
          </span>
          <div>
            <p className="tip__title">
              <span className="visually-hidden">{LABEL[t.level]}: </span>
              {t.title}
            </p>
            <p className="tip__text">{t.text}</p>
            {t.recipes && t.recipes.length > 0 && (
              <ul className="tip__recipes">
                {t.recipes.map((id) => {
                  const r = catalog.recipes.get(id);
                  if (!r) return null;
                  return (
                    <li key={id}>
                      {onPick ? (
                        <button type="button" className="link" onClick={() => onPick(id)}>
                          {r.name}
                        </button>
                      ) : (
                        <a href={href('rezepte', id)}>{r.name}</a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
