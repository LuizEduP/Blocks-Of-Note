/* ============================================
   hub.spec.js — E2E do Hub (/hub/)
   Garante que o Hub lê as mesmas tarefas da página de Tarefas
   Uso: npx playwright test e2e/hub.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const HUB_URL = '/hub/';

// Grava tarefas no formato do TasksStorage (my_3d_tasks) com a data local de hoje
async function seedTasks(page, tasks) {
    await page.goto(HUB_URL);
    await page.evaluate((list) => {
        const today = Utils.toDateKey(new Date());
        const withDates = list.map((t, i) => ({
            id: `seed-${i}`, location: '', description: '', createdAt: new Date().toISOString(),
            date: today, ...t,
        }));
        localStorage.setItem('my_3d_tasks', JSON.stringify(withDates));
    }, tasks);
    await page.reload();
}

test.describe('Hub — dados das tarefas', () => {

    test('deve mostrar as tarefas criadas na página de Tarefas', async ({ page }) => {
        await page.goto('/tasks/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await page.locator('#tk-quick-input').fill('Estudar para a prova');
        await page.locator('#tk-quick-input').press('Enter');
        await expect(page.locator('.tk-card')).toHaveCount(1);

        await page.goto(HUB_URL);
        await expect(page.locator('#upcoming-list')).toContainText('Estudar para a prova');
        await expect(page.locator('#progress-total')).toHaveText('1');
        await expect(page.locator('#activity-list')).toContainText('Estudar para a prova');
    });

    test('deve colocar tarefas com horário na órbita e contar prioridades', async ({ page }) => {
        await seedTasks(page, [
            { title: 'Reunião de equipe', time: '23:59', urgency: 'high', done: false },
            { title: 'Revisar notas', time: '', urgency: 'low', done: false },
        ]);

        await expect(page.locator('.orbit-pill')).toHaveCount(1);
        await expect(page.locator('.orbit-pill')).toContainText('Reunião de equipe');
        await expect(page.locator('#val-prioridades')).toHaveText('1');
        await expect(page.locator('#progress-total')).toHaveText('2');
    });

    test('deve concluir tarefa pela lista e salvar no TasksStorage', async ({ page }) => {
        await seedTasks(page, [{ title: 'Ler capítulo 3', time: '', urgency: 'medium', done: false }]);

        await page.locator('.upcoming-item', { hasText: 'Ler capítulo 3' }).click();
        await expect(page.locator('#progress-done')).toHaveText('1');
        await expect(page.locator('#upcoming-empty')).toBeVisible();

        const done = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks'))[0].done);
        expect(done).toBe(true);
    });

    test('botão Workspaces deve abrir o Workspace colaborativo', async ({ page }) => {
        await page.goto(HUB_URL);
        await page.click('#btn-new-workspace');
        await expect(page).toHaveURL(/\/workspace\/$/);
    });
});

test.describe('Navegação', () => {
    for (const url of ['/', '/notes/', '/tasks/', '/workspace/', '/chat/']) {
        test(`${url} deve ter link para o Hub na navbar`, async ({ page }) => {
            await page.goto(url);
            const hubLink = page.locator('.navbar-links a', { hasText: 'Hub' });
            await hubLink.click();
            await expect(page).toHaveURL(/\/hub\/$/);
        });
    }
});
