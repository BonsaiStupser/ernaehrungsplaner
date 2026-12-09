import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_FILE, SYNC_KEY, dataFingerprint, makePayload, type SyncPayload } from '../../lib/sync';
import { DATA_VERSION, exportData, initialData, migrateStored, useStore } from '../store';
import { connect, disconnect, loadConfig, resolveConflict, setupCode, setupNew, syncNow, useSyncStatus } from '../sync';

/** Ein Gist im Speicher, der die GitHub-API nachahmt. */
function fakeGist() {
  const gist: { content: string | null; writes: number } = { content: null, writes: 0 };
  const respond = (status = 200) =>
    new Response(JSON.stringify({ id: 'g1', files: gist.content ? { [SYNC_FILE]: { content: gist.content } } : {} }), {
      status,
    });
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST' || init?.method === 'PATCH') {
      gist.content = JSON.parse(String(init.body)).files[SYNC_FILE].content;
      gist.writes++;
    }
    return respond();
  });
  return {
    gist,
    remote: () => JSON.parse(gist.content!) as SyncPayload,
    /** Das andere Gerät speichert einen Stand */
    otherDevice: (change: (d: ReturnType<typeof initialData>) => void) => {
      const data = initialData();
      change(data);
      gist.content = JSON.stringify(makePayload(data, DATA_VERSION, 'Android'));
    },
  };
}

describe('Sync-Ablauf', () => {
  beforeEach(() => {
    useStore.getState().reset();
    disconnect();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('richtet ein, lädt Änderungen hoch und holt fremde Änderungen', async () => {
    const g = fakeGist();
    await setupNew('tok', 'iPhone');
    expect(loadConfig()).toMatchObject({ token: 'tok', gistId: 'g1', device: 'iPhone' });
    expect(g.remote().device).toBe('iPhone');

    useStore.getState().toggleFavorite('a');
    await syncNow();
    expect(g.remote().data.favorites).toEqual(['a']);
    expect(useSyncStatus.getState().state).toBe('idle');

    g.otherDevice((d) => (d.favorites = ['b']));
    await syncNow();
    expect(useStore.getState().favorites).toEqual(['b']);

    const writes = g.gist.writes;
    await syncNow();
    expect(g.gist.writes).toBe(writes);
  });

  it('fragt bei gleichzeitigen Änderungen und übernimmt die Wahl', async () => {
    const g = fakeGist();
    await setupNew('tok', 'iPhone');
    useStore.getState().toggleFavorite('mein');
    g.otherDevice((d) => (d.favorites = ['dein']));
    await syncNow();
    expect(useSyncStatus.getState()).toMatchObject({ state: 'conflict', remote: { device: 'Android' } });
    expect(useStore.getState().favorites).toEqual(['mein']);

    await resolveConflict('theirs');
    expect(useStore.getState().favorites).toEqual(['dein']);
    expect(useSyncStatus.getState().state).toBe('idle');

    useStore.getState().toggleFavorite('mein');
    g.otherDevice((d) => (d.favorites = ['anders']));
    await syncNow();
    await resolveConflict('mine');
    expect(g.remote().data.favorites).toEqual(['dein', 'mein']);
  });

  it('verbindet ein zweites Gerät per Code; gleicher Stand ist kein Konflikt', async () => {
    const g = fakeGist();
    await setupNew('tok', 'iPhone');
    const code = setupCode()!;
    disconnect();
    await connect(code, 'Android');
    expect(loadConfig()?.device).toBe('Android');
    expect(useSyncStatus.getState().state).toBe('idle');
    expect(exportData().favorites).toEqual(g.remote().data.favorites);
  });

  it('wertet das Anpassen der Daten nach einem App-Update nicht als eigene Änderung', async () => {
    const g = fakeGist();
    await setupNew('tok', 'iPhone');
    // Abgeglichener Stand einer älteren App-Version (eigener Aktivitätswert, den Version 9 auf eine Stufe setzt)
    const old = { ...exportData(), version: 8, persons: exportData().persons.map((p) => ({ ...p, pal: 1.55 })) };
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...loadConfig(), syncedHash: dataFingerprint(old) }));
    // Inzwischen hat das andere Gerät (schon mit neuer App) etwas geändert
    g.otherDevice((d) => (d.favorites = ['vom-anderen']));

    // App startet mit der neuen Version: gespeicherte Daten werden angepasst und geladen
    useStore.setState(migrateStored(JSON.parse(JSON.stringify(old)), 8));
    expect(useStore.getState().persons[0].pal).toBe(1.5);
    await syncNow();
    expect(useSyncStatus.getState().state).toBe('idle');
    expect(useStore.getState().favorites).toEqual(['vom-anderen']);
  });

  it('übernimmt keinen Stand einer neueren App-Version', async () => {
    const g = fakeGist();
    await setupNew('tok', 'iPhone');
    const newer = { ...makePayload(initialData(), DATA_VERSION + 1, 'Android') };
    newer.data.favorites = ['neu'];
    g.gist.content = JSON.stringify(newer);
    await syncNow();
    expect(useSyncStatus.getState()).toMatchObject({ state: 'error' });
    expect(useStore.getState().favorites).toEqual([]);
  });
});
