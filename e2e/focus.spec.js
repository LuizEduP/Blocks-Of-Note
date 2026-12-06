/* ============================================
   focus.spec.js — E2E do timer de foco (Hub, Tarefas e selo na navbar)
   Uso: npx playwright test e2e/focus.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const MIN = 60000;

/** Uma tarefa de hoje, sem horário, no formato do TasksStorage */
async function seedTask(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const iso = now.toISOString();
        localStorage.setItem('my_3d_tasks', JSON.stringify([
            { id: 'tarefa-calc', title: 'Revisar cálculo', date: today, time: '', location: '', description: '', urgency: 'medium', done: false, createdAt: iso, updatedAt: iso },
        ]));
    });
}

/** Um foco que começou `agoMs` atrás, como se tivesse sido iniciado antes de abrir a página */
async function seedRun(page, agoMs, minutes = 25) {
    await page.evaluate(({ agoMs, minutes }) => {
        const startedAt = Date.now() - agoMs;
        localStorage.setItem('commentarium_focus_run', JSON.stringify({
            id: `focus-${startedAt}`, startedAt, minutes, taskId: 'tarefa-calc', taskTitle: 'Revisar cálculo', pausedAt: null, pausedMs: 0,
        }));
    }, { agoMs, minutes });
}

test.describe('Timer de foco', () => {

    test('no Hub: escolhe a tarefa, conta, pausa e encerra', async ({ page }) => {
        await seedTask(page);
        await page.goto('/hub/');

        await page.click('#focus-open');
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'setup');
        await expect(page.locator('#focus-task')).toHaveValue('tarefa-calc');

        await page.click('#focus-start');
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'running');
        await expect(page.locator('#hub')).toHaveClass(/is-focusing/);
        await expect(page.locator('#clock-time')).toHaveText(/^2[45]:\d\d$/);
        await expect(page.locator('#clock-date')).toHaveText('Foco em Revisar cálculo');
        await expect(page).toHaveTitle(/^2[45]:\d\d · Hub/);

        await page.click('#focus-toggle');
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'paused');
        await expect(page.locator('#focus-toggle-label')).toHaveText('Continuar');
        const paused = await page.locator('#clock-time').textContent();
        await page.waitForTimeout(1500);
        await expect(page.locator('#clock-time')).toHaveText(paused || '');

        await page.click('#focus-stop');
        await expect(page.locator('.toast', { hasText: 'não contou' })).toBeVisible();
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'idle');
        await expect(page.locator('#hub')).not.toHaveClass(/is-focusing/);
    });

    test('Esc fecha o preparo sem começar', async ({ page }) => {
        await page.goto('/hub/');
        await page.click('#focus-open');
        await page.keyboard.press('Escape');
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'idle');
        await expect(page.locator('#focus-open')).toBeFocused();
    });

    test('quando o tempo acaba, grava o foco no anel e na tarefa do dia', async ({ page }) => {
        await seedTask(page);
        await seedRun(page, 25 * MIN - 1500);
        await page.goto('/hub/');

        await expect(page.locator('.toast', { hasText: 'Foco concluído: 25 min em Revisar cálculo' })).toBeVisible();
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'idle');
        await expect(page.locator('#val-foco')).toHaveText('25m');
        await expect(page.locator('#metric-total')).toHaveText('25m');
        await expect(page.locator('.act-row[data-id="tarefa-calc"] .act-time')).toHaveText('25m');
    });

    test('encerrar depois de alguns minutos grava o que foi focado', async ({ page }) => {
        await seedTask(page);
        await seedRun(page, 3 * MIN + 10000);
        await page.goto('/hub/');

        await page.click('#focus-stop');
        await expect(page.locator('.toast', { hasText: '3 min de foco registrados' })).toBeVisible();
        await expect(page.locator('#val-foco')).toHaveText('3m');
    });

    test('em Tarefas, o botão do card começa o foco e o selo aparece na navbar', async ({ page }) => {
        await seedTask(page);
        await page.goto('/tasks/');

        await expect(page.locator('.focus-pill')).toBeHidden();
        await page.locator('.tk-card[data-id="tarefa-calc"] .tk-card-focus').click();
        await expect(page.locator('.toast', { hasText: 'Foco de 25 min em Revisar cálculo' })).toBeVisible();
        await expect(page.locator('.focus-pill')).toBeVisible();
        await expect(page.locator('.focus-pill-time')).toHaveText(/^2[45]:\d\d$/);

        // Só um foco por vez
        await page.locator('.tk-card[data-id="tarefa-calc"] .tk-card-focus').click();
        await expect(page.locator('.toast', { hasText: 'Já há um foco em andamento' })).toBeVisible();

        await page.click('.focus-pill');
        await expect(page).toHaveURL(/\/hub\/$/);
        await expect(page.locator('#focus')).toHaveAttribute('data-state', 'running');
        await expect(page.locator('.focus-pill')).toHaveCount(0);
    });
});
