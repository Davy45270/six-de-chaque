import { describe, expect, it } from 'vitest';
import { applyAction, stateHash } from '../src/apply';
import { createGame } from '../src/create';
import { checkInvariants } from '../src/invariants';
import { projectPublicState } from '../src/project';
import { replay } from '../src/replay';
import type { GameAction } from '../src/types';
import { validateAction } from '../src/validate';
import { stateFrom } from './fixtures';
import { configOf, nextAction, playGame } from './play';

function rejectMapMutation(): never {
    throw new TypeError('Modification d’une map gelée');
}

function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
    if (value === null || typeof value !== 'object' || seen.has(value)) return value;
    seen.add(value);
    if (value instanceof Map) {
        for (const [key, entry] of value) {
            deepFreeze(key, seen);
            deepFreeze(entry, seen);
        }
        // Object.freeze seul laisse les méthodes de mutation de Map actives.
        for (const method of ['set', 'delete', 'clear']) {
            Object.defineProperty(value, method, { value: rejectMapMutation });
        }
    }
    for (const key of Reflect.ownKeys(value)) {
        deepFreeze(Object.getOwnPropertyDescriptor(value, key)?.value as unknown, seen);
    }
    return Object.freeze(value);
}

describe('Immutabilité du moteur', () => {
    const actorId = 'p1';
    const opening = stateFrom({ hands: [[[0, 0]], [[5, 5]]] });
    const blockedHand = stateFrom({ board: [[0, 0, 0, 0]], hands: [[[0, 0]], [[5, 5]]], bagCount: 0 });
    const playing = stateFrom({ board: [[0, 0, 0, 0]], hands: [[[0, 1]], [[5, 5]]] });
    const base = { actorId, expectedTurn: 0, actionId: 'commande' };
    const place = {
        ...base, type: 'PLACE', placements: [{ tileId: opening.players[0]!.hand[0]!, x: 0, y: 0 }]
    } satisfies GameAction;

    it.each([
        { name: 'PLACE', state: opening, action: place, code: null },
        { name: 'EXCHANGE', state: playing, action: { ...base, type: 'EXCHANGE', tileIds: playing.players[0]!.hand }, code: null },
        { name: 'PASS', state: blockedHand, action: { ...base, type: 'PASS' }, code: null },
        { name: 'mauvais tour', state: opening, action: { ...place, expectedTurn: 1 }, code: 'WRONG_TURN' },
        { name: 'mauvais joueur', state: opening, action: { ...place, actorId: 'p2' }, code: 'NOT_YOUR_TURN' }
    ] satisfies Array<{ name: string; state: typeof opening; action: GameAction; code: string | null }>)(
        '$name préserve les entrées de validateAction et applyAction', ({ state, action, code }) => {
            const before = JSON.stringify([state, action]);
            deepFreeze(state);
            deepFreeze(action);

            const verdict = validateAction(state, action);
            expect(verdict).toMatchObject(code === null ? { ok: true } : { ok: false, code });
            expect(JSON.stringify([state, action])).toBe(before);

            const result = applyAction(state, action);
            expect(result).toMatchObject(code === null ? { ok: true } : { ok: false, error: { code } });
            if (code !== null) expect(result.state).toBe(state);
            expect(JSON.stringify([state, action])).toBe(before);
        }
    );

    it('préserve les invariants à chaque coup de 30 parties courtes', () => {
        for (let game = 0; game < 30; game++) {
            const seed = `immutabilite-${game}`;
            let state = createGame(configOf(2 + game % 3), seed);
            for (let turn = 0; turn < 12; turn++) {
                deepFreeze(state);
                const before = stateHash(state);
                const action = deepFreeze(nextAction({ state, events: [] }, n => (game + turn) % Math.max(n, 1), 4));
                const result = applyAction(state, action);
                const context = `${seed}, tour ${turn}`;
                if (!result.ok) throw new Error(`${context} : ${result.error.code}`);
                expect(stateHash(state), context).toBe(before);
                expect(checkInvariants(result.state), context).toEqual([]);
                state = result.state;
            }
        }
    });

    it('createGame préserve sa configuration gelée', () => {
        const config = deepFreeze({ ...configOf(3), rules: { coordinateLimit: 20 } });
        const before = JSON.stringify(config);
        const state = createGame(config, 'creation');
        expect(state.config.coordinateLimit).toBe(20);
        expect(checkInvariants(state)).toEqual([]);
        expect(JSON.stringify(config)).toBe(before);
    });

    it('replay préserve sa configuration et son journal gelés', () => {
        const config = deepFreeze(configOf(2));
        const seed = 'rejeu';
        const { state, events } = playGame(config, seed, { maxTurns: 6 });
        deepFreeze(events);
        const before = JSON.stringify([config, events]);
        expect(replay(config, seed, events)).toEqual(state);
        expect(JSON.stringify([config, events])).toBe(before);
    });

    it('projectPublicState préserve son état gelé', () => {
        const { state } = playGame(configOf(2), 'projection', { maxTurns: 3 });
        deepFreeze(state);
        const before = stateHash(state);
        const publicState = projectPublicState(state, state.players[0]!.id);
        expect(publicState.players[0]?.hand).toEqual(state.players[0]!.hand);
        expect(publicState.players[1]?.hand).toBeNull();
        expect(publicState.board).toEqual(state.board);
        expect(stateHash(state)).toBe(before);
    });
});
