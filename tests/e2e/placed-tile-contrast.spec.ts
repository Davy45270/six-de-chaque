import { test, expect } from '@playwright/test';
import { handTiles, myTurn, newGame, openApp } from './helpers';

// Une tuile posée en fantôme reste dans la main, marquée « posée » : son glyphe et son initiale gardent tout leur
// contraste (aucune opacité réduite sur l'image ni sur ses parents) ; la marque est un contour pointillé.
for (const highContrast of [false, true]) {
    test(`a ghost-placed tile keeps its glyph fully opaque in the hand${highContrast ? ' in high contrast' : ''}`, async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 740 });
        await openApp(page, 'clavier');
        if (highContrast) await page.getByLabel('Contraste élevé').check();
        await newGame(page);
        await myTurn(page);
        await expect(handTiles(page)).toHaveCount(6);
        await page.keyboard.press('1');
        await page.keyboard.press('Enter');
        const placed = page.locator('[data-testid="hand"] .tile.placed');
        await expect(placed).toHaveCount(1);
        const { opacity, outline } = await placed.evaluate(button => {
            let opacity = 1;
            for (let el: Element | null = button.querySelector('img'); el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
            return { opacity, outline: getComputedStyle(button).outlineStyle };
        });
        expect(opacity).toBe(1);
        expect(outline).toBe('dashed');
    });
}
