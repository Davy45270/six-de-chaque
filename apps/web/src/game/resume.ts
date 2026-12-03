import { getSetting, hasFinishedSnapshot, loadGame, setSettingIfUnchanged } from '../storage/db';
import type { LoadedGame } from '../storage/db';
import type { UiState } from './controller';

export interface SavedResume {
    id: string;
    note: string | null;
}

type ResumeOffer =
    | { source: 'current'; ui: UiState }
    | { source: 'saved'; save: SavedResume };

export function resumeOffer(current: UiState | null, saved: SavedResume | null): ResumeOffer | null {
    if (current && current.session.state.phase !== 'finished') return { source: 'current', ui: current };
    return saved && saved.id !== current?.gameId ? { source: 'saved', save: saved } : null;
}

export function savedResumeStatus(
    id: string,
    loaded: LoadedGame | null
): { resume: SavedResume | null; message: string | null } {
    if (!loaded) return { resume: null, message: 'La partie sauvegardée ne peut pas être relue. Elle est conservée.' };
    if (!loaded.consistent) return { resume: null, message: 'Le journal des coups ne permet pas de retrouver une partie cohérente. La sauvegarde est conservée.' };
    if (loaded.session.state.phase === 'finished') return { resume: null, message: null };
    const note = loaded.recovered ? 'La reprise restaurera la partie depuis son journal de coups.' : null;
    return { resume: { id, note }, message: null };
}

async function previewFinishedGame(db: IDBDatabase, id: string): Promise<LoadedGame | null> {
    const loaded = await loadGame(db, id, 'preview').catch(() => null);
    return loaded?.consistent && !loaded.recovered && loaded.session.state.phase === 'finished' ? loaded : null;
}

export async function loadLastFinishedGame(db: IDBDatabase): Promise<LoadedGame | null> {
    const finishedId = await getSetting<unknown>(db, 'lastFinishedGameId').catch(() => undefined);
    if (typeof finishedId === 'string') {
        const finished = await previewFinishedGame(db, finishedId);
        if (finished) return finished;
    }

    try {
        const lastId = await getSetting<unknown>(db, 'lastGameId');
        if (typeof lastId !== 'string' || lastId === finishedId) return null;
        const finished = await hasFinishedSnapshot(db, lastId) ? await previewFinishedGame(db, lastId) : null;
        // Une partie finie retrouvée par l'ancien pointeur (sauvegarde v1) devient la dernière partie finie : elle reste
        // proposée au rejeu quand une nouvelle partie prend ce pointeur. La sauvegarde elle-même n'est pas réécrite.
        // Écrite seulement si le pointeur n'a pas bougé depuis sa lecture : une partie finie plus récente, enregistrée
        // entre-temps par un autre onglet, n'est jamais écrasée.
        if (!finished) return null;
        // Si la transaction échoue, l'aperçu déjà vérifié reste disponible.
        const promoted = await setSettingIfUnchanged(db, 'lastFinishedGameId', finishedId, lastId).catch(() => null);
        if (promoted !== false) return finished;
        // Pointeur changé entre-temps (fin publiée par un autre onglet) : c'est cette partie-là qui est proposée.
        const current = await getSetting<unknown>(db, 'lastFinishedGameId');
        return typeof current === 'string' ? await previewFinishedGame(db, current) : null;
    } catch {
        return null;
    }
}
