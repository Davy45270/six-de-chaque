import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { board, myTurn, newGame, openApp } from './helpers';

// Plein écran sur téléphone, en portrait comme en paysage : chaque écran couvre toute la hauteur de la fenêtre et la
// dernière rangée d'actions arrive au bas de l'écran (sous le pouce), sans bande vide de plus de 24 px ; en paysage,
// le contenu occupe toute la largeur, sans colonne vide de part et d'autre.
const PHONES = [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 844, height: 390 }];
const MARGIN = 24;

test('the game board covers at least half the screen at 360x740', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openApp(page);
    await newGame(page);
    await myTurn(page);
    await expect(board(page)).toBeVisible();
    const coverage = await page.locator('.play .board-wrap').evaluate(el => {
        const { width, height } = el.getBoundingClientRect();
        return { width: width / window.innerWidth, area: (width * height) / (window.innerWidth * window.innerHeight) };
    });
    expect(coverage.width, 'part de la largeur occupée par le plateau').toBeGreaterThanOrEqual(0.9);
    expect(coverage.area, 'part de la surface occupée par le plateau').toBeGreaterThanOrEqual(0.5);
});

interface Screen { name: string; path: string; ready(page: Page): Promise<void> }
const SCREENS: Screen[] = [
    { name: 'accueil', path: './', ready: async page => { await expect(page.getByRole('button', { name: 'Nouvelle partie' })).toBeVisible(); } },
    { name: 'passe-appareil', path: './?exemple=deux-humains', ready: async page => { await expect(page.getByRole('heading', { name: /Passe l’appareil/ })).toBeVisible(); } },
    { name: 'fin', path: './?exemple=fin', ready: async page => { await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible(); } },
    { name: 'partie', path: './?exemple=echange', ready: async page => { await expect(page.getByRole('group', { name: 'Tuiles à échanger' })).toBeVisible(); } },
    { name: 'défi manqué', path: './', ready: async page => {
        await page.getByRole('button', { name: 'Défis', exact: true }).click();
        await page.getByRole('button', { name: /^Défi 1\.1/ }).click();
        await expect(page.getByTestId('hand')).toBeVisible();
        for (const key of ['ArrowLeft', 'ArrowUp', '3', 'Enter', 'v']) await page.keyboard.press(key);
        await expect(page.getByRole('heading', { name: /^Défi (manqué|réussi)$/ })).toBeVisible();
    } }
];

for (const viewport of PHONES) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport });
        for (const screen of SCREENS) {
            test(`${screen.name} fills the phone screen, actions at the bottom`, async ({ page }) => {
                await page.goto(screen.path);
                await screen.ready(page);
                const m = await page.locator('main.screen').evaluate(main => {
                    const kids = [...main.querySelectorAll('button, h1, p, li, canvas')].filter(el => {
                        const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1;
                    }).map(el => el.getBoundingClientRect());
                    return {
                        H: window.innerHeight, W: window.innerWidth,
                        top: Math.min(...kids.map(r => r.top)), bottom: Math.max(...kids.map(r => Math.min(r.bottom, window.innerHeight))),
                        left: Math.min(...kids.map(r => r.left)), right: Math.max(...kids.map(r => r.right))
                    };
                });
                console.log(`${screen.name} ${viewport.width}x${viewport.height} : ${JSON.stringify(m)}`);
                expect(m.top, 'bande vide en haut').toBeLessThanOrEqual(MARGIN);
                expect(m.H - m.bottom, 'bande vide en bas').toBeLessThanOrEqual(MARGIN);
                expect(m.left, 'bande vide à gauche').toBeLessThanOrEqual(MARGIN);
                expect(m.W - m.right, 'bande vide à droite').toBeLessThanOrEqual(MARGIN);
            });
        }
    });
}
