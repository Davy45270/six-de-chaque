import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { GameConfig } from '@six-de-chaque/engine';
import { serializeGame } from '../apps/web/src/storage/transfer';
import { playGame } from '../packages/engine/test/play';

it('matches the exported save for the finished game with two maximum-length names', () => {
    const name = 'W'.repeat(20);
    const config: GameConfig = { players: [
        { id: 'alice', name, type: 'human' },
        { id: 'bob', name, type: 'human' }
    ] };
    const session = playGame(config, 'fin-noms-longs');
    const fixture = readFileSync(new URL('./e2e/fixtures/finished-long-names.json', import.meta.url), 'utf8');
    expect(fixture).toBe(serializeGame(session, config) + '\n');
});
