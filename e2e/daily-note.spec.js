/* ============================================
   daily-note.spec.js — E2E da nota do dia
   Uso: npx playwright test e2e/daily-note.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Nota do dia', () => {

    test('o botão do Hub cria a nota com as tarefas de hoje e, de novo, abre a mesma', async ({ page }) => {
        await page.goto('/hub/');
        await page.evaluate(() => {
            const now = new Date().toISOString();
            localStorage.clear();
            localStorage.setItem('my_3d_tasks', JSON.stringify([
                { id: 't1', title: 'Prova de cálculo', date: Utils.toDateKey(new Date()), time: '14:00', location: 'Sala 204', description: '', urgency: 'high', done: false, createdAt: now, updatedAt: now },
            ]));
        });
        await page.reload();

        await page.click('#btn-today-note');
        await expect(page).toHaveURL(/\/notes\/$/);
        await expect(page.locator('#note-modal')).toBeVisible();
        const title = await page.evaluate(() => {
            const [y, m, d] = Utils.toDateKey(new Date()).split('-');
            return `Dia ${d}/${m}/${y}`;
        });
        await expect(page.locator('#note-title-input')).toHaveValue(title);
        await expect(page.locator('#note-view')).toContainText('Prova de cálculo (14:00, Sala 204)');
        await page.keyboard.press('Escape');

        await page.goto('/hub/');
        await page.click('#btn-today-note');
        await expect(page.locator('#note-title-input')).toHaveValue(title);
        const count = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes')).length);
        expect(count).toBe(1);
    });

    test('Ctrl+K "nota do dia" abre a nota na própria página de Notas', async ({ page }) => {
        await page.goto('/notes/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await page.keyboard.press('Control+k');
        await page.keyboard.type('nota do dia');
        await expect(page.locator('.palette-item.is-active')).toContainText('Nota do dia');
        await page.keyboard.press('Enter');

        await expect(page.locator('#note-modal')).toBeVisible();
        await expect(page.locator('#note-title-input')).toHaveValue(/^Dia \d{2}\/\d{2}\/\d{4}$/);
        await expect(page.locator('#note-view')).toContainText('Nada marcado para hoje');
    });
});
