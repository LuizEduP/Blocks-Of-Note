/* ============================================
   note-map.spec.js — E2E do mapa das notas
   Uso: npx playwright test e2e/note-map.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

async function seed(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        const note = (id, title, content) => ({ id, title, content, createdAt: now, updatedAt: now });
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            note('a', 'Derivadas', 'Ver [[Limites]] e [[Regra da cadeia]]'),
            note('b', 'Limites', 'Base para [[Derivadas]]'),
            note('c', 'Regra da cadeia', ''),
            note('d', 'Lista de compras', 'pão, leite'),
        ]));
    });
}

test.describe('Mapa das notas', () => {

    test('o botão Mapa mostra as notas e as ligações; apontar destaca as vizinhas e clicar abre a nota', async ({ page }) => {
        await seed(page);
        await page.goto('/notes/');
        await page.click('#btn-map');

        await expect(page.locator('#map-modal')).toHaveClass(/modal-open/);
        await expect(page.locator('#map-summary')).toHaveText('4 notas · 2 ligações');
        await expect(page.locator('.map-node')).toHaveCount(4);
        await expect(page.locator('.map-edge')).toHaveCount(2);
        await expect(page.locator('.map-node[data-id="d"]')).toHaveClass(/is-orphan/);

        await page.hover('.map-node[data-id="c"] .map-dot');
        await expect(page.locator('#map-svg')).toHaveClass(/is-staging/);
        await expect(page.locator('.map-node.is-lit')).toHaveCount(2);
        await expect(page.locator('.map-node[data-id="b"]')).not.toHaveClass(/is-lit/);

        await page.click('.map-node[data-id="b"] .map-dot');
        await expect(page.locator('#map-modal')).not.toHaveClass(/modal-open/);
        await expect(page.locator('#note-modal')).toHaveClass(/modal-open/);
        await expect(page.locator('#note-title-input')).toHaveValue('Limites');
    });

    test('pelo teclado: Tab chega nas notas, Enter abre e Esc fecha o mapa', async ({ page }) => {
        await seed(page);
        await page.goto('/notes/?map=1');

        await expect(page.locator('#map-modal')).toHaveClass(/modal-open/);
        await expect(page.locator('#map-close')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.locator('#map-modal')).not.toHaveClass(/modal-open/);
        await expect(page.locator('#btn-map')).toBeFocused();

        await page.click('#btn-map');
        await page.locator('.map-node[data-id="a"]').focus();
        await expect(page.locator('.map-node.is-lit')).toHaveCount(3);
        await page.keyboard.press('Enter');
        await expect(page.locator('#note-title-input')).toHaveValue('Derivadas');
    });

    test('sem ligações, o mapa ensina a ligar', async ({ page }) => {
        await page.goto('/notes/');
        await page.evaluate(() => {
            const now = new Date().toISOString();
            localStorage.clear();
            localStorage.setItem('my_3d_notes', JSON.stringify([{ id: 'x', title: 'Solta', content: '', createdAt: now, updatedAt: now }]));
        });
        await page.reload();
        await page.click('#btn-map');
        await expect(page.locator('#map-summary')).toHaveText('1 nota · 0 ligações');
        await expect(page.locator('#map-hint')).toContainText('Escreva [[título de outra nota]]');
    });
});
