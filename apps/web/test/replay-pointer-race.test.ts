// Migration du pointeur v1 (lastGameId → lastFinishedGameId) : si un autre onglet enregistre une partie finie plus
// récente entre la lecture et l'écriture, la migration ne l'écrase pas.
import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';

const other = vi.hoisted(() => ({ write: null as null | (() => Promise<void>) }));
vi.mock('../src/storage/db', async importOriginal => {
    const real = await importOriginal<typeof import('../src/storage/db')>();
    return {
        ...real,
        hasFinishedSnapshot: () => Promise.resolve(true),
        // Lecture de l'ancienne partie A : l'autre onglet termine B à ce moment-là.
        loadGame: async () => {
            await other.write?.();
            return { consistent: true, recovered: false, session: { state: { phase: 'finished' } } };
        }
    };
});
const { getSetting, openDb, setSetting } = await import('../src/storage/db');
const { loadLastFinishedGame } = await import('../src/game/resume');

it('the v1 pointer migration never overwrites a newer finished game written meanwhile by another tab', async () => {
    const db = await openDb('course-pointeur-rejeu');
    await setSetting(db, 'lastGameId', 'A');
    other.write = () => setSetting(db, 'lastFinishedGameId', 'B');
    await loadLastFinishedGame(db);
    expect(await getSetting(db, 'lastFinishedGameId')).toBe('B');
});

it('without a concurrent write, the v1 pointer is migrated', async () => {
    const db = await openDb('migration-pointeur-rejeu');
    await setSetting(db, 'lastGameId', 'A');
    other.write = null;
    await loadLastFinishedGame(db);
    expect(await getSetting(db, 'lastFinishedGameId')).toBe('A');
});
