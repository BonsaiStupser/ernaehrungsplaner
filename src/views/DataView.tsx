import { useRef, useState } from 'react';
import { Field, Fold, PageHeader, Tabs, Titled } from '../components/ui';
import { download } from '../lib/format';
import { daysBetween, formatShort, todayIso } from '../lib/dates';
import type { Choice } from '../lib/merge';
import { SyncError } from '../lib/sync';
import { exportData, isAppData, useStore } from '../state/store';
import {
  connect,
  defaultDeviceName,
  disconnect,
  renameDevice,
  resolveConflict,
  resolveMerge,
  setupCode,
  setupNew,
  syncNow,
  useSyncStatus,
} from '../state/sync';

/** Datum der letzten Sicherung; liegt bewusst außerhalb der Daten, damit ein Import es nicht überschreibt */
const BACKUP_KEY = 'ernaehrungsplaner-sicherung';
/** Nach so vielen Tagen erinnert die Datenseite an eine neue Sicherung (nur ohne Sync) */
const BACKUP_REMIND_DAYS = 14;

type Message = { ok: boolean; text: string } | null;

/** „heute 14:05“ bzw. „3.12. 14:05“ */
function when(iso: string | undefined): string {
  if (!iso) return 'noch nie';
  const d = new Date(iso);
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const day = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
  return d.toDateString() === new Date().toDateString() ? `heute ${time}` : `${day} ${time}`;
}

export function DataView() {
  const state = useStore();
  const sync = useSyncStatus();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Message>(null);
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
  const ownRecipes = recipes.filter((r) => r.origin === 'eigen' || r.modified).length;
  const ownIngredients = ingredients.filter((i) => i.custom || i.modified).length;

  return (
    <div className="page">
      <PageHeader
        title="Daten"
        info={
          <p>
            Alle Daten liegen in diesem Browser ({Math.round(size / 1024)} KB). Mit dem Sync nutzt ihr auf zwei Geräten
            denselben Stand; eine Sicherung überträgt alles als Datei.
          </p>
        }
      />

      {message && (
        <p className={message.ok ? 'callout' : 'callout callout--error'} role="status">
          {message.text}
        </p>
      )}

      <div className="two-col">
        <SyncCard onMessage={setMessage} />

        <section className="card" aria-labelledby="sicherung">
          <Titled
            id="sicherung"
            title="Sicherung"
            info={
              <p>
                Eine Sicherung enthält alles: Personen, Pläne, Vorrat, Rezepte und Zutaten. Wer Verlauf oder
                Website-Daten löscht, verliert die Daten im Browser – ohne Sync am besten regelmäßig sichern.
              </p>
            }
          />
          <p className="muted small">
            {Object.keys(state.plans).length} Wochen · {recipes.length} Rezepte ({ownRecipes} eigene) ·{' '}
            {ingredients.length} Zutaten ({ownIngredients} eigene) · {state.pantry.length} im Vorrat
          </p>
          {sync.state === 'off' && (backupAge === undefined || backupAge >= BACKUP_REMIND_DAYS) && (
            <p className="callout callout--warn small">
              {lastBackup
                ? `Letzte Sicherung vor ${backupAge} Tagen (${formatShort(lastBackup)}).`
                : 'Noch keine Sicherung.'}
            </p>
          )}
          <div className="btn-row">
            <button type="button" className="btn btn--primary" onClick={doExport}>
              Herunterladen
            </button>
            <label className="btn">
              Laden …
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

        <Fold className="card" title="Zurücksetzen">
          <p className="muted small">
            Stellt Ausgangsplan, mitgelieferte Rezepte und Zutaten und neutrale Startpersonen wieder her. Eigenes geht
            verloren – vorher sichern.
          </p>
          <button type="button" className="btn btn--danger" onClick={reset}>
            Alles zurücksetzen
          </button>
        </Fold>

        <Fold className="card" title="Datenquellen">
          <ul className="plain-list small">
            <li>
              Nährwerte: <a href="https://fdc.nal.usda.gov/">USDA FoodData Central</a> (SR Legacy, gemeinfrei), für
              deutsche Produkte angepasst.
            </li>
            <li>
              Übernommene Produkte: <a href="https://world.openfoodfacts.org/">Open Food Facts</a> (Lizenz{' '}
              <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>), Angaben der Hersteller ohne Gewähr.
              Abgefragt wird nur bei Suche oder Scan.
            </li>
            <li>Jodgehalte: Schätzwerte für Deutschland (Jodsalz, Seefisch, Milch).</li>
            <li>
              Referenzwerte: <a href="https://www.dge.de/wissenschaft/referenzwerte/">D-A-CH-Referenzwerte</a> der DGE,
              EFSA für EPA/DHA.
            </li>
            <li>Preise: Richtwerte (günstigster üblicher Preis), unter „Zutaten“ anpassbar.</li>
          </ul>
          <p className="muted small">Der Planer ersetzt keine ärztliche oder ernährungstherapeutische Beratung.</p>
        </Fold>
      </div>
    </div>
  );
}

/**
 * Konflikt beim Zusammenführen: Für jede Stelle, die beide Geräte unterschiedlich geändert haben, wählt der Nutzer
 * eine Seite. Alle anderen Änderungen beider Geräte werden ohnehin übernommen.
 */
function MergeConflicts({
  conflicts,
  remoteDevice,
}: {
  conflicts: { key: string; what: string; mine: string; theirs: string }[];
  remoteDevice: string;
}) {
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const all = (choice: Choice) => setChoices(Object.fromEntries(conflicts.map((c) => [c.key, choice])));
  const complete = conflicts.every((c) => choices[c.key]);
  const apply = async () => {
    setBusy(true);
    try {
      await resolveMerge(choices);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="callout callout--warn sync-merge">
      <p>
        Alle anderen Änderungen beider Geräte werden übernommen.{' '}
        {conflicts.length === 1 ? 'Diese Stelle' : 'Diese Stellen'} haben beide geändert – was soll gelten?
      </p>
      <ul className="merge-list">
        {conflicts.map((c) => (
          <li key={c.key}>
            <strong>{c.what}</strong>
            {(['mine', 'theirs'] as const).map((side) => (
              <label key={side} className="check">
                <input
                  type="radio"
                  name={c.key}
                  checked={choices[c.key] === side}
                  onChange={() => setChoices((x) => ({ ...x, [c.key]: side }))}
                />
                <span>
                  {side === 'mine' ? c.mine : c.theirs}{' '}
                  <span className="muted">({side === 'mine' ? 'dieses Gerät' : remoteDevice})</span>
                </span>
              </label>
            ))}
          </li>
        ))}
      </ul>
      <div className="btn-row btn-row--stack">
        {conflicts.length > 1 && (
          <>
            <button type="button" className="btn" onClick={() => all('mine')}>
              Überall meins
            </button>
            <button type="button" className="btn" onClick={() => all('theirs')}>
              Überall „{remoteDevice}“
            </button>
          </>
        )}
        <button type="button" className="btn btn--primary" disabled={!complete || busy} onClick={() => void apply()}>
          {busy ? 'Einen Moment …' : 'Übernehmen'}
        </button>
      </div>
    </div>
  );
}

/** Gemeinsamer Stand über einen geheimen GitHub Gist: einrichten, verbinden, Status und Konflikte. */
function SyncCard({ onMessage }: { onMessage: (m: Message) => void }) {
  const sync = useSyncStatus();
  const [mode, setMode] = useState<'neu' | 'code'>('neu');
  const [token, setToken] = useState('');
  const [code, setCode] = useState('');
  const [device, setDevice] = useState(defaultDeviceName);
  const [busy, setBusy] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const run = async (task: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await task();
      onMessage({ ok: true, text: ok });
    } catch (e) {
      onMessage({ ok: false, text: e instanceof SyncError ? e.message : 'Das hat nicht geklappt.' });
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    const c = setupCode();
    if (!c) return;
    try {
      await navigator.clipboard.writeText(c);
      onMessage({ ok: true, text: 'Einrichtungscode kopiert – auf dem anderen Gerät unter „Daten“ einfügen.' });
    } catch {
      setShowCode(true);
    }
  };

  const info = (
    <>
      <p>
        Beide Geräte teilen einen Stand, der in einem geheimen Gist in deinem GitHub-Konto liegt. Abgeglichen wird
        automatisch beim Öffnen und kurz nach jeder Änderung. Haben beide Geräte gleichzeitig etwas geändert, fragt die
        App, welcher Stand gilt.
      </p>
      <ol className="small">
        <li>
          Auf{' '}
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
            github.com → Fine-grained token
          </a>{' '}
          einen Token anlegen: unter „Account permissions“ nur <strong>Gists: Read and write</strong>.
        </li>
        <li>Hier „Neu einrichten“ mit dem Token.</li>
        <li>„Code kopieren“ und auf dem zweiten Gerät unter „Mit Code verbinden“ einfügen.</li>
      </ol>
      <p className="small">
        Der Token liegt nur im Browser der beiden Geräte und erlaubt ausschließlich, Gists zu lesen und zu schreiben.
      </p>
    </>
  );

  if (sync.state === 'off')
    return (
      <section className="card" aria-labelledby="sync">
        <Titled id="sync" title="Sync zwischen Geräten" info={info} />
        <Tabs
          label="Sync einrichten"
          value={mode}
          onChange={setMode}
          fill
          options={[
            { value: 'neu', label: 'Neu einrichten' },
            { value: 'code', label: 'Mit Code verbinden' },
          ]}
        />
        <form
          className="form-rows"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'neu')
              void run(() => setupNew(token, device.trim() || defaultDeviceName()), 'Sync eingerichtet.');
            else void run(() => connect(code, device.trim() || defaultDeviceName()), 'Verbunden.');
          }}
        >
          {mode === 'neu' ? (
            <Field label="GitHub-Token">
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="github_pat_…"
                />
              )}
            </Field>
          ) : (
            <Field label="Einrichtungscode">
              {(id) => (
                <input
                  id={id}
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="EP1.…"
                />
              )}
            </Field>
          )}
          <Field label="Name dieses Geräts">
            {(id) => <input id={id} value={device} onChange={(e) => setDevice(e.target.value)} />}
          </Field>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || (mode === 'neu' ? !token.trim() : !code.trim())}
          >
            {busy ? 'Einen Moment …' : mode === 'neu' ? 'Einrichten' : 'Verbinden'}
          </button>
        </form>
      </section>
    );

  return (
    <section className="card" aria-labelledby="sync">
      <Titled id="sync" title="Sync zwischen Geräten" info={info} />
      <p className={`sync-status sync-status--${sync.state}`} role="status">
        {sync.state === 'syncing'
          ? 'Gleiche ab …'
          : sync.state === 'error'
            ? sync.message
            : sync.state === 'conflict'
              ? sync.conflicts
                ? 'Beide Geräte haben dieselbe Stelle geändert.'
                : 'Beide Geräte haben etwas geändert.'
              : `Abgeglichen ${when(sync.lastSyncAt)}`}
      </p>
      {sync.state === 'conflict' && sync.remote && sync.conflicts && (
        <MergeConflicts
          key={sync.conflicts.map((c) => c.key).join('|')}
          conflicts={sync.conflicts}
          remoteDevice={sync.remote.device}
        />
      )}
      {sync.state === 'conflict' && sync.remote && !sync.conflicts && (
        <div className="callout callout--warn">
          <p>
            Welcher Stand soll gelten? Der andere ist von „{sync.remote.device}“ ({when(sync.remote.savedAt)}). Der
            nicht gewählte wird überschrieben.
          </p>
          <div className="btn-row btn-row--stack">
            <button type="button" className="btn btn--primary" onClick={() => void resolveConflict('theirs')}>
              Anderen übernehmen
            </button>
            <button type="button" className="btn" onClick={() => void resolveConflict('mine')}>
              Meinen behalten
            </button>
          </div>
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => void syncNow()} disabled={sync.state === 'syncing'}>
          Jetzt abgleichen
        </button>
        <button type="button" className="btn" onClick={() => void copyCode()}>
          Code kopieren
        </button>
      </div>
      {showCode && (
        <input
          className="mt"
          readOnly
          aria-label="Einrichtungscode"
          value={setupCode() ?? ''}
          onFocus={(e) => e.target.select()}
        />
      )}
      <details className="mt">
        <summary>Einstellungen</summary>
        <div className="form-rows">
          <Field label="Name dieses Geräts">
            {(id) => (
              <input
                id={id}
                defaultValue={sync.device}
                onBlur={(e) => e.target.value.trim() && renameDevice(e.target.value.trim())}
              />
            )}
          </Field>
        </div>
        <button
          type="button"
          className="link small"
          onClick={() => {
            if (!confirm('Sync auf diesem Gerät beenden? Die Daten hier und im Gist bleiben erhalten.')) return;
            disconnect();
            onMessage({ ok: true, text: 'Sync beendet.' });
          }}
        >
          Sync auf diesem Gerät beenden
        </button>
      </details>
    </section>
  );
}
