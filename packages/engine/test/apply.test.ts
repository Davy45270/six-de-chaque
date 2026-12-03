import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { applyAction, winners } from '../src/apply';
import { createGame } from '../src/create';
import { checkInvariants } from '../src/invariants';
import { submit } from '../src/session';
import { isDeadPosition } from '../src/moves';
import { validateAction } from '../src/validate';
import { tileId } from '../src/tiles';
import type { GameAction, GameState } from '../src/types';
import { bot, human, stateFrom } from './fixtures';
import { configOf, playGame } from './play';

const act = (s: GameState, rest: Partial<GameAction> & Pick<GameAction, 'type'>): GameAction =>
    ({ actorId: s.players[s.currentPlayerIndex]?.id ?? '', expectedTurn: s.turnNumber, actionId: `x-${s.turnNumber}`, ...rest }) as GameAction;
const code = (t: ReturnType<typeof applyAction>) => (t.ok ? 'OK' : t.error.code);

describe('applyAction', () => {
    it('PLACE removes tiles from hand, adds them to board, scores, refills to six', () => {
        const s = stateFrom({ hands: [[[0, 0], [0, 1], [0, 2], [3, 3], [4, 4], [5, 5, 0]], [[1, 1]]] });
        const hand = s.players[0]?.hand ?? [];
        const t = applyAction(s, act(s, { type: 'PLACE', placements: [{ tileId: hand[0] ?? '', x: 0, y: 0 }, { tileId: hand[1] ?? '', x: 1, y: 0 }, { tileId: hand[2] ?? '', x: 2, y: 0 }] }));
        if (!t.ok) throw new Error(t.error.code);
        const p = t.state.players[0];
        expect(p?.hand).toHaveLength(6);
        expect(p?.hand.slice(0, 3)).toEqual(hand.slice(3));
        expect(p?.score).toBe(3);
        expect(Object.keys(t.state.board)).toEqual(['0:0', '1:0', '2:0']);
        expect(t.state.bag).toHaveLength(s.bag.length - 3);
        expect(t.state.currentPlayerIndex).toBe(1);
        expect(t.state.turnNumber).toBe(1);
        expect(t.event.score?.total).toBe(3);
    });
    it('phase goes from opening to playing after the first PLACE', () => {
        const g = createGame(configOf(2), 'phase');
        const hand = g.players[g.currentPlayerIndex]?.hand ?? [];
        const t = applyAction(g, act(g, { type: 'PLACE', placements: [{ tileId: hand[0] ?? '', x: 0, y: 0 }] }));
        expect(t.ok && t.state.phase).toBe('playing');
    });
    it('T13 exchanged tiles are not drawn back in the same exchange', () => {
        fc.assert(fc.property(fc.string(), fc.integer({ min: 1, max: 6 }), (seed, n) => {
            const g = { ...createGame(configOf(2), seed || 'x'), phase: 'playing' as const };
            const hand = g.players[g.currentPlayerIndex]?.hand ?? [];
            const given = hand.slice(0, n);
            const t = applyAction(g, act(g, { type: 'EXCHANGE', tileIds: given }));
            if (!t.ok) throw new Error(t.error.code);
            const after = t.state.players[g.currentPlayerIndex]?.hand ?? [];
            expect(after).toHaveLength(6);
            expect(after.filter(id => given.includes(id))).toEqual([]);
            expect(after.slice(6 - n)).toEqual(g.bag.slice(0, n));
            expect(t.state.bag).toHaveLength(g.bag.length);
            expect(t.event.score).toBeNull();
            expect(checkInvariants(t.state)).toEqual([]);
        }), { numRuns: 200 });
    });
    it('T14 exchange with fewer tiles in the bag than returned is rejected', () => {
        const s = stateFrom({ board: [[0, 0, 5, 5, 2]], hands: [[[0, 0], [0, 1], [0, 2]], [[1, 1]]], bagCount: 2 });
        expect(code(applyAction(s, act(s, { type: 'EXCHANGE', tileIds: s.players[0]?.hand ?? [] })))).toBe('BAG_TOO_SMALL');
        expect(code(applyAction(s, act(s, { type: 'EXCHANGE', tileIds: (s.players[0]?.hand ?? []).slice(0, 2) })))).toBe('OK');
        const h = s.players[0]?.hand ?? [];
        expect(code(applyAction(s, act(s, { type: 'EXCHANGE', tileIds: [h[0] ?? '', h[0] ?? ''] })))).toBe('DUPLICATE_TILE');
        expect(code(applyAction(s, act(s, { type: 'EXCHANGE', tileIds: [tileId(4, 4, 0)] })))).toBe('NOT_IN_HAND');
        expect(code(applyAction(s, act(s, { type: 'EXCHANGE', tileIds: [] })))).toBe('EMPTY');
    });
    it('exchange is refused in opening', () => {
        const g = createGame(configOf(2), 'ouverture');
        expect(code(applyAction(g, act(g, { type: 'EXCHANGE', tileIds: (g.players[g.currentPlayerIndex]?.hand ?? []).slice(0, 1) })))).toBe('EXCHANGE_IN_OPENING');
    });
    it('PASS is legal only when no placement is legal and the bag is empty', () => {
        // Plateau : c0s0 ; main c0s0 copie 1 seule → aucune pose possible.
        const blocked = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 0, 1]], [[0, 0, 2]]], bagCount: 0 });
        expect(code(applyAction(blocked, act(blocked, { type: 'PASS' })))).toBe('OK');
        const withBag = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 0, 1]], [[0, 0, 2]]], bagCount: 1 });
        expect(code(applyAction(withBag, act(withBag, { type: 'PASS' })))).toBe('PASS_NOT_ALLOWED');
        const canPlace = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 1]], [[0, 0, 2]]], bagCount: 0 });
        expect(code(applyAction(canPlace, act(canPlace, { type: 'PASS' })))).toBe('PASS_NOT_ALLOWED');
        expect(code(applyAction(createGame(configOf(2), 'p'), act(createGame(configOf(2), 'p'), { type: 'PASS' })))).toBe('PASS_NOT_ALLOWED');
    });
    it('PASS is legal with tiles left in the bag only in a dead position', () => {
        // Plateau : c0s0 seul ; mains : les deux autres copies de c0s0. Une réserve c1s1 (rien en commun) est morte.
        const base = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 0, 1]], [[0, 0, 2]]], bagCount: 0 });
        const dead = { ...base, bag: [tileId(1, 1, 0)] };
        const live = { ...base, bag: [tileId(0, 1, 0)] };
        expect(isDeadPosition(dead)).toBe(true);
        expect(isDeadPosition(live)).toBe(false);
        expect(code(applyAction(live, act(live, { type: 'PASS' })))).toBe('PASS_NOT_ALLOWED');
        // Position morte : le joueur choisit — passer, ou échanger tout ou partie de sa main (dans la limite de la réserve).
        const swap = applyAction(dead, act(dead, { type: 'EXCHANGE', tileIds: [dead.players[0]?.hand[0] ?? ''] }));
        if (!swap.ok) throw new Error(swap.error.code);
        expect(swap.state.consecutivePasses).toBe(0);
        const t1 = applyAction(dead, act(dead, { type: 'PASS' }));
        if (!t1.ok) throw new Error(t1.error.code);
        const t2 = applyAction(t1.state, act(t1.state, { type: 'PASS' }));
        if (!t2.ok) throw new Error(t2.error.code);
        expect(t2.state).toMatchObject({ phase: 'finished', endReason: 'blocked' });
        expect(t2.state.bag).toEqual([tileId(1, 1, 0)]);
    });
    it('T15 last tile with empty bag gives +6 and ends the game', () => {
        const s = stateFrom({ board: [[0, 0, 0, 0]], hands: [[[0, 1]], [[3, 3]]], bagCount: 0 });
        const t = applyAction(s, act(s, { type: 'PLACE', placements: [{ tileId: s.players[0]?.hand[0] ?? '', x: 1, y: 0 }] }));
        if (!t.ok) throw new Error(t.error.code);
        expect(t.state).toMatchObject({ phase: 'finished', endReason: 'out' });
        expect(t.event.finalBonus).toBe(6);
        expect(t.state.players[0]?.score).toBe(2 + 6);
        expect(code(applyAction(t.state, { ...act(t.state, { type: 'PASS' }), actorId: 'p1' }))).toBe('GAME_OVER');
    });
    it('T-block full pass round ends the game without bonus', () => {
        let s = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 0, 1]], [[0, 0, 2]]], bagCount: 0 });
        const t1 = applyAction(s, act(s, { type: 'PASS' }));
        if (!t1.ok) throw new Error(t1.error.code);
        expect(t1.state).toMatchObject({ phase: 'playing', consecutivePasses: 1, currentPlayerIndex: 1 });
        s = t1.state;
        const t2 = applyAction(s, act(s, { type: 'PASS' }));
        if (!t2.ok) throw new Error(t2.error.code);
        expect(t2.state).toMatchObject({ phase: 'finished', endReason: 'blocked', consecutivePasses: 2 });
        expect(t2.event.finalBonus).toBe(0);
        expect(t2.state.players.map(p => p.score)).toEqual([0, 0]);
    });
    it('T16 rejected action leaves state, rng, scores and log unchanged', () => {
        const session = playGame(configOf(3), 'refus', { maxTurns: 5 });
        const before = structuredClone(session);
        const s = session.state;
        const bad: GameAction[] = [
            act(s, { type: 'PLACE', placements: [{ tileId: 't-999', x: 0, y: 0 }] }),
            { ...act(s, { type: 'PASS' }), actorId: 'personne' },
            act(s, { type: 'EXCHANGE', tileIds: ['t-999'] }),
            { ...act(s, { type: 'PASS' }), actionId: session.events[0]?.actionId ?? '' }
        ];
        for (const action of bad) {
            const { session: after, result } = submit(session, action);
            expect(result.ok).toBe(false);
            expect(after).toBe(session);
            expect(after).toStrictEqual(before);
            expect(applyAction(s, action).state).toBe(s);
        }
        expect(submit(session, { ...act(s, { type: 'PASS' }), actionId: session.events[0]?.actionId ?? '' }).result).toMatchObject({ ok: false, error: { code: 'DUPLICATE_ACTION' } });
    });
    it('T18 108 tiles are conserved after every action', () => {
        fc.assert(fc.property(fc.integer({ min: 2, max: 4 }), fc.string({ minLength: 1 }), fc.integer({ min: 0, max: 1000 }), (n, seed, salt) => {
            let k = salt;
            playGame(configOf(n), seed, { limit: 8, pick: m => (m ? (k = (k * 31 + 7) % 9973) % m : 0), each: s => { expect(checkInvariants(s.state)).toEqual([]); } });
        }), { numRuns: Number(process.env.FC_RUNS ?? 100) });
    }, 120_000);
    it('winners returns every player tied at the top score', () => {
        const s = stateFrom({ hands: [[[0, 0]], [[1, 1]], [[2, 2]]] });
        const scored = { ...s, players: s.players.map((p, i) => ({ ...p, score: [7, 3, 7][i] ?? 0 })) };
        expect(winners(scored)).toEqual(['p1', 'p3']);
        expect(winners({ ...scored, players: scored.players.map((p, i) => ({ ...p, score: i })) })).toEqual(['p3']);
    });
    it('a game with an ai player can be created and played to the end', () => {
        const end = playGame({ players: [human('a'), bot('b', 'intermediate')] }, 'fin').state;
        expect(end.phase).toBe('finished');
        expect(end.endReason === 'out' || end.endReason === 'blocked').toBe(true);
    });
});

it('an action on a state of another version is rejected', () => {
    const state = stateFrom({ hands: [[[0, 1]], [[1, 1]]], phase: 'opening' });
    const action = { type: 'PLACE' as const, actorId: 'p1', expectedTurn: 0, actionId: 'version', placements: [{ tileId: tileId(0, 1, 0), x: 0, y: 0 }] };
    expect(validateAction(state, action)).toEqual({ ok: true });
    const legacy = { ...state, version: 1 } as unknown as GameState;
    expect(validateAction(legacy, action)).toMatchObject({ ok: false, code: 'VERSION' });
    const result = applyAction(legacy, action);
    expect(result).toMatchObject({ ok: false, error: { code: 'VERSION' } });
    expect(result.state).toBe(legacy);
});

it('exchange scores 0 and passes the turn', () => {
    const state = stateFrom({ board: [[0, 0, 0, 0]], hands: [[[0, 1]], [[1, 1]]], bagCount: 5 });
    const t = applyAction(state, { type: 'EXCHANGE', actorId: 'p1', expectedTurn: 0, actionId: 'exchange', tileIds: [tileId(0, 1, 0)] });
    if (!t.ok) throw new Error(t.error.code);
    expect(t.state.currentPlayerIndex).toBe(1);
    expect(t.state.turnNumber).toBe(1);
    expect(t.state.players.map(p => p.score)).toEqual(state.players.map(p => p.score));
    expect(t.event).toMatchObject({ score: null, finalBonus: 0 });
});

it('blocked end follows config.blockedEndPolicy', () => {
    const rules = { blockedEndPolicy: 'fullPassRound' } as const;
    expect(createGame({ ...configOf(2), rules }, 'blocage').config.blockedEndPolicy).toBe('fullPassRound');
    const unknown = 'unknown' as typeof rules.blockedEndPolicy;
    const state = stateFrom({ board: [[0, 0, 0, 0, 0]], hands: [[[0, 0, 1]], [[0, 0, 2]]], bagCount: 0 });
    const lastPass = { ...state, consecutivePasses: 1 };
    const stopped = applyAction(lastPass, act(lastPass, { type: 'PASS' }));
    expect(stopped.state.endReason).toBe('blocked');
    const altered = { ...lastPass, config: { ...lastPass.config, blockedEndPolicy: unknown } };
    expect(applyAction(altered, act(altered, { type: 'PASS' })).state.phase).toBe('playing');
    expect(() => createGame({ ...configOf(2), rules: { blockedEndPolicy: unknown } }, 'blocage')).toThrow(/politique/i);
});

it('E219 noMovePossible ends the game at once when no tile in play can be placed, without bonus', () => {
    // Ouverture : p1 pose une lune orange ; il reste deux copies de la même tuile et la réserve est vide.
    const opening = stateFrom({ hands: [[[0, 0, 0], [0, 0, 1]], [[0, 0, 2]]], bagCount: 0, phase: 'opening' });
    const placements = [{ tileId: tileId(0, 0, 0), x: 0, y: 0 }];
    const now = { ...opening, config: { ...opening.config, blockedEndPolicy: 'noMovePossible' as const } };
    const t = applyAction(now, act(now, { type: 'PLACE', placements }));
    if (!t.ok) throw new Error(t.error.code);
    expect(isDeadPosition(t.state)).toBe(true);
    expect(t.state).toMatchObject({ phase: 'finished', endReason: 'blocked', turnNumber: 1 });
    expect(t.event.finalBonus).toBe(0);
    expect(t.state.players.map(p => p.score)).toEqual([1, 0]);
    expect(winners(t.state)).toEqual(['p1']);
    // Témoin : avec la politique « tour complet de passes », la même pose laisse la partie continuer.
    const legacy = { ...opening, config: { ...opening.config, blockedEndPolicy: 'fullPassRound' as const } };
    const kept = applyAction(legacy, act(legacy, { type: 'PLACE', placements }));
    if (!kept.ok) throw new Error(kept.error.code);
    expect(kept.state).toMatchObject({ phase: 'playing', endReason: null, currentPlayerIndex: 1 });
    // Une position encore jouable ne termine rien : la réserve garde une tuile posable.
    const live = { ...now, bag: [tileId(0, 1, 0)] };
    const going = applyAction(live, act(live, { type: 'PLACE', placements }));
    if (!going.ok) throw new Error(going.error.code);
    expect(going.state.phase).toBe('playing');
    // Réserve non vide mais morte (aucune de ses tuiles ne trouve de place) : la partie s'arrête aussi, sans bonus.
    const deadBag = { ...now, bag: [1, 2, 3].flatMap(k => [0, 1, 2].map(copy => tileId(k, k, copy))) };
    const stopped = applyAction(deadBag, act(deadBag, { type: 'PLACE', placements }));
    if (!stopped.ok) throw new Error(stopped.error.code);
    expect(stopped.state.bag.length).toBeGreaterThan(0);
    expect(stopped.state).toMatchObject({ phase: 'finished', endReason: 'blocked' });
    expect(stopped.event.finalBonus).toBe(0);
});

it('E219 both blocked-end policies can be chosen at creation, any other is refused', () => {
    for (const blockedEndPolicy of ['noMovePossible', 'fullPassRound'] as const) {
        expect(createGame({ ...configOf(2), rules: { blockedEndPolicy } }, 'politique').config.blockedEndPolicy).toBe(blockedEndPolicy);
    }
});

it('T13 the reshuffled bag and rng after an exchange match a recorded reference', () => {
    const game = { ...createGame(configOf(2), 'réserve-de-référence'), phase: 'playing' as const };
    const tileIds = game.players[game.currentPlayerIndex]!.hand.slice(0, 2);
    const result = applyAction(game, act(game, { type: 'EXCHANGE', tileIds }));
    if (!result.ok) throw new Error(result.error.code);
    const bag = [
        '088 037 027 085 062 045 072 094 054 099 022 090 102 084 059 064',
        '091 005 096 013 077 071 075 050 073 089 082 010 076 042 046 033',
        '032 058 074 006 043 078 009 100 031 004 017 011 067 030 053 040',
        '060 008 041 016 039 080 049 034 086 063 048 002 052 038 083 103',
        '066 021 014 057 097 106 069 029 035 051 001 093 105 070 098 020',
        '019 026 055 025 015 047 000 087 007 023 081 101 092 036 044 068'
    ].join(' ').split(' ').map(id => `t-${id}`);
    expect(result.state.bag).toEqual(bag);
    expect(result.state.rngState).toEqual([2042271303, 2845051722, 1276543266, 836672463]);
});
