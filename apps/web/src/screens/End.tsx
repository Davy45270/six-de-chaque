import type { ReactNode } from 'react';
import { winners } from '@six-de-chaque/engine';
import type { GameConfig, GameState } from '@six-de-chaque/engine';
import { winnerLabel } from '../game/labels';

export function End({ saveAlert, state, config, onReplay, onExport, onNew, onHome }: { saveAlert?: ReactNode; state: GameState; config: GameConfig; onReplay(): void; onExport(): void; onNew(): void; onHome(): void }) {
    const top = winners(state);
    const names = top.map(id => config.players.find(p => p.id === id)?.name ?? id);
    const result = winnerLabel(names);
    const ranking = [...state.players].sort((a, b) => b.score - a.score);
    return (
        <main className="screen end">
            <h1>Partie terminée</h1>
            {saveAlert}
            <p className="reason">{state.endReason === 'out' ? 'Une main a été vidée alors que la réserve était vide : +6 points.'
                : state.config.blockedEndPolicy === 'noMovePossible' ? 'Plus aucun coup possible : la partie s’arrête, sans bonus. Le meilleur score gagne.'
                    : 'Un tour complet de passes : la partie s’arrête, sans bonus. Le meilleur score gagne.'}</p>
            <p className="winner" data-testid="winner" title={result}>{result}</p>
            <ol className="ranking">
                {ranking.map(p => <li key={p.id}><span title={p.name}>{p.name}</span> <strong>{p.score}</strong> point{p.score > 1 ? 's' : ''}</li>)}
            </ol>
            <div className="menu">
                <button type="button" className="primary" onClick={onReplay}>Revoir la partie</button>
                <button type="button" onClick={onExport}>Exporter la partie</button>
                <button type="button" onClick={onNew}>Nouvelle partie</button>
                <button type="button" onClick={onHome}>Accueil</button>
            </div>
        </main>
    );
}
