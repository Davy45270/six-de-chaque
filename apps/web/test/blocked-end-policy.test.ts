// @vitest-environment happy-dom
// E219 / E220 : une partie lancée depuis l'application garde la fin validée par David (E220) : en position morte,
// passer ou échanger, et un tour complet de passes termine la partie ; l'écran de fin et les règles le disent.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createGame } from '@six-de-chaque/engine';
import type { GameConfig } from '@six-de-chaque/engine';
import { Setup } from '../src/screens/Setup';
import { End } from '../src/screens/End';
import { About } from '../src/screens/About';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
});
afterEach(() => {
    act(() => { root.unmount(); });
    host.remove();
    vi.unstubAllGlobals();
});

it('E220 a new game from the setup screen ends after a full round of passes', () => {
    let started: GameConfig | null = null;
    act(() => { root.render(createElement(Setup, { onStart: c => { started = c; }, onBack: () => undefined })); });
    const go = [...host.querySelectorAll('button')].find(b => b.textContent === 'Commencer');
    act(() => { go?.click(); });
    expect(started).not.toBeNull();
    const config = started as unknown as GameConfig;
    expect(config.rules?.blockedEndPolicy).toBe('fullPassRound');
    expect(createGame(config, 'e219').config.blockedEndPolicy).toBe('fullPassRound');
});

it('E220 the end screen of a blocked game names the full round of passes, without bonus', () => {
    const config: GameConfig = { players: [{ id: 'a', name: 'Alice', type: 'human' }, { id: 'b', name: 'Bob', type: 'human' }] };
    const base = createGame(config, 'e219-fin');
    const state = { ...base, phase: 'finished' as const, endReason: 'blocked' as const,
        players: base.players.map((p, i) => ({ ...p, score: [9, 4][i] ?? 0 })) };
    act(() => { root.render(createElement(End, { state, config, onReplay: () => undefined, onExport: () => undefined, onNew: () => undefined, onHome: () => undefined })); });
    expect(host.querySelector('.reason')?.textContent).toBe('Un tour complet de passes : la partie s’arrête, sans bonus. Le meilleur score gagne.');
    expect(host.querySelector('[data-testid="winner"]')?.textContent).toMatch(/Alice/);
});

it('E220 the rules screen describes passing or exchanging in a dead position, then the full round of passes', () => {
    act(() => { root.render(createElement(About, { onBack: () => undefined })); });
    const rules = [...host.querySelectorAll('li')].map(li => li.textContent);
    expect(rules.some(r => r.includes('En position morte, tu peux aussi échanger'))).toBe(true);
    expect(rules.some(r => r.includes('un tour complet de passes termine la partie, sans bonus'))).toBe(true);
    expect(rules.some(r => r.includes('plus aucun coup possible'))).toBe(false);
});

it('E219 the end screen of a game under the immediate policy says that no move is possible, not a round of passes', () => {
    const config: GameConfig = { players: [{ id: 'a', name: 'Alice', type: 'human' }, { id: 'b', name: 'Bob', type: 'human' }], rules: { blockedEndPolicy: 'noMovePossible' } };
    const base = createGame(config, 'e219-immediate');
    const state = { ...base, phase: 'finished' as const, endReason: 'blocked' as const,
        players: base.players.map((p, i) => ({ ...p, score: [3, 7][i] ?? 0 })) };
    act(() => { root.render(createElement(End, { state, config, onReplay: () => undefined, onExport: () => undefined, onNew: () => undefined, onHome: () => undefined })); });
    expect(host.querySelector('.reason')?.textContent).toBe('Plus aucun coup possible : la partie s’arrête, sans bonus. Le meilleur score gagne.');
});
