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

    test('deve mostrar em Hoje as tarefas criadas na página de Tarefas', async ({ page }) => {
        await page.goto('/tasks/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await page.locator('#tk-quick-input').fill('Estudar para a prova');
        await page.locator('#tk-quick-input').press('Enter');
        await expect(page.locator('.tk-card')).toHaveCount(1);

        await page.goto(HUB_URL);
        await expect(page.locator('#today-list')).toContainText('Estudar para a prova');
        await expect(page.locator('#today-count')).toHaveText('0 de 1 feitas');
    });

    test('deve colocar tarefas com horário no mostrador e em Hoje pela hora', async ({ page }) => {
        await seedTasks(page, [
            { title: 'Revisar notas', time: '', urgency: 'low', done: false },
            { title: 'Reunião de equipe', time: '23:59', urgency: 'high', done: false },
        ]);

        const marker = page.locator('.dial-task');
        await expect(marker).toHaveCount(1);
        await expect(marker).toHaveAttribute('aria-label', /Reunião de equipe/);
        await expect(marker).toHaveClass(/is-next/);
        await expect(page.locator('#dial-next')).toContainText('Reunião de equipe');
        // Com hora primeiro; sem hora no fim
        await expect(page.locator('#today-list .today-name')).toHaveText(['Reunião de equipe', 'Revisar notas']);
        await expect(page.locator('#today-list .today-time').first()).toHaveText('23:59');
    });

    test('deve concluir tarefa em Hoje e salvar no TasksStorage', async ({ page }) => {
        await seedTasks(page, [{ title: 'Ler capítulo 3', time: '', urgency: 'medium', done: false }]);

        await page.locator('.today-item', { hasText: 'Ler capítulo 3' }).click();
        await expect(page.locator('#today-count')).toHaveText('1 de 1 feitas');
        await expect(page.locator('.today-item', { hasText: 'Ler capítulo 3' })).toHaveClass(/is-done/);

        const done = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks'))[0].done);
        expect(done).toBe(true);
    });

    test('"+ tarefa para hoje" cria a tarefa no dia; sem nada, o dia aparece livre', async ({ page }) => {
        await seedTasks(page, []);
        await page.evaluate(() => localStorage.removeItem('commentarium_timetable'));
        await page.reload();
        await expect(page.locator('#today-empty')).toBeVisible();

        await page.fill('#today-input', 'Revisar slides');
        await page.press('#today-input', 'Enter');
        await expect(page.locator('#today-list .today-item')).toContainText(['Revisar slides']);
        await expect(page.locator('#today-input')).toHaveValue('');
        await expect(page.locator('#today-empty')).toBeHidden();
        const created = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks'))[0]);
        expect(created.date).toBe(await page.evaluate(() => Utils.toDateKey(new Date())));
    });

    test('atrasadas viram um link para a Semana das Tarefas', async ({ page }) => {
        await seedTasks(page, [{ title: 'Relatório', time: '', urgency: 'medium', done: false, date: '2020-01-01' }]);
        const late = page.locator('#today-late');
        await expect(late).toHaveText('1 tarefa atrasada');
        await late.click();
        await expect(page).toHaveURL(/\/tasks\//);
    });
});

test.describe('Navegação', () => {
    for (const url of ['/', '/notes/', '/docs/', '/tasks/', '/workspace/', '/chat/']) {
        test(`${url} deve ter link para o Hub na navbar`, async ({ page }) => {
            await page.goto(url);
            const hubLink = page.locator('.navbar-links a', { hasText: 'Hub' });
            await hubLink.click();
            await expect(page).toHaveURL(/\/hub\/$/);
        });
    }
});

test.describe('Hub — semana', () => {

    test('mostra o foco por matéria, os cartões revisados e as atrasadas', async ({ page }) => {
        await page.goto(HUB_URL);
        await page.evaluate(() => {
            const now = new Date().toISOString();
            const key = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return Utils.toDateKey(d); };
            localStorage.clear();
            localStorage.setItem('my_3d_tasks', JSON.stringify([
                { id: 't1', title: 'Lista 4 #calculo', date: key(0), time: '', location: '', description: '', urgency: 'medium', done: false, createdAt: now, updatedAt: now },
                { id: 't2', title: 'Relatório de química', date: key(-2), time: '', location: '', description: '', urgency: 'medium', done: false, createdAt: now, updatedAt: now },
            ]));
            localStorage.setItem('commentarium_focus_sessions', JSON.stringify([
                { id: 's1', date: key(0), minutes: 50, taskId: 't1', taskTitle: 'Lista 4 #calculo', endedAt: Date.now(), updatedAt: now },
                { id: 's2', date: key(-1), minutes: 25, taskId: null, taskTitle: '', endedAt: Date.now(), updatedAt: now },
            ]));
            localStorage.setItem('commentarium_review_cards', JSON.stringify([
                { id: 'n1:a', interval: 1, ease: 2.5, reps: 1, due: key(1), updatedAt: now },
                { id: 'n1:b', interval: 3, ease: 2.5, reps: 2, due: key(3), updatedAt: now },
            ]));
        });
        await page.reload();

        await expect(page.locator('#week-focus')).toHaveText('1h 15m');
        await expect(page.locator('#week-cards')).toHaveText('2');
        await expect(page.locator('#week-overdue')).toHaveText('1');
        await expect(page.locator('#week-overdue-list')).toHaveText('Relatório de química');
        await expect(page.locator('#week-tags-box')).toBeVisible();
        await expect(page.locator('.week-tag-name')).toHaveText(['#calculo', 'Sem assunto']);
        await expect(page.locator('.week-tag-min')).toHaveText(['50m', '25m']);
    });
});

test.describe('Hub — dia do calendário', () => {

    test('clicar no dia mostra as tarefas e a prova, conclui e cria tarefa no dia', async ({ page }) => {
        await page.goto(HUB_URL);
        await page.evaluate(() => {
            const today = Utils.toDateKey(new Date());
            const now = new Date().toISOString();
            localStorage.clear();
            localStorage.setItem('my_3d_tasks', JSON.stringify([
                { id: 't1', title: 'Lista 4', date: today, time: '14:00', location: '', description: '', urgency: 'medium', done: false, createdAt: now, updatedAt: now },
            ]));
            localStorage.setItem('commentarium_exams', JSON.stringify([
                { id: 'p1', title: 'P2 de Física', date: today, tag: 'fisica', createdAt: now, updatedAt: now },
            ]));
        });
        await page.reload();

        const today = await page.evaluate(() => Utils.toDateKey(new Date()));
        const day = page.locator(`.cal-day[data-date="${today}"]`);
        await expect(day).toHaveClass(/has-exam/);
        await expect(page.locator('#cal-panel')).toBeHidden();

        await day.click();
        const panel = page.locator('#cal-panel');
        await expect(panel).toBeVisible();
        await expect(panel.locator('.cal-panel-exam')).toContainText('P2 de Física');
        await expect(panel.locator('.upcoming-item')).toContainText('Lista 4');

        await panel.locator('.upcoming-item').click();
        await expect(panel.locator('.upcoming-item')).toHaveClass(/is-done/);
        await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks'))[0].done)).toBe(true);

        await panel.locator('.cal-panel-input').fill('Revisar slides');
        await panel.locator('.cal-panel-input').press('Enter');
        await expect(panel.locator('.upcoming-item')).toHaveCount(2);
        await expect(panel.locator('.cal-panel-input')).toBeFocused();
        const created = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks')).find(t => t.title === 'Revisar slides'));
        expect(created.date).toBe(today);

        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden();
        await expect(day).toBeFocused();
    });
});
