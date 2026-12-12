/* ============================================
   reading.spec.js — Caixas de destaque, prévia do [[link]], palavras e sumário
   O editor dos Documentos vem do CDN: precisa de internet
   Uso: npx playwright test e2e/reading.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

async function seed(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'n1', title: 'Viagem', content: '> [!dica] Leve um casaco\n\n> [!atenção]\n> Passaporte vence em março\n\nVer [[Roteiro]]', createdAt: now, updatedAt: now },
            { id: 'n2', title: 'Roteiro', content: '## Dia 1\nMuseu e praia ao fim da tarde', createdAt: now, updatedAt: now },
        ]));
        localStorage.setItem('commentarium_documents', JSON.stringify([
            { id: 'd1', title: 'Relatório', content: '# Introdução\n\ntexto\n\n## Resultados\n\nmais texto\n\n## Conclusão\n\nfim', createdAt: now, updatedAt: now },
        ]));
    });
}

test.describe('Leitura', () => {
    test('nas Notas: caixas de destaque, palavras e a prévia ao passar o mouse no [[link]]', async ({ page }) => {
        await seed(page);
        await page.goto('/notes/?open=n1');
        const view = page.locator('#note-view');
        await expect(view.locator('.callout--dica')).toContainText('Leve um casaco');
        await expect(view.locator('.callout--dica .callout-title')).toHaveText('Dica');
        await expect(view.locator('.callout--atencao')).toContainText('Passaporte vence em março');
        await expect(page.locator('#note-char-count')).toHaveText(/^\d+ palavras · 1 min de leitura$/);

        await view.locator('a.wikilink', { hasText: 'Roteiro' }).hover();
        const preview = page.locator('.link-preview');
        await expect(preview).toBeVisible();
        await expect(preview).toContainText('Roteiro');
        await expect(preview).toContainText('Museu e praia');
        await page.mouse.move(5, 5);
        await expect(preview).toBeHidden();
    });

    test('nos Documentos: palavras na barra e o sumário leva até o título', async ({ page }) => {
        await seed(page);
        await page.goto('/docs/?doc=d1');
        await expect(page.locator('.doc-prose h2', { hasText: 'Conclusão' })).toBeVisible();
        await expect(page.locator('#doc-words')).toHaveText('7 palavras · 1 min de leitura');
        const toc = page.locator('#doc-toc');
        await expect(toc).toBeVisible();
        await expect(toc.locator('.doc-toc-item')).toHaveText(['Introdução', 'Resultados', 'Conclusão']);
        await expect(toc.locator('.doc-toc-item.is-h2')).toHaveCount(2);
        await toc.getByRole('button', { name: 'Conclusão' }).click();
        await expect(page.locator('.doc-prose h2', { hasText: 'Conclusão' })).toBeInViewport();
    });
});
