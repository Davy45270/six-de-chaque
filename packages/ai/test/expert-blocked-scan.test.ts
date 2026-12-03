// Budget de l'IA experte (E134, E143, E223) : une pose simulée ne doit jamais lancer, dans le moteur, la recherche
// synchrone de position morte de la politique « fin immédiate » ; ce parcours échapperait au compteur de nœuds et
// bloquerait l'annulation dans le Worker. Les simulations jouent donc toujours sous la politique « tour complet de
// passes » ; la position morte n'y change rien : l'adversaire n'y a aucune réponse, et aucun bonus n'est attribué.
import { expect, it, vi } from 'vitest';
import type * as Engine from '@six-de-chaque/engine';

const policies: string[] = [];
vi.mock('@six-de-chaque/engine', async importOriginal => {
    const engine = await importOriginal<typeof Engine>();
    return {
        ...engine,
        applyAction: (state: Engine.GameState, action: Engine.GameAction) => {
            policies.push(state.config.blockedEndPolicy);
            return engine.applyAction(state, action);
        }
    };
});

it('expert simulations never run the immediate blocked-end scan of the engine', async () => {
    const { decide } = await import('../src/policies');
    const { positions } = await import('./positions');
    const middle = positions('expert', 14).at(-1)!;
    const view = { ...middle.view, config: { ...middle.view.config, blockedEndPolicy: 'noMovePossible' as const } };
    const search = decide(view, middle.hand, middle.playerId, 'expert', 512, middle.state.turnNumber);
    let result = search.next();
    while (!result.done) result = search.next();
    expect(policies.length).toBeGreaterThan(0);
    expect(new Set(policies)).toEqual(new Set(['fullPassRound']));
});
