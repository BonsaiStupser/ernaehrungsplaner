/**
 * Automatischer Abgleich mit dem gemeinsamen Gist: beim Start, wenn die App wieder sichtbar wird, alle zwei Minuten
 * und kurz nach jeder Änderung. Haben beide Geräte seit dem letzten Abgleich etwas geändert, wird nichts
 * überschrieben – der Nutzer entscheidet, welcher Stand gilt.
 */
import { create } from 'zustand';
import {
  SyncError,
  createGist,
  dataFingerprint,
  decide,
  decodeSetup,
  encodeSetup,
  expandData,
  makePayload,
  readGist,
  writeGist,
  type SyncPayload,
} from '../lib/sync';
import { DATA_VERSION, exportData, normalizeData, useStore } from './store';

/** Liegt bewusst außerhalb der Daten: Import und Zurücksetzen ändern die Sync-Einstellung nicht. */
export const SYNC_KEY = 'ernaehrungsplaner-sync';
const PUSH_DELAY_MS = 2000;
const POLL_MS = 120_000;

export interface SyncConfig {
  token: string;
  gistId: string;
  device: string;
  /** rev des Stands, den dieses Gerät zuletzt geholt oder hochgeladen hat */
  knownRev?: string;
  /** Fingerabdruck der Daten nach dem letzten Abgleich */
  syncedHash?: string;
  lastSyncAt?: string;
}

export type SyncState = 'off' | 'idle' | 'syncing' | 'error' | 'conflict';

interface SyncStatus {
  state: SyncState;
  message?: string;
  lastSyncAt?: string;
  device?: string;
  /** Bei Konflikt: Stand im Gist */
  remote?: { device: string; savedAt: string };
}

export function loadConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    const c = raw ? (JSON.parse(raw) as SyncConfig) : null;
    return c?.token && c.gistId ? c : null;
  } catch {
    return null;
  }
}

function saveConfig(c: SyncConfig | null) {
  if (c) localStorage.setItem(SYNC_KEY, JSON.stringify(c));
  else localStorage.removeItem(SYNC_KEY);
}

function initialStatus(): SyncStatus {
  const c = loadConfig();
  return c ? { state: 'idle', lastSyncAt: c.lastSyncAt, device: c.device } : { state: 'off' };
}

export const useSyncStatus = create<SyncStatus>(() => initialStatus());

const setStatus = (s: SyncStatus) => useSyncStatus.setState(s, true);

/** Gerätename als Vorschlag */
export function defaultDeviceName(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  return 'Computer';
}

let applying = false;
let conflictRemote: SyncPayload | null = null;

function apply(c: SyncConfig, remote: SyncPayload) {
  applying = true;
  try {
    useStore.getState().importData(expandData(remote.data));
  } finally {
    applying = false;
  }
  finish({ ...c, knownRev: remote.rev, syncedHash: dataFingerprint(exportData()) });
}

async function push(c: SyncConfig) {
  const data = exportData();
  const payload = makePayload(data, DATA_VERSION, c.device);
  await writeGist(c.token, c.gistId, payload);
  finish({ ...c, knownRev: payload.rev, syncedHash: dataFingerprint(data) });
}

function finish(c: SyncConfig) {
  const next = { ...c, lastSyncAt: new Date().toISOString() };
  saveConfig(next);
  conflictRemote = null;
  setStatus({ state: 'idle', lastSyncAt: next.lastSyncAt, device: next.device });
}

const tooNew = (remote: SyncPayload) =>
  remote.version > DATA_VERSION
    ? 'Das andere Gerät nutzt eine neuere App-Version. Bitte die App neu laden, dann wird abgeglichen.'
    : '';

async function run(): Promise<void> {
  const c = loadConfig();
  if (!c) return setStatus({ state: 'off' });
  setStatus({ ...useSyncStatus.getState(), state: 'syncing', message: undefined, device: c.device });
  try {
    const remote = await readGist(c.token, c.gistId);
    const localHash = dataFingerprint(exportData());
    const action = decide({ localHash, syncedHash: c.syncedHash, remoteRev: remote?.rev, knownRev: c.knownRev });
    // Beide geändert, aber gleich (z. B. nach einem App-Update auf beiden Geräten): kein Konflikt
    if (
      action === 'conflict' &&
      !tooNew(remote!) &&
      dataFingerprint(normalizeData(expandData(remote!.data))) === localHash
    )
      return finish({ ...c, knownRev: remote!.rev, syncedHash: localHash });
    if (remote && (action === 'pull' || action === 'conflict') && tooNew(remote))
      return setStatus({ state: 'error', message: tooNew(remote), lastSyncAt: c.lastSyncAt, device: c.device });
    if (action === 'push') await push(c);
    else if (action === 'pull') apply(c, remote!);
    else if (action === 'conflict') {
      conflictRemote = remote;
      setStatus({
        state: 'conflict',
        lastSyncAt: c.lastSyncAt,
        device: c.device,
        remote: { device: remote!.device, savedAt: remote!.savedAt },
      });
    } else finish(c);
  } catch (e) {
    setStatus({
      state: 'error',
      message: e instanceof SyncError ? e.message : 'Abgleich fehlgeschlagen.',
      lastSyncAt: c.lastSyncAt,
      device: c.device,
    });
  }
}

let inflight: Promise<void> | null = null;
let again = false;

/** Jetzt abgleichen; läuft schon ein Abgleich, folgt direkt danach ein weiterer. */
export function syncNow(): Promise<void> {
  if (inflight) {
    again = true;
    return inflight;
  }
  inflight = run().finally(() => {
    inflight = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return inflight;
}

/** Konflikt auflösen: eigenen Stand hochladen oder den Stand aus dem Gist übernehmen. */
export async function resolveConflict(keep: 'mine' | 'theirs'): Promise<void> {
  const c = loadConfig();
  const remote = conflictRemote;
  if (!c || !remote) return;
  try {
    if (keep === 'theirs') {
      const msg = tooNew(remote);
      if (msg) return setStatus({ state: 'error', message: msg, device: c.device });
      apply(c, remote);
    } else await push({ ...c, knownRev: remote.rev });
  } catch (e) {
    setStatus({ state: 'error', message: e instanceof SyncError ? e.message : 'Abgleich fehlgeschlagen.' });
  }
}

/** Neuen gemeinsamen Stand anlegen (erstes Gerät). */
export async function setupNew(token: string, device: string): Promise<void> {
  const data = exportData();
  const payload = makePayload(data, DATA_VERSION, device);
  const gistId = await createGist(token.trim(), payload);
  finish({ token: token.trim(), gistId, device, knownRev: payload.rev, syncedHash: dataFingerprint(data) });
}

/** Mit vorhandenem Stand verbinden (zweites Gerät); danach fragt die App, welcher Stand gilt. */
export async function connect(code: string, device: string): Promise<void> {
  const setup = decodeSetup(code);
  if (!setup) throw new SyncError('Der Einrichtungscode ist ungültig.');
  await readGist(setup.token, setup.gistId);
  saveConfig({ ...setup, device });
  await syncNow();
}

export function setupCode(): string | null {
  const c = loadConfig();
  return c ? encodeSetup(c) : null;
}

export function renameDevice(device: string) {
  const c = loadConfig();
  if (!c) return;
  saveConfig({ ...c, device });
  useSyncStatus.setState({ device });
}

/** Sync auf diesem Gerät beenden (der Gist bleibt bestehen). */
export function disconnect() {
  saveConfig(null);
  conflictRemote = null;
  setStatus({ state: 'off' });
}

let started = false;

/** Einmal beim Start der App aufrufen. */
export function startSync() {
  if (started || typeof window === 'undefined') return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  useStore.subscribe(() => {
    if (applying || !loadConfig()) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), PUSH_DELAY_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (!loadConfig()) return;
    if (document.visibilityState === 'visible') void syncNow();
    // Beim Verlassen ausstehende Änderungen sofort hochladen
    else if (timer) {
      clearTimeout(timer);
      timer = undefined;
      void syncNow();
    }
  });
  window.addEventListener('online', () => loadConfig() && void syncNow());
  setInterval(() => {
    if (document.visibilityState === 'visible' && loadConfig()) void syncNow();
  }, POLL_MS);
  if (loadConfig()) void syncNow();
}
