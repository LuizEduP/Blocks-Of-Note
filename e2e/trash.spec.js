/* ============================================
   trash.spec.js — E2E da Lixeira (Notas e Documentos)
   Uso: npx playwright test e2e/trash.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

async function seed(page) {
    await page.goto('/notes/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'n1', title: 'Receita de bolo', content: 'farinha', createdAt: now, updatedAt: now },
            { id: 'n2', title: 'Ideias', content: 'algo', createdAt: now, updatedAt: now },
        ]));
    });
    await page.reload();
}

test.describe('Lixeira', () => {
    test('a nota apagada vai para a lixeira, volta pelo Restaurar e some de vez pelo Apagar de vez', async ({ page }) => {
        await seed(page);
        await expect(page.locator('#btn-trash')).toBeHidden();

        await page.click('#btn-remove');
        await page.locator('.note-card', { hasText: 'Receita de bolo' }).click();
        await expect(page.locator('.note-card')).toHaveCount(1);
        await expect(page.locator('#btn-trash')).toBeVisible();
        await expect(page.locator('#btn-trash')).toContainText('1');

        await page.click('#btn-trash');
        const item = page.locator('.trash-item');
        await expect(item).toHaveCount(1);
        await expect(item).toContainText('Receita de bolo');
        await expect(item).toContainText('some em 30 dias');
        await item.getByRole('button', { name: 'Restaurar' }).click();
        await expect(page.locator('#trash-empty')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('.note-card', { hasText: 'Receita de bolo' })).toHaveCount(1);
        await expect(page.locator('#btn-trash')).toBeHidden();

        // De novo, agora apagando de vez
        await page.click('#btn-remove');
        await page.locator('.note-card', { hasText: 'Ideias' }).click();
        await page.click('#btn-trash');
        page.once('dialog', d => d.accept());
        await page.locator('.trash-item').getByRole('button', { name: /de vez/ }).click();
        await expect(page.locator('#trash-empty')).toBeVisible();
        const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes')).map(n => n.id));
        expect(ids).toEqual(['n1']);
    });

    test('Desfazer no aviso devolve a nota; nota vazia fechada não vai para a lixeira', async ({ page }) => {
        await seed(page);
        await page.click('#btn-remove');
        await page.locator('.note-card', { hasText: 'Ideias' }).click();
        await page.locator('.toast-action', { hasText: 'Desfazer' }).click();
        await expect(page.locator('.note-card', { hasText: 'Ideias' })).toHaveCount(1);

        await page.click('#btn-create');
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-trash')).toBeHidden();
    });

    test('?lixeira=1 (Ctrl+K "Lixeira") abre a lixeira com os documentos também', async ({ page }) => {
        await seed(page);
        await page.evaluate(() => localStorage.setItem('commentarium_trash', JSON.stringify([
            { kind: 'doc', item: { id: 'd1', title: 'Plano de viagem', content: 'roteiro', createdAt: '', updatedAt: '' }, deletedAt: new Date().toISOString() },
        ])));
        await page.goto('/notes/?lixeira=1');
        await expect(page.locator('.trash-item')).toContainText('Documento');
        await page.locator('.trash-item').getByRole('button', { name: 'Restaurar' }).click();
        await expect(page.locator('#trash-empty')).toBeVisible();
        const docs = await page.evaluate(() => JSON.parse(localStorage.getItem('commentarium_documents')).map(d => d.title));
        expect(docs).toEqual(['Plano de viagem']);
    });
});
