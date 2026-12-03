import { test, expect } from '@playwright/test';

// Rejeu sur téléphone en paysage bas (640 × 360) : la colonne de droite est étroite ; un nom de joueur long, permis
// par la configuration (20 caractères), doit passer à la ligne dans les scores et la description du coup, sans
// déborder de l'écran.
test.use({ viewport: { width: 640, height: 360 } });

test('in landscape the replay text wraps a long player name instead of overflowing the screen', async ({ page }) => {
    await page.goto('./?exemple=fin');
    await page.getByRole('button', { name: 'Revoir la partie' }).click();
    await expect(page.getByRole('heading', { name: 'Rejeu' })).toBeVisible();
    const long = 'W'.repeat(20);
    const m = await page.locator('main.replay').evaluate((main, name) => {
        const scores = main.querySelector('.scores')!;
        const step = main.querySelector('[data-testid="replay-step"]')!;
        scores.textContent = `${name} 42 · ${name} 40`;
        step.textContent = `Coup 3 sur 3 — ${name} pose 2 tuiles pour 5 points.`;
        // Le nom fait 316 px dans la police de la CI (DejaVu Sans, 16 px) pour une colonne de 260 px ; une autre police
        // peut le rendre plus étroit : la taille du texte est alors portée au point où le nom dépasse la colonne d'un
        // cinquième, pour que le test éprouve toujours le passage à la ligne.
        const probe = document.createElement('span');
        probe.textContent = name;
        scores.append(probe);
        const ratio = probe.getBoundingClientRect().width / scores.clientWidth;
        probe.remove();
        if (ratio < 1.2) for (const p of [scores, step]) (p as HTMLElement).style.fontSize = `${parseFloat(getComputedStyle(p).fontSize) * 1.2 / ratio}px`;
        const right = (el: Element) => el.getBoundingClientRect().right;
        const scoreText = document.createRange();
        scoreText.selectNodeContents(scores);
        const lines = [...scoreText.getClientRects()];
        return {
            scores: right(scores), step: right(step), width: window.innerWidth,
            scroll: document.documentElement.scrollWidth,
            scoreLines: new Set(lines.map(line => line.top)).size,
            scoreTextRight: Math.max(...lines.map(line => line.right))
        };
    }, long);
    expect(m.scoreLines).toBeGreaterThan(1);
    expect(m.scoreTextRight).toBeLessThanOrEqual(m.scores + 1);
    expect(m.scores, `scores jusqu'à ${m.scores}`).toBeLessThanOrEqual(m.width + 1);
    expect(m.step, `coup jusqu'à ${m.step}`).toBeLessThanOrEqual(m.width + 1);
    expect(m.scroll).toBeLessThanOrEqual(m.width + 1);
});
