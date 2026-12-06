/* ============================================
   tasks.spec.js — E2E da página de Tarefas (/tasks/)
   Uso: npx playwright test e2e/tasks.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const TASKS_URL = '/tasks/';

async function addTask(page, title) {
    await page.locator('#tk-quick-input').fill(title);
    await page.locator('#tk-quick-input').press('Enter');
}

test.describe('Tarefas — CRUD E2E', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto(TASKS_URL);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
    });

    test('deve carregar a página de tarefas', async ({ page }) => {
        await expect(page).toHaveTitle(/Tarefas/);
        await expect(page.locator('#tk-quick-input')).toBeVisible();
        await expect(page.locator('#tk-stats')).toHaveText('0 tarefas');
        await expect(page.locator('.tk-empty')).toBeVisible();
    });

    test('deve mostrar erro ao adicionar sem título', async ({ page }) => {
        await page.click('#tk-quick-btn');
        await expect(page.locator('.toast-error')).toContainText('título');
    });

    test('deve criar uma tarefa com Enter', async ({ page }) => {
        await addTask(page, 'Tarefa E2E');

        await expect(page.locator('.tk-card')).toHaveCount(1);
        await expect(page.locator('.tk-card-title')).toHaveText('Tarefa E2E');
        await expect(page.locator('.toast-success')).toBeVisible();
        await expect(page.locator('#tk-quick-input')).toHaveValue('');
        await expect(page.locator('#tk-stats')).toHaveText('1 tarefa');
    });

    test('deve criar tarefa com detalhes', async ({ page }) => {
        await page.click('#tk-details-toggle');
        await expect(page.locator('#tk-expanded')).toBeVisible();

        await page.locator('#tk-time').fill('10:30');
        await page.locator('#tk-location').fill('Escritório');
        await page.locator('#tk-desc').fill('Descrição detalhada.');
        await addTask(page, 'Tarefa Completa');

        const card = page.locator('.tk-card');
        await expect(card).toContainText('Escritório');
        await expect(card).toContainText('10:30');
        await expect(card.locator('.tk-card-desc')).toHaveText('Descrição detalhada.');
    });

    test('deve aplicar a urgência escolhida', async ({ page }) => {
        await page.click('.tk-urgency-btn[data-urgency="extra"]');
        await expect(page.locator('.tk-urgency-btn[data-urgency="extra"]')).toHaveClass(/active/);

        await addTask(page, 'Muito urgente');
        await expect(page.locator('.tk-card-badge.extra')).toBeVisible();
    });

    test('deve usar a data de hoje por padrão e aparecer no filtro Hoje', async ({ page }) => {
        const today = await page.evaluate(() => Utils.toDateKey(new Date()));
        await expect(page.locator('#tk-date')).toHaveValue(today);

        await addTask(page, 'Para hoje');
        await page.click('.tk-filter[data-filter="today"]');
        await expect(page.locator('.tk-card')).toHaveCount(1);
    });

    test('deve concluir e reabrir uma tarefa', async ({ page }) => {
        await addTask(page, 'Concluir esta');

        await page.click('.tk-check');
        await expect(page.locator('.tk-card')).toHaveClass(/done/);

        await page.click('.tk-filter[data-filter="done"]');
        await expect(page.locator('.tk-card')).toHaveCount(1);

        await page.click('.tk-check');
        await expect(page.locator('.tk-empty')).toBeVisible();
    });

    test('deve excluir uma tarefa', async ({ page }) => {
        await addTask(page, 'Tarefa para Excluir');

        page.on('dialog', dialog => dialog.accept());
        await page.click('.tk-card-delete');

        await expect(page.locator('.tk-empty')).toBeVisible();
        await expect(page.locator('#tk-stats')).toHaveText('0 tarefas');
    });

    test('deve filtrar por urgência', async ({ page }) => {
        await page.click('.tk-urgency-btn[data-urgency="low"]');
        await addTask(page, 'Urgência Baixa');
        await page.click('.tk-urgency-btn[data-urgency="high"]');
        await addTask(page, 'Urgência Alta');
        await expect(page.locator('.tk-card')).toHaveCount(2);

        await page.locator('#tk-urgency-filter').selectOption('high');
        await expect(page.locator('.tk-card')).toHaveCount(1);
        await expect(page.locator('.tk-card-title')).toHaveText('Urgência Alta');
    });

    test('deve buscar tarefas por texto', async ({ page }) => {
        await addTask(page, 'Reunião com cliente');
        await addTask(page, 'Comprar café');

        await page.locator('#tk-search').fill('Reunião');
        await expect(page.locator('.tk-card')).toHaveCount(1);
        await expect(page.locator('.tk-card-title')).toHaveText('Reunião com cliente');

        await page.locator('#tk-search').fill('Inexistente');
        await expect(page.locator('.tk-empty')).toBeVisible();
    });

    test('deve salvar as tarefas no localStorage', async ({ page }) => {
        for (const title of ['Primeira', 'Segunda', 'Terceira']) {
            await addTask(page, title);
        }
        await expect(page.locator('.tk-card')).toHaveCount(3);

        const count = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks') || '[]').length);
        expect(count).toBe(3);
    });

    test('deve baixar as tarefas pendentes num arquivo de calendário', async ({ page }) => {
        await page.click('#tk-export-ics');
        await expect(page.locator('.toast')).toContainText('Nenhuma tarefa pendente com data');

        await addTask(page, 'Prova de física');
        const downloadPromise = page.waitForEvent('download');
        await page.click('#tk-export-ics');
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toBe('commentarium-tarefas.ics');
        const text = await (await download.createReadStream()).toArray().then(chunks => Buffer.concat(chunks).toString('utf-8'));
        expect(text).toContain('BEGIN:VCALENDAR');
        expect(text).toContain('SUMMARY:Prova de física');
        await expect(page.locator('.toast').last()).toContainText('1 tarefa no arquivo');
    });

    test('deve ter maxlength nos campos de texto', async ({ page }) => {
        await expect(page.locator('#tk-quick-input')).toHaveAttribute('maxlength', '200');
        await expect(page.locator('#tk-location')).toHaveAttribute('maxlength', '200');
        await expect(page.locator('#tk-desc')).toHaveAttribute('maxlength', '1000');
    });
});
