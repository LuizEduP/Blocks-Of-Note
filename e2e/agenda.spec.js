/* ============================================
   agenda.spec.js — Editar no cartão e a Semana (/tasks/)
   Uso: npx playwright test e2e/agenda.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

function key(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function daysFromToday(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return key(d);
}

function task(id, title, date, extra = {}) {
    const now = new Date().toISOString();
    return { id, title, date, time: '', location: '', description: '', urgency: 'medium', done: false, createdAt: now, updatedAt: now, ...extra };
}

async function seed(page, tasks, exams = []) {
    await page.goto('/tasks/');
    await page.evaluate(([t, e]) => {
        localStorage.clear();
        localStorage.setItem('my_3d_tasks', JSON.stringify(t));
        localStorage.setItem('commentarium_exams', JSON.stringify(e));
    }, [tasks, exams]);
}

function stored(page) {
    return page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_tasks')));
}

test.describe('Tarefas — editar no cartão', () => {
    test('clicar no cartão abre a edição nele e salva o que mudou', async ({ page }) => {
        await seed(page, [task('t1', 'Lista 4', daysFromToday(0))]);
        await page.goto('/tasks/');

        await page.locator('.tk-card-title').click();
        const form = page.locator('form.tk-card.is-editing');
        await expect(form).toBeVisible();
        await expect(page.locator('.tk-edit-title')).toBeFocused();

        await page.locator('.tk-edit-title').fill('Lista 5 de cálculo');
        await form.locator('[name="time"]').fill('14:30');
        await form.locator('[name="location"]').fill('Sala 204');
        await form.locator('[name="urgency"]').selectOption('high');
        await form.getByRole('button', { name: 'Amanhã' }).click();
        await form.getByRole('button', { name: 'Salvar' }).click();

        await expect(form).toHaveCount(0);
        const card = page.locator('.tk-card');
        await expect(card.locator('.tk-card-title')).toHaveText('Lista 5 de cálculo');
        await expect(card).toContainText('14:30');
        await expect(card).toContainText('Sala 204');
        await expect(page.locator('.toast-success')).toContainText('Remarcada para');
        expect((await stored(page))[0]).toMatchObject({ title: 'Lista 5 de cálculo', date: daysFromToday(1), time: '14:30', urgency: 'high', done: false });
    });

    test('Esc cancela sem mudar; título vazio não salva', async ({ page }) => {
        await seed(page, [task('t1', 'Lista 4', '')]);
        await page.goto('/tasks/');

        await page.locator('.tk-card-edit').click();
        await page.locator('.tk-edit-title').fill('Outra coisa');
        await page.keyboard.press('Escape');
        await expect(page.locator('.tk-card-title')).toHaveText('Lista 4');

        await page.locator('.tk-card-edit').click();
        await page.locator('.tk-edit-title').fill('   ');
        await page.locator('.tk-edit-title').press('Enter');
        await expect(page.locator('.toast-error')).toContainText('título');
        await expect(page.locator('form.tk-card.is-editing')).toBeVisible();
        expect((await stored(page))[0].title).toBe('Lista 4');
    });

    test('o círculo continua concluindo, sem abrir a edição', async ({ page }) => {
        await seed(page, [task('t1', 'Lista 4', '')]);
        await page.goto('/tasks/');
        await page.locator('.tk-check').click();
        await expect(page.locator('form.tk-card.is-editing')).toHaveCount(0);
        expect((await stored(page))[0].done).toBe(true);
    });
});

test.describe('Tarefas — semana', () => {
    test('mostra atrasadas, tarefas e provas de cada dia, e cria tarefa num dia', async ({ page }) => {
        const today = daysFromToday(0);
        await seed(page,
            [task('late', 'Resumo atrasado', daysFromToday(-9)), task('t1', 'Lista hoje', today, { time: '09:00' })],
            [{ id: 'p1', title: 'P2 de Física', date: today, tag: 'fisica', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]);
        await page.goto('/tasks/?semana=1');

        await expect(page.locator('.tk-filter[data-filter="week"]')).toHaveClass(/active/);
        await expect(page.locator('.wk-title')).toHaveText('Esta semana');
        await expect(page.locator('.wk-day')).toHaveCount(8); // atrasadas + 7 dias
        await expect(page.locator('.wk-day.is-late')).toContainText('Resumo atrasado');
        const todaySection = page.locator(`.wk-day[data-date="${today}"]`);
        await expect(todaySection).toHaveClass(/is-today/);
        await expect(todaySection.locator('.wk-exam')).toContainText('P2 de Física');
        await expect(todaySection.locator('.tk-card')).toContainText('Lista hoje');

        await todaySection.locator('.wk-day-add').click();
        await page.locator('.wk-add-input').fill('Revisar slides');
        await page.locator('.wk-add-input').press('Enter');
        await expect(todaySection.locator('.tk-card')).toHaveCount(2);
        await expect(page.locator('.wk-add-input')).toBeFocused();
        expect((await stored(page)).find(t => t.title === 'Revisar slides').date).toBe(today);
    });

    test('arrastar a tarefa atrasada para um dia remarca', async ({ page }) => {
        // A semana toda na tela: no sábado o dia de hoje é o último, e rolar até ele tiraria a atrasada de vista
        await page.setViewportSize({ width: 1280, height: 1600 });
        await seed(page, [task('late', 'Resumo atrasado', daysFromToday(-9))]);
        await page.goto('/tasks/?semana=1');

        const target = daysFromToday(0);
        await page.locator('.wk-day.is-late .tk-card').dragTo(page.locator(`.wk-day[data-date="${target}"]`));

        await expect(page.locator('.wk-day.is-late')).toHaveCount(0);
        await expect(page.locator(`.wk-day[data-date="${target}"] .tk-card`)).toContainText('Resumo atrasado');
        expect((await stored(page))[0].date).toBe(target);
    });

    test('anda entre semanas e volta para esta', async ({ page }) => {
        await seed(page, [task('next', 'Seminário', daysFromToday(7))]);
        await page.goto('/tasks/?semana=1');

        await page.getByRole('button', { name: 'Próxima semana' }).click();
        await expect(page.locator(`.wk-day[data-date="${daysFromToday(7)}"]`)).toContainText('Seminário');
        await page.locator('.wk-today').click();
        await expect(page.locator('.wk-title')).toHaveText('Esta semana');
    });
});
