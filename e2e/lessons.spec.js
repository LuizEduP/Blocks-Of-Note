/* ============================================
   lessons.spec.js — Rotina da semana (Hub, anel do relógio e Semana das Tarefas)
   O relógio é fixado numa segunda-feira às 10:30 para "agora" e "próxima"
   Uso: npx playwright test e2e/lessons.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const KEY = 'commentarium_timetable';
// Segunda-feira, 7/12/2026, 10:30 no horário local
const MONDAY_1030 = new Date(2026, 11, 7, 10, 30);

function lesson(id, subject, weekday, start, end, place = '', tag = '') {
    const now = new Date().toISOString();
    return { id, subject, tag, weekday, start, end, place, createdAt: now, updatedAt: now };
}

async function seed(page, url, lessons) {
    await page.clock.setFixedTime(MONDAY_1030);
    await page.goto(url);
    await page.evaluate(([key, list]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(list));
    }, [KEY, lessons]);
    // De novo pelo endereço: as Tarefas limpam o ?semana=1 depois de abrir
    await page.goto(url);
}

test.describe('Rotina da semana', () => {
    test('Hub: as aulas entram em Hoje com as tarefas, a de agora em destaque, e a faixa no relógio', async ({ page }) => {
        await seed(page, '/hub/', [
            lesson('a', 'Física', 1, '10:00', '11:40', 'Sala 3', 'física'),
            lesson('b', 'Química', 1, '13:30', '15:10'),
            lesson('c', 'Cálculo', 3, '08:00', '09:40'),
        ]);
        await page.evaluate(() => localStorage.setItem('my_3d_tasks', JSON.stringify([
            { id: 't1', title: 'Lista 4', date: '2026-12-07', time: '11:00', location: '', description: '', urgency: 'medium', done: false, createdAt: '', updatedAt: '' },
        ])));
        await page.reload();

        const items = page.locator('#today-list .today-item');
        await expect(items.locator('.today-name')).toHaveText(['Física', 'Lista 4', 'Química']);
        await expect(items.first()).toHaveClass(/is-now/);
        await expect(items.first()).toContainText('agora');
        await expect(items.first().locator('.today-meta')).toHaveText('até 11:40 · Sala 3');

        // A faixa da aula no anel do relógio, a de agora em âmbar
        await expect(page.locator('#dial-svg .dial-lesson')).toHaveCount(2);
        await expect(page.locator('#dial-svg .dial-lesson.is-now')).toHaveCount(1);

        // A grade fica fechada; abre no próprio cartão com o dia de hoje
        await expect(page.locator('#lessons-body')).toBeHidden();
        await page.click('#lessons-toggle');
        await expect(page.locator('#lessons-body')).toBeVisible();
        await expect(page.locator('#lessons-days [data-day="1"]')).toHaveAttribute('aria-pressed', 'true');
        const grade = page.locator('#lessons-list .exam-item');
        await expect(grade).toHaveCount(2);
        await page.locator('#lessons-days [data-day="3"]').click();
        await expect(grade).toHaveCount(1);
        await expect(grade.first()).toContainText('Cálculo');
        await page.locator('#lessons-days [data-day="5"]').click();
        await expect(page.locator('#lessons-empty')).toHaveText('Nada na sexta');
    });

    test('Hub: pôr a mesma aula em dois dias, com erro antes; tirar de um dia', async ({ page }) => {
        await seed(page, '/hub/#rotina', []);
        // Chegar com #rotina (Ctrl+K "Rotina da semana") já abre a rotina
        await expect(page.locator('#lessons-body')).toBeVisible();
        await expect(page.locator('#lessons-empty')).toContainText('Ponha o que se repete');

        await page.click('#lesson-add-btn');
        await expect(page.locator('#lesson-subject')).toBeFocused();
        // O dia que está na tela (segunda) já vem marcado
        await expect(page.locator('#lesson-form-days [data-day="1"]')).toHaveAttribute('aria-pressed', 'true');
        await page.fill('#lesson-subject', 'História');
        await page.fill('#lesson-tag', '#historia');
        await page.locator('#lesson-form-days [data-day="4"]').click();
        await page.fill('#lesson-start', '11:00');
        await page.fill('#lesson-end', '10:00');
        await page.locator('#lesson-form button[type="submit"]').click();
        await expect(page.locator('.toast').last()).toContainText('terminar depois de começar');

        await page.fill('#lesson-end', '12:00');
        await page.locator('#lesson-form button[type="submit"]').click();
        await expect(page.locator('#lesson-form')).toBeHidden();
        await expect(page.locator('#lessons-list .exam-item')).toContainText(['História']);
        // E aparece em Hoje
        await expect(page.locator('#today-list .today-item.is-lesson')).toContainText('História');

        const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
        expect(stored.map(l => l.weekday)).toEqual([1, 4]);
        expect(stored[0].tag).toBe('historia');

        page.once('dialog', dialog => dialog.accept());
        await page.locator('#lessons-list .exam-delete').first().click({ force: true });
        await expect(page.locator('#lessons-list .exam-item')).toHaveCount(0);
        await expect(page.locator('#today-list .today-item.is-lesson')).toHaveCount(0);
        await page.locator('#lessons-days [data-day="4"]').click();
        await expect(page.locator('#lessons-list .exam-item')).toHaveCount(1);
    });

    test('Tarefas: a Semana mostra as aulas de cada dia', async ({ page }) => {
        await seed(page, '/tasks/?semana=1', [
            lesson('a', 'Física', 1, '10:00', '11:40'),
            lesson('b', 'Química', 1, '13:30', '15:10'),
        ]);
        const monday = page.locator('.wk-day[data-date="2026-12-07"]');
        await expect(monday.locator('.wk-lesson')).toHaveText(['10:00 Física', '13:30 Química']);
        await expect(page.locator('.wk-day[data-date="2026-12-08"] .wk-lessons')).toHaveCount(0);
        // Dia só com aula não é "Livre"
        await expect(monday.locator('.wk-free')).toHaveCount(0);
        await expect(page.locator('.wk-day[data-date="2026-12-08"] .wk-free')).toHaveText('Livre');
    });
});
