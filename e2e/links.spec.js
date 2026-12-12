/* ============================================
   links.spec.js — E2E dos vínculos (botão Vincular) e do mapa no documento
   O editor dos Documentos vem do CDN: precisa de internet
   Uso: npx playwright test e2e/links.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

async function seed(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const at = (m) => `2026-12-0${m}T10:00:00.000Z`;
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'n1', title: 'Reunião com cliente', content: 'pauta', createdAt: at(1), updatedAt: at(3) },
            { id: 'n2', title: 'Ideias de "marketing"', content: 'algo', createdAt: at(1), updatedAt: at(2) },
            { id: 'n3', title: 'Receita de bolo', content: 'farinha', createdAt: at(1), updatedAt: at(1) },
        ]));
        localStorage.setItem('commentarium_documents', JSON.stringify([
            { id: 'd1', title: 'Proposta comercial', content: 'Texto da proposta', createdAt: at(1), updatedAt: at(4) },
        ]));
    });
}

const linkStore = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('commentarium_links') || '[]'));

test.describe('Vínculos', () => {
    test('nas Notas, Vincular liga várias de uma vez; vale nos dois sentidos e aparece no mapa', async ({ page }) => {
        await seed(page);
        await page.goto('/notes/?open=n1');
        const panel = page.locator('#note-links');
        await expect(panel).toBeVisible();
        await expect(panel.locator('.link-empty')).toBeVisible();

        await panel.getByRole('button', { name: 'Vincular' }).click();
        await expect(panel.locator('.link-search-input')).toBeFocused();
        // A própria nota não aparece para ligar; documentos aparecem
        await expect(panel.locator('.link-option')).toHaveCount(3);
        await panel.locator('.link-option', { hasText: 'Proposta comercial' }).click();
        await page.fill('#note-links .link-search-input', 'marketing');
        await page.keyboard.press('Enter');
        await expect(panel.locator('.link-confirm')).toHaveText('Vincular 2');
        await panel.locator('.link-confirm').click();

        await expect(panel.locator('.link-chip')).toHaveText(['Proposta comercial', 'Ideias de "marketing"']);
        expect(await linkStore(page)).toHaveLength(2);

        // A outra nota mostra o vínculo de volta
        await panel.locator('.link-chip', { hasText: 'marketing' }).locator('.link-open').click();
        await expect(page.locator('#note-title-input')).toHaveValue('Ideias de "marketing"');
        await expect(panel.locator('.link-chip')).toHaveText(['Reunião com cliente']);

        // Desvincular tira dos dois lados
        await panel.locator('.link-remove').click();
        await expect(panel.locator('.link-chip')).toHaveCount(0);
        expect(await linkStore(page)).toHaveLength(1);

        // O mapa mostra o documento (quadradinho) e a ligação
        await page.keyboard.press('Escape');
        await page.click('#btn-map');
        await expect(page.locator('#map-summary')).toHaveText('3 notas · 1 documento · 1 ligação');
        await expect(page.locator('.map-node.is-doc')).toHaveCount(1);
        await page.click('.map-node.is-doc .map-dot');
        await expect(page).toHaveURL(/\/docs\/\?doc=d1/);
        await expect(page.locator('#doc-title')).toHaveValue('Proposta comercial');
        await expect(page.locator('#doc-links .link-chip')).toHaveText(['Reunião com cliente']);
    });

    test('nos Documentos, /mapa põe o mapa no texto e /vincular abre a escolha', async ({ page }) => {
        await seed(page);
        await page.goto('/docs/?doc=d1');
        const prose = page.locator('.doc-prose');
        await expect(prose).toBeVisible();
        await prose.click();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await page.keyboard.type('/mapa');
        await page.keyboard.press('Enter');

        const map = page.locator('.map-block');
        await expect(map).toBeVisible();
        await expect(map.locator('.map-block-summary')).toHaveText('3 notas · 1 documento · 0 ligações');
        await expect(map.locator('.map-node.is-current')).toHaveCount(1);
        await expect.poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('commentarium_documents'))[0].content))).toContain('![[mapa]]');

        await page.keyboard.type('/vincular');
        await page.keyboard.press('Enter');
        const panel = page.locator('#doc-links');
        await expect(panel.locator('.link-search-input')).toBeFocused();
        await panel.locator('.link-option', { hasText: 'Receita de bolo' }).click();
        await panel.locator('.link-confirm').click();
        await expect(panel.locator('.link-chip')).toHaveText(['Receita de bolo']);
        // O mapa no texto se atualiza com a ligação nova
        await expect(map.locator('.map-block-summary')).toHaveText('3 notas · 1 documento · 1 ligação');

        // Clicar numa nota do mapa abre a nota
        await map.locator('.map-node[data-id="n3"] .map-dot').click();
        await expect(page).toHaveURL(/\/notes\//);
        await expect(page.locator('#note-title-input')).toHaveValue('Receita de bolo');
    });
});
