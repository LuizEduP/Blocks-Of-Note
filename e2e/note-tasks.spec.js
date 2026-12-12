/* ============================================
   note-tasks.spec.js — E2E das tarefas escritas nas notas ("- [ ] texto @sexta")
   Uso: npx playwright test e2e/note-tasks.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** Uma nota com uma tarefa para hoje e uma linha sem data, editada agora */
async function seedNote(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'nota-fis', title: 'Física', content: '# Semana\n- [ ] Entregar lista 3 @hoje\n- [ ] comprar caderno', createdAt: now, updatedAt: now },
        ]));
    });
}

test.describe('Tarefas escritas nas notas', () => {

    test('aparecem em Tarefas com o nome da nota, e concluir muda a nota', async ({ page }) => {
        await seedNote(page);
        await page.goto('/tasks/');
        await page.click('.tk-filter[data-filter="today"]');

        const card = page.locator('.tk-card', { hasText: 'Entregar lista 3' });
        await expect(card).toHaveCount(1);
        await expect(card.locator('.tk-card-note')).toHaveText('Física');
        await expect(card.locator('.tk-card-delete')).toHaveCount(0);
        // A linha sem data não vira tarefa
        await expect(page.locator('.tk-card', { hasText: 'comprar caderno' })).toHaveCount(0);

        await card.click();
        await expect(card).toHaveClass(/done/);
        const content = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes'))[0].content);
        expect(content).toMatch(/- \[x\] Entregar lista 3 @\d{2}\/\d{2}/);
        expect(content).toContain('- [ ] comprar caderno');
    });

    test('o nome da nota no card abre a nota', async ({ page }) => {
        await seedNote(page);
        await page.goto('/tasks/');
        await page.locator('.tk-card-note', { hasText: 'Física' }).click();

        await expect(page).toHaveURL(/\/notes\//);
        await expect(page.locator('#note-modal')).toBeVisible();
        await expect(page.locator('#note-title-input')).toHaveValue('Física');
    });

    test('aparecem no Hub e concluir pela lista do dia marca a nota', async ({ page }) => {
        await seedNote(page);
        await page.goto('/hub/');
        const item = page.locator('#today-list .today-item', { hasText: 'Entregar lista 3' });
        await expect(item).toHaveCount(1);

        await item.click();
        await expect(page.locator('#today-count')).toHaveText('1 de 1 feitas');
        const content = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes'))[0].content);
        expect(content).toMatch(/- \[x\] Entregar lista 3/);
    });

    test('ao fechar a nota, @amanhã vira a data fixa', async ({ page }) => {
        await page.goto('/notes/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Química');
        await page.locator('#note-text').fill('- [ ] Relatório @amanhã');
        await page.keyboard.press('Escape');

        const expected = await page.evaluate(() => {
            const d = new Date();
            d.setDate(d.getDate() + 1);
            return `- [ ] Relatório @${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
        });
        const content = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes'))[0].content);
        expect(content).toBe(expected);
    });
});
