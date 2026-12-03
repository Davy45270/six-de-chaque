import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { validateGameSnapshot } from '@six-de-chaque/contracts';
import type { GameState } from '@six-de-chaque/engine';
import { loadGame, openDb, saveAll } from '../src/storage/db';
import { CURRENT_VERSION, SaveError } from '../src/storage/migrations';
import { importGame, parseExport, serializeGame } from '../src/storage/transfer';
import { configOf, playGame } from '../../../packages/engine/test/play';

// L'instantané n'accepte aucun champ hors schéma : un champ inconnu, à la racine ou dans un objet imbriqué,
// fait refuser l'instantané par le contrat, l'import d'un fichier et la relecture d'une sauvegarde IndexedDB.
type Extend = (state: GameState) => unknown;
const EXTRA: Record<string, Extend> = {
    'racine': s => ({ ...s, note: 'champ inconnu' }),
    'joueur': s => ({ ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, note: 'champ inconnu' } : p)) }),
    'tuile': s => {
        const [id, tile] = Object.entries(s.tilesById)[0] ?? [];
        if (!id || !tile) throw new Error('aucune tuile');
        return { ...s, tilesById: { ...s.tilesById, [id]: { ...tile, note: 'champ inconnu' } } };
    },
    'règles': s => ({ ...s, config: { ...s.config, note: 'champ inconnu' } })
};

it('a snapshot carrying a field outside the schema is refused by the contract, the import and the reload', async () => {
    const config = configOf(2);
    const session = playGame(config, 'schema-ferme', { maxTurns: 3 });
    expect(validateGameSnapshot(session.state).ok).toBe(true);
    const exported = JSON.parse(serializeGame(session, config)) as { snapshot: GameState };
    expect(parseExport(JSON.stringify(exported)).ok).toBe(true);

    const db = await openDb('schema-ferme');
    try {
        for (const [where, extend] of Object.entries(EXTRA)) {
            const tampered = extend(session.state);
            expect.soft(validateGameSnapshot(tampered).ok, `contrat, champ en plus (${where})`).toBe(false);

            const file = JSON.stringify({ ...exported, snapshot: extend(exported.snapshot) });
            expect.soft(parseExport(file).ok, `lecture d'un fichier, champ en plus (${where})`).toBe(false);
            expect.soft(await importGame(db, file, () => `import-${where}`), `import, champ en plus (${where})`)
                .toMatchObject({ ok: false });

            // Sauvegarde IndexedDB retouchée après coup : la relecture la refuse, quel que soit le mode.
            const gameId = `stocke-${where}`;
            await saveAll(db, gameId, session, config);
            const tx = db.transaction('games', 'readwrite');
            const games = tx.objectStore('games');
            const read = games.get(gameId) as IDBRequest<{ snapshot: GameState; version: number }>;
            read.onsuccess = () => { games.put({ ...read.result, snapshot: extend(read.result.snapshot) }); };
            await new Promise<void>((resolve, reject) => {
                tx.oncomplete = () => { resolve(); };
                tx.onabort = () => { reject(tx.error ?? new Error('Transaction annulée')); };
            });
            for (const mode of ['inspect', 'preview', 'resume'] as const) {
                await expect.soft(loadGame(db, gameId, mode), `relecture ${mode}, champ en plus (${where})`).rejects.toBeInstanceOf(SaveError);
            }
        }
        expect(CURRENT_VERSION).toBe(2);
    } finally {
        db.close();
    }
});
