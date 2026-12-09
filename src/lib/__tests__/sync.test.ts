import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEED_INGREDIENTS, SEED_RECIPES } from '../../data/seed';
import { initialData } from '../../state/store';
import {
  SYNC_FILE,
  SyncError,
  compactData,
  dataFingerprint,
  decide,
  decodeSetup,
  encodeSetup,
  expandData,
  makePayload,
  readGist,
  writeGist,
} from '../sync';

describe('Kompakter Stand für den Gist', () => {
  it('lässt unveränderte Startdaten weg und ergänzt sie wieder', () => {
    const data = initialData();
    const compact = compactData(data);
    expect(compact.recipes).toEqual([]);
    expect(compact.ingredients).toEqual([]);
    expect(expandData(compact)).toEqual(data);
  });

  it('behält eigene, geänderte und ausgeblendete Rezepte und eigene Zutaten', () => {
    const data = initialData();
    const base = SEED_RECIPES[0];
    data.recipes[base.id] = { ...base, name: 'Geändert', modified: true };
    data.recipes['eigen-1'] = { ...base, id: 'eigen-1', origin: 'eigen' };
    data.hiddenRecipes = [SEED_RECIPES[1].id];
    const ing = SEED_INGREDIENTS[0];
    data.ingredients['eigene-zutat'] = { ...ing, id: 'eigene-zutat', custom: true };
    const compact = compactData(data);
    expect(compact.recipes.map((r) => r.id).sort()).toEqual([base.id, 'eigen-1'].sort());
    expect(compact.ingredients.map((i) => i.id)).toEqual(['eigene-zutat']);
    const back = expandData(JSON.parse(JSON.stringify(compact)));
    expect(back.recipes[base.id].name).toBe('Geändert');
    expect(back.recipes[SEED_RECIPES[1].id]).toEqual(SEED_RECIPES[1]);
    expect(back.hiddenRecipes).toEqual([SEED_RECIPES[1].id]);
    expect(dataFingerprint(back)).toBe(dataFingerprint(data));
  });

  it('erkennt Änderungen am Fingerabdruck', () => {
    const a = initialData();
    const b = initialData();
    expect(dataFingerprint(a)).toBe(dataFingerprint(b));
    b.favorites = ['x'];
    expect(dataFingerprint(a)).not.toBe(dataFingerprint(b));
  });
});

describe('Entscheidung beim Abgleich', () => {
  const at = (localHash: string, remoteRev?: string) =>
    decide({ localHash, syncedHash: 'h1', remoteRev, knownRev: 'r1' });
  it('tut nichts, lädt hoch, holt oder meldet einen Konflikt', () => {
    expect(at('h1', 'r1')).toBe('noop');
    expect(at('h2', 'r1')).toBe('push');
    expect(at('h1', 'r2')).toBe('pull');
    expect(at('h2', 'r2')).toBe('conflict');
  });
  it('fragt beim ersten Verbinden nach, wenn es schon einen Stand gibt', () => {
    expect(decide({ localHash: 'h', syncedHash: undefined, remoteRev: 'r', knownRev: undefined })).toBe('conflict');
    expect(decide({ localHash: 'h', syncedHash: undefined, remoteRev: undefined, knownRev: undefined })).toBe('push');
  });
});

describe('Einrichtungscode', () => {
  it('enthält Token und Gist-ID', () => {
    const code = encodeSetup({ token: 'github_pat_abc+/=', gistId: 'f00' });
    expect(code.startsWith('EP1.')).toBe(true);
    expect(code).not.toMatch(/[+/=]/);
    expect(decodeSetup(`  ${code}\n`)).toEqual({ token: 'github_pat_abc+/=', gistId: 'f00' });
  });
  it('lehnt Unsinn ab', () => {
    expect(decodeSetup('hallo')).toBeNull();
    expect(decodeSetup('EP1.%%%')).toBeNull();
    expect(decodeSetup(`EP1.${btoa('{"t":""}')}`)).toBeNull();
  });
});

describe('GitHub Gist', () => {
  afterEach(() => vi.unstubAllGlobals());
  const payload = makePayload(initialData(), 7, 'iPhone');
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('liest den Stand und lädt gekürzte Dateien nach', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.startsWith('https://api.github.com/gists/g1'))
        return json({ id: 'g1', files: { [SYNC_FILE]: { truncated: true, content: '{', raw_url: 'https://raw/x' } } });
      return new Response(JSON.stringify(payload));
    });
    vi.stubGlobal('fetch', fetchMock);
    const remote = await readGist('t', 'g1');
    expect(remote?.rev).toBe(payload.rev);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const init = fetchMock.mock.calls[0][1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t');
  });

  it('liefert null für einen leeren Gist', async () => {
    vi.stubGlobal('fetch', async () => json({ id: 'g1', files: {} }));
    expect(await readGist('t', 'g1')).toBeNull();
  });

  it('übersetzt Fehler', async () => {
    vi.stubGlobal('fetch', async () => json({}, 401));
    await expect(readGist('t', 'g1')).rejects.toThrow(/Token/);
    vi.stubGlobal('fetch', async () => json({}, 404));
    await expect(writeGist('t', 'g1', payload)).rejects.toThrow(/nicht gefunden/);
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline');
    });
    await expect(readGist('t', 'g1')).rejects.toBeInstanceOf(SyncError);
  });
});
