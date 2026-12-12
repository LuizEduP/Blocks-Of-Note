/* ============================================
   history.spec.js — E2E do histórico de versões (Notas e Documentos)
   O editor dos Documentos vem do CDN: precisa de internet
   Uso: npx playwright test e2e/history.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

async function seed(page) {
    await page.goto('/');
    await page.evaluate(async () => {
        const now = new Date().toISOString();
        localStorage.clear();
        await new Promise(resolve => { const r = indexedDB.deleteDatabase('commentarium-history'); r.onsuccess = r.onerror = r.onblocked = resolve; });
        localStorage.setItem('my_3d_notes', JSON.stringify([{ id: 'n1', title: 'Lista', content: 'primeira versão', createdAt: now, updatedAt: now }]));
        localStorage.setItem('commentarium_documents', JSON.stringify([{ id: 'd1', title: 'Plano', content: 'texto antigo', createdAt: now, updatedAt: now }]));
    });
}

test.describe('Histórico de versões', () => {
    test('nas Notas: a versão de quando abriu fica guardada e dá para restaurar', async ({ page }) => {
        await seed(page);
        await page.goto('/notes/?open=n1');
        await page.click('#btn-mode');
        await page.fill('#note-text', 'segunda versão, reescrita');
        await page.click('#btn-history');

        const dialog = page.locator('.history-dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('.history-item')).toHaveCount(2);
        await expect(dialog.locator('.history-item').first()).toContainText('Como está agora');
        await expect(dialog.locator('[data-history="restore"]')).toBeHidden();

        await dialog.locator('.history-item').nth(1).click();
        await expect(dialog.locator('#history-preview')).toContainText('primeira versão');
        await dialog.locator('[data-history="restore"]').click();
        await expect(dialog).toBeHidden();
        await expect(page.locator('#note-text')).toHaveValue('primeira versão');
        await expect(page.locator('.toast').last()).toContainText('Voltou para a versão');

        // A versão reescrita continua lá
        await page.click('#btn-history');
        await expect(dialog.locator('.history-item')).toHaveCount(3);
    });

    test('nos Documentos: restaurar abre o documento com o texto antigo', async ({ page }) => {
        await seed(page);
        await page.goto('/docs/?doc=d1');
        const editor = page.locator('.doc-prose');
        await expect(editor).toContainText('texto antigo');
        await editor.click();
        await page.keyboard.press('Control+A');
        await page.keyboard.type('texto novo');
        await page.click('#doc-history');

        const dialog = page.locator('.history-dialog');
        await expect(dialog.locator('.history-item')).toHaveCount(2);
        await dialog.locator('.history-item').nth(1).click();
        await dialog.locator('[data-history="restore"]').click();
        await expect(page.locator('#doc-editor .doc-prose')).toContainText('texto antigo');
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('commentarium_documents'))[0].content);
        expect(stored).toBe('texto antigo');
    });
});
