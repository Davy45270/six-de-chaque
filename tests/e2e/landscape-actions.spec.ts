import { test, expect } from '@playwright/test';
import { myTurn, openApp } from './helpers';

// Téléphone en paysage : les actions restent sous le pouce, au bas de l'écran. Au rejeu, les commandes pas à pas sont
// calées en bas ; en partie, la barre de commandes reste visible au bas du panneau, même avec un long historique.
const H = 390, MARGIN = 24;
test.use({ viewport: { width: 844, height: H } });

test('in landscape the replay step controls sit at the bottom of the screen', async ({ page }) => {
    await page.goto('./?exemple=fin');
    await page.getByRole('button', { name: 'Revoir la partie' }).click();
    await expect(page.getByRole('heading', { name: 'Rejeu' })).toBeVisible();
    const box = await page.locator('main.replay > .menu').boundingBox();
    if (!box) throw new Error('commandes du rejeu absentes');
    expect(box.y + box.height).toBeGreaterThanOrEqual(H - MARGIN);
    expect(box.y + box.height).toBeLessThanOrEqual(H + 1);
});

test('in landscape the turn controls stay visible at the bottom of the panel, with a long history', async ({ page }) => {
    await page.goto('./?exemple=position-morte');
    await expect(page.getByTestId('turn')).toHaveText(/^À toi/, { timeout: 20_000 });
    const m = await page.locator('main.play .controls').evaluate(el => {
        const panel = el.parentElement!;
        panel.scrollTop = 0;
        const r = el.getBoundingClientRect(), p = panel.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, panelTop: p.top, panelBottom: Math.min(p.bottom, window.innerHeight), scrolls: panel.scrollHeight > panel.clientHeight };
    });
    expect(m.bottom).toBeLessThanOrEqual(m.panelBottom + 1);
    expect(m.top).toBeGreaterThanOrEqual(m.panelTop - 1);
    expect(m.bottom).toBeGreaterThanOrEqual(H - MARGIN);
});

// Position morte en paysage (relecture visuelle du 22/11) : l'encart d'explication ne doit pas écraser l'historique ;
// le dernier coup reste lisible au-dessus des commandes, sans faire défiler le panneau, et aucun score ne se termine
// par un séparateur orphelin quand la carte passe à la ligne.
test('in landscape a dead position still shows the last move above the controls', async ({ page }) => {
    await page.goto('./?exemple=position-morte');
    await expect(page.getByTestId('dead-position')).toBeVisible({ timeout: 20_000 });
    const m = await page.locator('main.play .panel').evaluate(panel => {
        panel.scrollTop = 0;
        const li = panel.querySelector('.history li')!.getBoundingClientRect();
        const controls = panel.querySelector('.controls')!.getBoundingClientRect();
        // Tout ce qui précède les commandes finit au-dessus d'elles (rien n'est recouvert par la barre collée en bas).
        const covered = [...panel.children].filter(c => !c.classList.contains('controls') && c.getBoundingClientRect().height > 0
            && c.getBoundingClientRect().bottom > controls.top + 1).map(c => `${c.tagName.toLowerCase()}.${c.className} (bas ${Math.round(c.getBoundingClientRect().bottom)} > ${Math.round(controls.top)})`);
        return { liTop: li.top, liBottom: li.bottom, controlsTop: controls.top, panelTop: panel.getBoundingClientRect().top, covered };
    });
    expect(m.covered, 'éléments recouverts par les commandes').toEqual([]);
    expect(m.liTop, 'dernier coup au-dessus du panneau').toBeGreaterThanOrEqual(m.panelTop - 1);
    expect(m.liBottom, `dernier coup caché sous les commandes (${Math.round(m.liBottom)} > ${Math.round(m.controlsTop)})`).toBeLessThanOrEqual(m.controlsTop + 1);
    const orphans = await page.locator('.players .tally').evaluateAll(els => els.flatMap(el => {
        // Lignes visuelles du score : un « · » visible ne doit jamais finir ni commencer une ligne.
        const range = document.createRange();
        const box = el.getBoundingClientRect();
        const out: string[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = n.textContent ?? '';
            for (let i = t.indexOf('·'); i >= 0; i = t.indexOf('·', i + 1)) {
                range.setStart(n, i); range.setEnd(n, i + 1);
                const r = range.getBoundingClientRect();
                if (r.width > 0 && r.right > box.left && r.left < box.right) {
                    const sameLine = [...el.children].every(c => Math.abs(c.getBoundingClientRect().top - r.top) < r.height);
                    if (!sameLine) out.push(el.textContent);
                }
            }
        }
        return out;
    }));
    expect(orphans).toEqual([]);
});

// Défi en paysage (second regard du 22/11) : sans historique, les commandes restaient au milieu du panneau, sur une
// bande vide d'une centaine de pixels ; elles doivent être calées au bas de l'écran comme en partie.
test('in landscape the challenge controls sit at the bottom of the screen', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Défis', exact: true }).click();
    await page.getByRole('button', { name: /^Défi 1\.1/ }).click();
    await myTurn(page);
    const box = await page.locator('main.play .controls').boundingBox();
    if (!box) throw new Error('commandes du défi absentes');
    expect(box.y + box.height, `bas des commandes ${box.y + box.height}`).toBeGreaterThanOrEqual(H - MARGIN);
    expect(box.y + box.height).toBeLessThanOrEqual(H + 1);
});
