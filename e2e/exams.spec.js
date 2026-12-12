/* ============================================
   exams.spec.js — E2E do modo prova (Hub, revisão e Tarefas)
   Uso: npx playwright test e2e/exams.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** Data local daqui a `days` dias, em YYYY-MM-DD */
const inDays = (page, days) => page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return Utils.toDateKey(d);
}, days);

/** Grava uma prova de cálculo daqui a 3 dias e o que mais vier em `extra` */
async function seed(page, extra = {}) {
    await page.goto('/');
    const date = await inDays(page, 3);
    await page.evaluate(({ date, extra }) => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('commentarium_exams', JSON.stringify([
            { id: 'p1', title: 'Prova 2 de Cálculo', date, tag: 'calculo', createdAt: now, updatedAt: now },
        ]));
        for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, JSON.stringify(value));
    }, { date, extra });
}

test.describe('Modo prova', () => {

    test('no Hub, o botão vira o formulário e a prova aparece com a contagem', async ({ page }) => {
        await page.goto('/hub/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();

        await page.click('#exam-add-btn');
        await expect(page.locator('#exam-form')).toBeVisible();
        await expect(page.locator('#exam-title')).toBeFocused();

        // Sem data: avisa e não grava
        await page.fill('#exam-title', 'Prova 2 de Cálculo');
        await page.keyboard.press('Enter');
        await expect(page.locator('.toast')).toContainText('Escolha a data do prazo');

        await page.fill('#exam-date', await inDays(page, 3));
        await page.fill('#exam-tag', '#Calculo');
        await page.keyboard.press('Enter');

        const item = page.locator('.exam-item');
        await expect(item).toHaveCount(1);
        await expect(item).toHaveClass(/is-soon/);
        await expect(item.locator('.exam-days')).toHaveText('em 3 dias');
        await expect(item.locator('.exam-meta')).toContainText('#calculo');
        await expect(page.locator('#exam-form')).toBeHidden();

        page.once('dialog', dialog => dialog.accept());
        await item.hover();
        await item.locator('.exam-delete').click();
        await expect(page.locator('.exam-item')).toHaveCount(0);
    });

    test('na semana da prova, a revisão traz os cartões da matéria antes da data', async ({ page }) => {
        const yesterday = new Date(Date.now() - 86400000).toISOString();
        await seed(page, {
            my_3d_notes: [
                { id: 'calc', title: 'Derivadas', content: '#calculo\nDerivada de sen x :: cos x', createdAt: yesterday, updatedAt: yesterday },
                { id: 'hist', title: 'História', content: 'Revolução francesa :: 1789', createdAt: yesterday, updatedAt: yesterday },
            ],
        });
        // O cartão de cálculo foi respondido ontem e só voltaria daqui a 10 dias
        await page.goto('/notes/');
        await page.evaluate((answeredAt) => {
            const due = new Date();
            due.setDate(due.getDate() + 10);
            const [card] = Review.parseCards(NotesStorage.getNoteById('calc'));
            localStorage.setItem('commentarium_review_cards', JSON.stringify([
                { id: card.id, interval: 10, ease: 2.5, reps: 3, due: Utils.toDateKey(due), updatedAt: answeredAt },
            ]));
        }, yesterday);
        await page.reload();

        await expect(page.locator('#review-count')).toHaveText('2');
        await page.click('#btn-review');
        await expect(page.locator('#review-question')).toHaveText('Derivada de sen x');
        await expect(page.locator('#review-source')).toHaveText('Derivadas · Prova 2 de Cálculo em 3 dias');
    });

    test('em Tarefas, as da matéria sobem e mostram a contagem', async ({ page }) => {
        const now = new Date().toISOString();
        await seed(page, {
            my_3d_tasks: [
                { id: 't1', title: 'Reunião do grupo', date: '', time: '', location: '', description: '', urgency: 'extra', done: false, createdAt: now, updatedAt: now },
                { id: 't2', title: 'Lista 4 #calculo', date: '', time: '', location: '', description: '', urgency: 'low', done: false, createdAt: now, updatedAt: now },
            ],
        });
        await page.goto('/tasks/');

        const first = page.locator('.tk-card').first();
        await expect(first).toContainText('Lista 4 #calculo');
        await expect(first.locator('.is-exam')).toHaveText('prazo em 3 dias');
        await expect(page.locator('.tk-card').nth(1).locator('.is-exam')).toHaveCount(0);
    });
});
