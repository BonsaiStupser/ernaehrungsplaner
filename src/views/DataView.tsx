import { useRef, useState } from 'react';
import { download } from '../lib/format';
import { daysBetween, formatShort, todayIso } from '../lib/dates';
import { exportData, isAppData, useStore } from '../state/store';

/** Datum der letzten Sicherung; liegt bewusst außerhalb der Daten, damit ein Import es nicht überschreibt */
const BACKUP_KEY = 'ernaehrungsplaner-sicherung';
/** Nach so vielen Tagen erinnert die Datenseite an eine neue Sicherung */
const BACKUP_REMIND_DAYS = 14;

export function DataView() {
  const state = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastBackup, setLastBackup] = useState(() => localStorage.getItem(BACKUP_KEY));
  const today = todayIso();
  const backupAge = lastBackup ? daysBetween(lastBackup, today) : undefined;

  const doExport = () => {
    download(`ernaehrungsplaner-${today}.json`, JSON.stringify(exportData(), null, 2));
    localStorage.setItem(BACKUP_KEY, today);
    setLastBackup(today);
    setMessage({ ok: true, text: 'Sicherung heruntergeladen.' });
  };

  const doImport = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isAppData(data)) throw new Error('Die Datei ist keine Sicherung des Ernährungsplaners.');
      if (!confirm('Alle aktuellen Daten durch die Sicherung ersetzen?')) return;
      state.importData(data);
      setMessage({ ok: true, text: `Sicherung „${file.name}“ geladen.` });
    } catch (e) {
      setMessage({
        ok: false,
        text: e instanceof Error ? e.message : 'Import fehlgeschlagen.',
      });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const reset = () => {
    if (!confirm('Wirklich alles zurücksetzen? Eigene Rezepte, Pläne, Vorrat und Personendaten gehen verloren.'))
      return;
    state.reset();
    setMessage({ ok: true, text: 'Auf den Ausgangszustand zurückgesetzt.' });
  };

  const recipes = Object.values(state.recipes);
  const ingredients = Object.values(state.ingredients);
  const size = new Blob([localStorage.getItem('ernaehrungsplaner') ?? '']).size;

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Daten</h1>
          <p className="muted">
            Alle Daten bleiben in diesem Browser gespeichert (
            {(size / 1024).toLocaleString('de-DE', {
              maximumFractionDigits: 0,
            })}{' '}
            KB): Personen, Pläne, Vorrat und alle Rezepte und Zutaten. Nichts davon wird an einen Server geschickt. Mit
            einer Sicherung überträgst du alles auf ein anderes Gerät oder in einen anderen Browser.
          </p>
        </div>
      </header>

      {(backupAge === undefined || backupAge >= BACKUP_REMIND_DAYS) && (
        <p className="callout callout--warn">
          {lastBackup
            ? `Letzte Sicherung vor ${backupAge} Tagen (${formatShort(lastBackup)}).`
            : 'Noch keine Sicherung in diesem Browser.'}{' '}
          Die Daten liegen nur hier im Browser – wer den Verlauf oder die Website-Daten löscht, verliert sie. Am besten
          regelmäßig sichern und die Datei z. B. in die Cloud legen.
        </p>
      )}

      {message && (
        <p className={message.ok ? 'callout' : 'callout callout--error'} role="status">
          {message.text}
        </p>
      )}

      <div className="two-col">
        <section className="card">
          <h2>Sichern &amp; übertragen</h2>
          <dl className="stats">
            <div>
              <dt>Wochenpläne</dt>
              <dd>{Object.keys(state.plans).length}</dd>
            </div>
            <div>
              <dt>Rezepte</dt>
              <dd>
                {recipes.length}
                <small className="muted">
                  {' '}
                  ({recipes.filter((r) => r.origin === 'eigen' || r.modified).length} eigene/geänderte)
                </small>
              </dd>
            </div>
            <div>
              <dt>Zutaten</dt>
              <dd>
                {ingredients.length}
                <small className="muted">
                  {' '}
                  ({ingredients.filter((i) => i.custom || i.modified).length} eigene/geänderte)
                </small>
              </dd>
            </div>
            <div>
              <dt>Vorratsposten</dt>
              <dd>{state.pantry.length}</dd>
            </div>
          </dl>
          <div className="toolbar">
            <button type="button" className="btn btn--primary" onClick={doExport}>
              Sicherung herunterladen
            </button>
            <label className="btn">
              Sicherung laden …
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="visually-hidden"
                onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])}
              />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Zurücksetzen</h2>
          <p className="muted small">
            Stellt den 4-Wochen-Ausgangsplan, die mitgelieferten Rezepte und Zutaten und neutrale Startpersonen wieder
            her. Eigene und geänderte Rezepte gehen dabei verloren – vorher sichern.
          </p>
          <button type="button" className="btn btn--danger" onClick={reset}>
            Alles zurücksetzen
          </button>
        </section>

        <section className="card">
          <h2>Datenquellen</h2>
          <ul className="plain-list small">
            <li>
              Nährwerte: <a href="https://fdc.nal.usda.gov/">USDA FoodData Central</a> (SR Legacy, gemeinfrei), für
              deutsche Produkte angepasst.
            </li>
            <li>
              Übernommene Produkte: <a href="https://world.openfoodfacts.org/">Open Food Facts</a> (Lizenz{' '}
              <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>), Angaben der Hersteller ohne Gewähr.
              Abgefragt wird nur bei Suche oder Scan; dabei werden keine persönlichen Daten gesendet.
            </li>
            <li>Jodgehalte: Schätzwerte für Deutschland (Jodsalz, Seefisch, Milch).</li>
            <li>
              Referenzwerte: <a href="https://www.dge.de/wissenschaft/referenzwerte/">D-A-CH-Referenzwerte</a> der DGE,
              EFSA für EPA/DHA.
            </li>
            <li>Preise: Richtwerte, unter „Zutaten“ anpassbar.</li>
          </ul>
          <p className="muted small">Der Planer ersetzt keine ärztliche oder ernährungstherapeutische Beratung.</p>
        </section>
      </div>
    </div>
  );
}
