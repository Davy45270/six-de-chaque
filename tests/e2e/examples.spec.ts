import { expect, test } from '@playwright/test';
import { board, handTiles, myTurn, newGame, openApp } from './helpers';

test('every example replays and opens on its screen', async ({ page }) => {
    await page.goto('./?exemple=deux-humains');
    await expect(page.getByRole('heading', { name: /^Passe l’appareil/ })).toBeVisible();
    await expect(page.getByTestId('hand')).toHaveCount(0);

    await page.goto('./?exemple=position-morte');
    await expect(page.getByTestId('dead-position')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Passer' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Échanger' })).toBeVisible();

    await page.goto('./?exemple=fin');
    await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible();
    await expect(page.getByText(/sans bonus/)).toBeVisible();

    await page.goto('./?exemple=fin-main-vide');
    await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible();
    await expect(page.getByText(/\+6 points/)).toBeVisible();

    await page.goto('./?exemple=echange');
    await myTurn(page);
    await expect(page.getByRole('group', { name: 'Tuiles à échanger' })).toBeVisible();
});

test('replay is only reachable once the game is over', async ({ page }) => {
    await page.goto('./?exemple=position-morte');
    await myTurn(page);
    const replay = page.getByRole('button', { name: 'Revoir la partie' });
    await expect(replay).toHaveCount(0);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(replay).toHaveCount(0);
    await page.goto('./?exemple=position-morte');
    await page.getByRole('button', { name: 'Passer' }).click();
    await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible();
    await replay.click();
    await expect(page.getByRole('heading', { name: 'Rejeu' })).toBeVisible();
});

test('examples leave the saved game available to resume', async ({ page }) => {
    await openApp(page, 'clavier');
    await newGame(page);
    await myTurn(page);
    const ids = await handTiles(page).evaluateAll(tiles => tiles.map(tile => tile.getAttribute('data-tile')));
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Reprendre la partie' })).toBeVisible();
    await page.goto('./?exemple=position-morte');
    await page.getByRole('button', { name: 'Passer' }).click();
    await page.getByRole('button', { name: 'Accueil' }).click();
    await page.getByRole('button', { name: 'Reprendre la partie' }).click();
    await expect(board(page)).toHaveAttribute('data-tiles', '0');
    expect(await handTiles(page).evaluateAll(tiles => tiles.map(tile => tile.getAttribute('data-tile')))).toEqual(ids);
});

// Rejeu local seulement après la fin ; l'historique ne dit jamais les tuiles échangées, ni pendant la partie, ni
// dans le rejeu : une ligne d'échange ne nomme aucun glyphe, aucune couleur, aucun motif.
const TILE_WORDS = /lune|goutte|feuille|éclair|spirale|cœur|orange|ciel|vert|jaune|bleu|vermillon|plein|rayé|pointillé|quadrillé|anneau|chevron/i;
test('replay only after the end, and the history never tells which tiles were exchanged', async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto('./?exemple=position-morte');
    await myTurn(page);
    const replay = page.getByRole('button', { name: 'Revoir la partie' });
    await expect(replay).toHaveCount(0);
    // Échange de deux tuiles : leurs noms sont connus du joueur, jamais écrits dans l'historique.
    await page.getByRole('button', { name: 'Échanger' }).click();
    await expect(page.getByRole('group', { name: 'Tuiles à échanger' })).toBeVisible();
    const given = await handTiles(page).evaluateAll(els => els.slice(0, 2).map(e => (e.getAttribute('aria-label') ?? '').replace(/^\d : /, '')));
    expect(given).toHaveLength(2);
    await handTiles(page).nth(0).click();
    await handTiles(page).nth(1).click();
    await page.getByRole('button', { name: 'Confirmer l’échange' }).click();
    await myTurn(page);
    const history = page.getByTestId('history');
    await expect(history).toContainText('échanges 2 tuiles');
    const exchangeLines = (texts: string[]): string[] => texts.filter(t => /échange/i.test(t));
    const during = exchangeLines(await history.locator('li').allTextContents());
    expect(during.length).toBeGreaterThan(0);
    for (const line of during) expect(line, 'ligne d’échange pendant la partie').not.toMatch(TILE_WORDS);
    // Toujours pas de rejeu tant que la partie n'est pas finie.
    await expect(replay).toHaveCount(0);
    // Fin de partie : un tour complet de passes.
    await page.getByRole('button', { name: 'Passer' }).click();
    await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible({ timeout: 20_000 });
    await replay.click();
    await expect(page.getByRole('heading', { name: 'Rejeu' })).toBeVisible();
    // Rejeu pas à pas, de la fin au début : chaque coup d'échange est décrit sans ses tuiles.
    const step = page.getByTestId('replay-step');
    const seen: string[] = [];
    for (let guard = 0; guard < 2000; guard++) {
        seen.push(await step.textContent() ?? '');
        const previous = page.getByRole('button', { name: 'Précédent' });
        if (await previous.isDisabled()) break;
        const before = seen.at(-1);
        await previous.click();
        await expect(step).not.toHaveText(before ?? '');
    }
    expect(seen.at(-1)).toMatch(/^Coup 0 sur \d+ — début de la partie$/);
    const inReplay = exchangeLines(seen);
    expect(inReplay.some(line => /échanges 2 tuiles/.test(line)), inReplay.join('\n')).toBe(true);
    for (const line of inReplay) expect(line, 'ligne d’échange du rejeu').not.toMatch(TILE_WORDS);
    for (const name of given) expect(inReplay.join('\n')).not.toContain(name);
});
