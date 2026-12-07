import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { clampNumber, formatNumberInput, NUMBER_DRAFT, parseNumberInput, stepNumber } from '../lib/numberInput';
import type { Ingredient } from '../types';

export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog dialog--wide' : 'dialog'}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="dialog__inner">
          <header className="dialog__header">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="btn btn--icon" onClick={onClose} aria-label="Schließen">
              ✕
            </button>
          </header>
          <div className="dialog__body">{children}</div>
          {footer && <footer className="dialog__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`field ${className ?? ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <small className="field__hint">{hint}</small>}
    </div>
  );
}

/**
 * Zahlenfeld, in dem man frei tippen kann: Solange der Fokus im Feld ist, steht dort genau das Getippte.
 * Gültige Werte innerhalb von min/max gehen sofort an onChange (Live-Berechnung). Beim Verlassen wird
 * auf min/max begrenzt; ein leeres Feld ruft onClear auf (optionale Felder) oder zeigt wieder den letzten Wert.
 */
export function NumberInput({
  id,
  value,
  onChange,
  onClear,
  step = 1,
  min,
  max,
  unit,
  placeholder,
  ariaLabel,
}: {
  id?: string;
  value: number | undefined;
  onChange: (v: number) => void;
  /** Für optionale Felder: wird aufgerufen, wenn das Feld geleert wird. Ohne onClear ist das Feld Pflicht. */
  onClear?: () => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const inRange = (n: number) => (min === undefined || n >= min) && (max === undefined || n <= max);
  const commit = (n: number) => {
    if (n !== value) onChange(n);
  };
  return (
    <span className={unit ? 'number-input number-input--unit' : 'number-input'}>
      <input
        id={id}
        type="text"
        inputMode={min !== undefined && min >= 0 && Number.isInteger(step) ? 'numeric' : 'decimal'}
        autoComplete="off"
        value={draft ?? formatNumberInput(value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onFocus={() => setDraft(formatNumberInput(value))}
        onChange={(e) => {
          const text = e.target.value;
          if (!NUMBER_DRAFT.test(text.trim())) return;
          setDraft(text);
          const n = parseNumberInput(text);
          if (n === undefined) {
            if (text.trim() === '' && onClear && value !== undefined) onClear();
          } else if (inRange(n)) commit(n);
        }}
        onBlur={() => {
          const n = draft === null ? undefined : parseNumberInput(draft);
          if (n !== undefined) commit(clampNumber(n, min, max));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const current = parseNumberInput(draft ?? '') ?? value ?? min ?? 0;
          const n = clampNumber(stepNumber(current, step, e.key === 'ArrowUp' ? 1 : -1), min, max);
          setDraft(formatNumberInput(n));
          commit(n);
        }}
      />
      {unit && <span className="number-input__unit">{unit}</span>}
    </span>
  );
}

/** Zutatenauswahl mit Suche; nutzt eine Datalist, damit Tastatur und Screenreader ohne Zusatzlogik funktionieren. */
export function IngredientInput({
  id,
  ingredients,
  value,
  onChange,
  placeholder = 'Zutat suchen …',
  ariaLabel,
  filter,
  clearOnSelect,
}: {
  id?: string;
  ingredients: Ingredient[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  filter?: (i: Ingredient) => boolean;
  /** Feld nach der Auswahl leeren (z. B. „Zutat hinzufügen“), damit gleich die nächste gesucht werden kann. */
  clearOnSelect?: boolean;
}) {
  const listId = useId();
  const current = ingredients.find((i) => i.id === value);
  const options = filter ? ingredients.filter(filter) : ingredients;
  return (
    <>
      <input
        id={id}
        type="search"
        list={listId}
        defaultValue={current?.name ?? ''}
        key={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        onChange={(e) => {
          const match = options.find((i) => i.name === e.target.value);
          if (!match) return;
          if (clearOnSelect) e.target.value = '';
          onChange(match.id);
        }}
      />
      <datalist id={listId}>
        {options.map((i) => (
          <option key={i.id} value={i.name} />
        ))}
      </datalist>
    </>
  );
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
