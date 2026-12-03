// Création d'une partie : mélange, distribution, premier joueur (plus grand groupe, égalité départagée par la graine).
import { ALL_TILES, HAND_SIZE, tileOf, tilesRecord } from './tiles';
import { randomInt, seedToState, shuffle } from './rng';
import { largestCompatibleGroup } from './lines';
import { BLOCKED_END_POLICIES, GAME_VERSION } from './types';
import type { GameConfig, GameState, RulesConfig } from './types';

const MAX_COORDINATE_LIMIT = 100_000;
// Sans règle écrite dans la configuration (sauvegardes et exports antérieurs à E219), la politique reste celle d'alors.
export const DEFAULT_RULES: RulesConfig = { blockedEndPolicy: 'fullPassRound', coordinateLimit: MAX_COORDINATE_LIMIT };
/** Règles d'une partie lancée depuis l'application : en position morte, passer ou échanger, puis un tour complet de
 *  passes termine la partie (E220, choix validé). `noMovePossible` reste lisible dans une configuration (E219). */
export const NEW_GAME_RULES: Pick<RulesConfig, 'blockedEndPolicy'> = { blockedEndPolicy: 'fullPassRound' };

export function createGame(config: GameConfig, seed: string): GameState {
    const { blockedEndPolicy = DEFAULT_RULES.blockedEndPolicy, coordinateLimit = DEFAULT_RULES.coordinateLimit } = config.rules ?? {};
    const rules: RulesConfig = { blockedEndPolicy, coordinateLimit };
    const policy: unknown = rules.blockedEndPolicy;
    if (!BLOCKED_END_POLICIES.includes(policy as RulesConfig['blockedEndPolicy'])) throw new Error('Politique de fin par blocage inconnue.');
    if (!Number.isInteger(rules.coordinateLimit) || rules.coordinateLimit < 1 || rules.coordinateLimit > MAX_COORDINATE_LIMIT) {
        throw new Error('La limite de coordonnées doit être un entier entre 1 et 100 000.');
    }
    const n = config.players.length;
    if (n < 2 || n > 4) throw new Error('une partie se joue de 2 à 4 joueurs');
    if (!config.players.some(p => p.type === 'human')) throw new Error('il faut au moins un joueur humain');
    if (new Set(config.players.map(p => p.id)).size !== n) throw new Error('identifiants de joueurs en double');
    if (config.players.some(p => p.type === 'ai' && !p.aiLevel)) throw new Error('un joueur ordinateur a besoin d’un niveau');
    if (seed.length === 0) throw new Error('graine vide');
    const [order, afterShuffle] = shuffle(ALL_TILES.map(t => t.id), seedToState(seed));
    const players = config.players.map((p, i) => ({
        id: p.id, name: p.name, type: p.type, ...(p.type === 'ai' && p.aiLevel ? { aiLevel: p.aiLevel } : {}),
        score: 0, hand: order.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE)
    }));
    const groups = players.map(p => largestCompatibleGroup(p.hand.map(tileOf)));
    const best = Math.max(...groups);
    const tied = groups.flatMap((g, i) => (g === best ? [i] : []));
    let rngState = afterShuffle;
    let first = tied[0] ?? 0;
    if (tied.length > 1) {
        const [pick, next] = randomInt(tied.length, rngState);
        rngState = next;
        first = tied[pick] ?? first;
    }
    return {
        version: GAME_VERSION, seed, rngState, phase: 'opening', turnNumber: 0, currentPlayerIndex: first,
        tilesById: tilesRecord(), board: {}, players, bag: order.slice(n * HAND_SIZE),
        consecutivePasses: 0, config: rules, endReason: null
    };
}
