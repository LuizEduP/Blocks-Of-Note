/* ============================================
   task-board.spec.js — E2E do Quadro das Tarefas (colunas por urgência)
   Uso: npx playwright test e2e/task-board.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Tarefas — Quadro', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/tasks/');
        await page.evaluate(() => {
            const now = new Date().toISOString();
            localStorage.clear();
            localStorage.setItem('my_3d_tasks', JSON.stringify([
                { id: 't1', title: 'Pagar a conta de luz', urgency: 'extra', done: false, createdAt: now, updatedAt: now },
                { id: 't2', title: 'Ligar para a Ana', urgency: 'low', done: false, createdAt: now, updatedAt: now },
                { id: 't3', title: 'Já feita', urgency: 'low', done: true, createdAt: now, updatedAt: now },
            ]));
        });
        await page.goto('/tasks/?quadro');
    });

    test('mostra as pendentes em quatro colunas, de I a IV', async ({ page }) => {
        await expect(page.locator('.tk-filter[data-filter="board"]')).toHaveClass(/active/);
        await expect(page.locator('.bd-col')).toHaveCount(4);
        await expect(page.locator('.bd-col[data-urgency="extra"] .tk-card')).toHaveText(/Pagar a conta de luz/);
        await expect(page.locator('.bd-col[data-urgency="low"] .tk-card')).toHaveCount(1);
        await expect(page.locator('.bd-col[data-urgency="medium"] .bd-free')).toBeVisible();
        await expect(page.locator('[data-count="board"]')).toHaveText('2');
    });

    test('arrastar para outra coluna troca a urgência', async ({ page }) => {
        await page.locator('.bd-col[data-urgency="low"] .tk-card').dragTo(page.locator('.bd-col[data-urgency="high"]'));
        await expect(page.locator('.bd-col[data-urgency="high"] .tk-card')).toHaveText(/Ligar para a Ana/);
        await expect(page.locator('.bd-col[data-urgency="low"] .tk-card')).toHaveCount(0);
        await expect(page.locator('.toast').last()).toContainText('Urgência III');
        const urgency = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks')).find(t => t.id === 't2').urgency);
        expect(urgency).toBe('high');
    });
});
