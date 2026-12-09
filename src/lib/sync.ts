/**
 * Abgleich zwischen Geräten über einen geheimen GitHub Gist (reine Funktionen, ohne Zustand).
 *
 * Im Gist liegt eine Datei mit dem gemeinsamen Stand. Unveränderte Basisrezepte und -zutaten werden weggelassen –
 * sie kommen aus den Startdaten der App –, damit der Gist klein bleibt. Jede Version trägt eine zufällige Kennung
 * (rev); daran erkennt ein Gerät, ob der Stand im Gist neu ist.
 */
import { seedIngredientMap, seedRecipeMap } from '../data/seed';
import type { AppData } from '../state/store';
import type { Ingredient, Recipe } from '../types';

export const SYNC_FILE = 'ernaehrungsplaner.json';
/** Sync-Einstellung im localStorage; liegt bewusst außerhalb der Daten (Import und Zurücksetzen ändern sie nicht). */
export const SYNC_KEY = 'ernaehrungsplaner-sync';
/** Letzter gemeinsamer Stand (kompakt) – Grundlage zum Zusammenführen bei gleichzeitigen Änderungen */
export const SYNC_BASE_KEY = 'ernaehrungsplaner-sync-base';
const APP_ID = 'ernaehrungsplaner';
const API = 'https://api.github.com';

/** Gemeinsamer Stand ohne unveränderte Startdaten */
export type CompactData = Omit<AppData, 'recipes' | 'ingredients'> & {
  recipes: Recipe[];
  ingredients: Ingredient[];
};

export interface SyncPayload {
  app: typeof APP_ID;
  format: 1;
  /** DATA_VERSION der App, die gespeichert hat */
  version: number;
  /** zufällige Kennung dieser Version */
  rev: string;
  savedAt: string;
  /** Name des Geräts, das gespeichert hat */
  device: string;
  data: CompactData;
}

const isOwn = (r: Recipe) => r.origin === 'eigen' || !!r.modified;
const isOwnIngredient = (i: Ingredient) => !!i.custom || !!i.modified;

export function compactData(data: AppData): CompactData {
  return {
    ...data,
    recipes: Object.values(data.recipes).filter(isOwn),
    ingredients: Object.values(data.ingredients).filter(isOwnIngredient),
  };
}

/** Startdaten ergänzen: Basisrezepte und -zutaten aus der App, eigene und geänderte aus dem Gist. */
export function expandData(data: CompactData): AppData {
  const recipes = seedRecipeMap();
  for (const r of data.recipes) recipes[r.id] = r;
  const ingredients = seedIngredientMap();
  for (const i of data.ingredients) ingredients[i.id] = i;
  return { ...data, recipes, ingredients };
}

/** Kurzer Fingerabdruck (FNV-1a, 2 × 32 Bit), um lokale Änderungen zu erkennen. */
export function fingerprint(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x01000193) ^ (b >>> 13);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

export function dataFingerprint(data: AppData): string {
  return fingerprint(JSON.stringify(compactData(data)));
}

/**
 * Nach einem App-Update werden die gespeicherten Daten beim Start auf die neue Version gebracht. Das ist keine
 * Änderung des Nutzers: Waren die Daten vorher abgeglichen, gilt der neue Stand ebenfalls als abgeglichen. Sonst
 * sähe der Abgleich hier eine Änderung, und eine echte Änderung auf dem anderen Gerät ergäbe einen Konflikt –
 * obwohl der fremde Stand beim Übernehmen genauso auf die neue Version gebracht wird.
 */
export function keepSyncedAcrossUpgrade(before: AppData, after: AppData): void {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    const config = raw ? (JSON.parse(raw) as { syncedHash?: string }) : null;
    if (!config?.syncedHash || config.syncedHash !== dataFingerprint(before)) return;
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...config, syncedHash: dataFingerprint(after) }));
  } catch {
    // Ohne localStorage oder mit beschädigter Einstellung: Abgleich wie bisher
  }
}

/** Gemeinsamen Stand nach einem Abgleich merken. Passt er nicht in den Speicher, wird ohne ihn abgeglichen. */
export function saveBase(data: AppData | null): void {
  try {
    if (data) localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(compactData(data)));
    else localStorage.removeItem(SYNC_BASE_KEY);
  } catch {
    try {
      localStorage.removeItem(SYNC_BASE_KEY);
    } catch {
      // kein localStorage
    }
  }
}

export function hasBase(): boolean {
  try {
    return localStorage.getItem(SYNC_BASE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Letzter gemeinsamer Stand, noch in der Datenversion, mit der er gespeichert wurde */
export function loadBase(): AppData | null {
  try {
    const raw = localStorage.getItem(SYNC_BASE_KEY);
    return raw ? expandData(JSON.parse(raw) as CompactData) : null;
  } catch {
    return null;
  }
}

export type SyncAction = 'noop' | 'pull' | 'push' | 'conflict';

/**
 * Was zu tun ist: Hat sich hier etwas geändert (seit dem letzten Abgleich)? Ist der Stand im Gist neu?
 * Beides zugleich ist ein Konflikt – dann entscheidet der Nutzer.
 */
export function decide(s: {
  localHash: string;
  syncedHash: string | undefined;
  remoteRev: string | undefined;
  knownRev: string | undefined;
}): SyncAction {
  const localChanged = s.localHash !== s.syncedHash;
  const remoteChanged = s.remoteRev !== s.knownRev;
  if (!remoteChanged) return localChanged ? 'push' : 'noop';
  return localChanged ? 'conflict' : 'pull';
}

export function newRev(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function makePayload(data: AppData, version: number, device: string): SyncPayload {
  return {
    app: APP_ID,
    format: 1,
    version,
    rev: newRev(),
    savedAt: new Date().toISOString(),
    device,
    data: compactData(data),
  };
}

export function isPayload(x: unknown): x is SyncPayload {
  if (!x || typeof x !== 'object') return false;
  const p = x as Partial<SyncPayload>;
  return p.app === APP_ID && typeof p.rev === 'string' && !!p.data && Array.isArray(p.data.persons);
}

/* ---------- Einrichtungscode ---------- */

const CODE_PREFIX = 'EP1.';

/** Code zum Weitergeben an das zweite Gerät (enthält Token und Gist-ID). */
export function encodeSetup(s: { token: string; gistId: string }): string {
  const json = JSON.stringify({ t: s.token, g: s.gistId });
  return CODE_PREFIX + btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSetup(code: string): { token: string; gistId: string } | null {
  const c = code.trim();
  if (!c.startsWith(CODE_PREFIX)) return null;
  try {
    const b64 = c.slice(CODE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const { t, g } = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    return typeof t === 'string' && typeof g === 'string' && t && g ? { token: t, gistId: g } : null;
  } catch {
    return null;
  }
}

/* ---------- GitHub-Gist-Schnittstelle ---------- */

export class SyncError extends Error {}

function errorFor(status: number): SyncError {
  if (status === 401) return new SyncError('Der Token ist ungültig oder abgelaufen.');
  if (status === 403 || status === 429)
    return new SyncError('Keine Berechtigung (Token braucht „Gists: Lesen und Schreiben“) oder Abfragelimit erreicht.');
  if (status === 404) return new SyncError('Gist nicht gefunden – Einrichtungscode oder Token prüfen.');
  return new SyncError(`GitHub antwortet mit Fehler ${status}.`);
}

async function request(token: string, path: string, init: RequestInit = {}): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new SyncError('Keine Verbindung zu GitHub.');
  }
  if (!res.ok) throw errorFor(res.status);
  return res.json();
}

interface GistResponse {
  id: string;
  files: Record<string, { content?: string; truncated?: boolean; raw_url?: string } | null>;
}

/** Stand aus dem Gist lesen; null, wenn der Gist (noch) keine Daten enthält. */
export async function readGist(token: string, gistId: string): Promise<SyncPayload | null> {
  const gist = (await request(token, `/gists/${encodeURIComponent(gistId)}`)) as GistResponse;
  const file = gist.files?.[SYNC_FILE];
  if (!file) return null;
  let content = file.content ?? '';
  // Große Dateien liefert die API gekürzt; dann die Rohdatei laden
  if (file.truncated && file.raw_url) {
    try {
      content = await (await fetch(file.raw_url, { cache: 'no-store' })).text();
    } catch {
      throw new SyncError('Keine Verbindung zu GitHub.');
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new SyncError('Die Datei im Gist ist beschädigt.');
  }
  if (!isPayload(parsed)) throw new SyncError('Der Gist enthält keine Daten des Ernährungsplaners.');
  return parsed;
}

const body = (payload: SyncPayload) => ({ [SYNC_FILE]: { content: JSON.stringify(payload) } });

/** Neuen geheimen Gist anlegen; gibt seine ID zurück. */
export async function createGist(token: string, payload: SyncPayload): Promise<string> {
  const gist = (await request(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({ description: 'Ernährungsplaner – gemeinsamer Stand', public: false, files: body(payload) }),
  })) as GistResponse;
  return gist.id;
}

export async function writeGist(token: string, gistId: string, payload: SyncPayload): Promise<void> {
  await request(token, `/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: body(payload) }),
  });
}
