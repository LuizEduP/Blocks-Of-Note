/* ============================================
   palette.spec.js — E2E da busca rápida (Ctrl+K)
   Uso: npx playwright test e2e/palette.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** Grava uma nota e uma tarefa direto no localStorage, no formato dos módulos */
async function seed(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'nota-calc', title: 'Cálculo', content: 'Regra da cadeia', createdAt: now, updatedAt: now },
        ]));
        localStorage.setItem('my_3d_tasks', JSON.stringify([
            { id: 'tarefa-prova', title: 'Prova de física', date: '', time: '', location: 'Sala 204', description: '', urgency: 'high', done: false, createdAt: now, updatedAt: now },
        ]));
    });
    await page.reload();
}

test.describe('Busca rápida (Ctrl+K)', () => {

    test('abre com Ctrl+K e pelo botão da navbar, e fecha com Esc', async ({ page }) => {
        await page.goto('/');
        await page.keyboard.press('Control+k');
        await expect(page.locator('.palette')).toBeVisible();
        await expect(page.locator('.palette-input')).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(page.locator('.palette')).toBeHidden();

        await page.click('.palette-trigger');
        await expect(page.locator('.palette')).toBeVisible();
    });

    test('vai para uma página pelo nome', async ({ page }) => {
        await page.goto('/');
        await page.keyboard.press('Control+k');
        await page.keyboard.type('hub');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/hub\/$/);
    });

    test('acha a nota sem acento e abre o editor nela', async ({ page }) => {
        await seed(page);
        await page.keyboard.press('Control+k');
        await page.keyboard.type('calculo');
        await expect(page.locator('.palette-item.is-active')).toContainText('Cálculo');

        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/notes\/$/);
        await expect(page.locator('#note-modal')).toBeVisible();
        await expect(page.locator('#note-title-input')).toHaveValue('Cálculo');
    });

    test('acha a tarefa pelo local e destaca o card', async ({ page }) => {
        await seed(page);
        await page.keyboard.press('Control+k');
        await page.keyboard.type('sala 204');
        await expect(page.locator('.palette-item.is-active')).toContainText('Prova de física');

        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/tasks\/$/);
        await expect(page.locator('.tk-card[data-id="tarefa-prova"]')).toHaveClass(/is-highlight/);
    });

    test('a ação Nova tarefa leva ao campo de nova tarefa', async ({ page }) => {
        await page.goto('/hub/');
        await page.keyboard.press('Control+k');
        await page.keyboard.type('nova tarefa');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/tasks\/$/);
        await expect(page.locator('#tk-quick-input')).toBeFocused();
    });

    test('setas escolhem o resultado', async ({ page }) => {
        await page.goto('/');
        await page.keyboard.press('Control+k');
        const first = await page.locator('.palette-item.is-active').textContent();
        await page.keyboard.press('ArrowDown');
        const second = await page.locator('.palette-item.is-active').textContent();
        expect(second).not.toBe(first);
    });

    test('no editor de notas, Ctrl+K dentro do texto continua criando link', async ({ page }) => {
        await page.goto('/notes/');
        await page.click('#btn-create');
        await page.locator('#note-text').click();
        await page.keyboard.press('Control+k');

        await expect(page.locator('.palette')).toHaveCount(0);
        await expect(page.locator('#note-text')).toHaveValue('[texto](https://)');
    });

    test('na página de Tarefas, N vai para o campo de nova tarefa', async ({ page }) => {
        await page.goto('/tasks/');
        await page.locator('body').click();
        await page.keyboard.press('n');
        await expect(page.locator('#tk-quick-input')).toBeFocused();
    });
});
