import { test, expect } from '@playwright/test';
import { board, handTiles, myTurn, newNamedGame, openApp, tapCentre } from './helpers';

// Avec quatre joueurs aux noms longs, « Valider » doit être entièrement visible sans défilement.
// Après le coup, la page reste en haut, les scores, le tour et le plateau restent dans la vue,
// et le plateau reçoit le focus.
for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport });
        test('Validate fits in the viewport and playing keeps the top of the game visible', async ({ page }) => {
            test.setTimeout(90_000);
            await openApp(page, 'quatre-longs');
            await newNamedGame(page, [
                { name: 'Joueuse au long nom', kind: 'human' }, { name: 'Ordinateur numéro 2', kind: 'beginner' },
                { name: 'Ordinateur numéro 3', kind: 'intermediate' }, { name: 'Ordinateur numéro 4', kind: 'beginner' }]);
            await expect(board(page)).toBeVisible();
            await myTurn(page);
            const validate = page.getByRole('button', { name: 'Valider' });
            const measureValidate = () => validate.evaluate(button => {
                const { top, left, width, height } = button.getBoundingClientRect();
                return { top: Math.round(top), left: Math.round(left), width: Math.round(width), height: Math.round(height) };
            });
            const boardWrap = page.locator('.board-wrap');
            const measureBoardHeight = () => boardWrap.evaluate(element => element.getBoundingClientRect().height);
            // Comparer les débuts de tour, avant que l’aperçu d’un coup prenne de la place sur écran court.
            const before = await measureValidate();
            const boardHeightBefore = await measureBoardHeight();
            // Plateau vide : une tuile de la main, puis la case centrale. Sinon (un ordinateur a ouvert), « Indice » pose un coup légal.
            if (await board(page).getAttribute('data-tiles') === '0') {
                await handTiles(page).first().click();
                await tapCentre(page);
            } else {
                await page.getByRole('button', { name: 'Indice' }).click();
            }
            await expect(page.getByTestId('preview')).toHaveText(/^Coup prévu/, { timeout: 15_000 });
            await expect(validate).toBeEnabled();
            await expect(validate).toBeInViewport({ ratio: 1 });
            expect(await page.evaluate(() => window.scrollY), 'la page est défilée avant Valider').toBe(0);
            console.log(`position de Valider au premier tour : ${JSON.stringify(before)}`);
            await validate.click();
            const after = await page.evaluate(() => ({ scrollY: Math.round(window.scrollY), focus: document.activeElement?.className ?? '' }));
            console.log(`après Valider : ${JSON.stringify(after)}`);
            expect(after.scrollY, 'la page reste défilée juste après Valider').toBe(0);
            await expect(page.getByTestId('history')).toContainText('Joueuse au long nom');
            // Les trois ordinateurs jouent, puis c'est de nouveau au joueur.
            await myTurn(page);
            await expect(validate).toBeInViewport({ ratio: 1 });
            const nextTurn = await measureValidate();
            console.log(`position de Valider au tour suivant : ${JSON.stringify(nextTurn)}`);
            expect(await page.evaluate(() => window.scrollY), 'la page est défilée au tour suivant').toBe(0);
            expect(Math.abs(nextTurn.top - before.top), 'Valider a bougé verticalement').toBeLessThanOrEqual(2);
            expect(Math.abs(nextTurn.left - before.left), 'Valider a bougé horizontalement').toBeLessThanOrEqual(2);
            expect(Math.abs(await measureBoardHeight() - boardHeightBefore), 'la hauteur du plateau a changé').toBeLessThanOrEqual(2);
            await expect(page.getByRole('list', { name: 'Scores' })).toBeInViewport({ ratio: 1 });
            await expect(page.getByTestId('turn')).toBeInViewport({ ratio: 1 });
            await expect(board(page)).toBeInViewport({ ratio: 0.9 });
            // Le focus reste sur un élément de la partie, pas sur le corps de la page.
            await expect(board(page)).toBeFocused();
        });
    });
}
