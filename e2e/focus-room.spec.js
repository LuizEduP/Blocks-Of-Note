/* ============================================
   focus-room.spec.js — E2E do Focar junto (Hub + WebSocket do server.js)
   Duas pessoas em navegadores separados, cada uma com o seu foco
   Uso: npx playwright test e2e/focus-room.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** Uma pessoa nova no Hub, com uma tarefa de hoje e o nome já usado antes */
async function person(browser, name, task) {
    const context = await browser.newContext();
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:3000' });
    const page = await context.newPage();
    await page.goto('/hub/');
    await page.evaluate(({ name, task }) => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('blocks-chat-username', name);
        localStorage.setItem('my_3d_tasks', JSON.stringify([
            { id: 't1', title: task, date: Utils.toDateKey(new Date()), time: '', location: '', description: '', urgency: 'medium', done: false, createdAt: now, updatedAt: now },
        ]));
    }, { name, task });
    await page.reload();
    return { context, page };
}

test.describe('Focar junto', () => {

    test('Ana cria a sala, Bia entra pelo convite e cada uma vê o foco da outra', async ({ browser }) => {
        const ana = await person(browser, 'Ana', 'Lista 4 #calculo');
        const bia = await person(browser, 'Bia', 'Resumo de história');

        // Ana abre a sala pelo botão ao lado de Focar
        await ana.page.click('#room-open');
        await expect(ana.page.locator('#room-lobby')).toBeVisible();
        await expect(ana.page.locator('#room-name')).toHaveValue('Ana');
        await ana.page.click('#room-create');

        const code = ana.page.locator('#room-code');
        await expect(code).toHaveText(/^[A-Z2-9]{6}$/);
        await expect(ana.page).toHaveURL(/\?sala=[A-Z2-9]{6}$/);
        await expect(ana.page.locator('.room-member')).toHaveCount(1);
        await expect(ana.page.locator('.room-member.is-you .room-member-name')).toHaveText('Ana (você)');

        // O convite copiado é o endereço da sala
        await ana.page.click('#room-copy');
        const invite = await ana.page.evaluate(() => navigator.clipboard.readText());
        expect(invite).toBe(`http://localhost:3000/hub/?sala=${await code.textContent()}`);

        // Bia abre o convite: o nome já existe, então entra direto
        await bia.page.goto(invite);
        await expect(bia.page.locator('.room-member')).toHaveCount(2);
        await expect(ana.page.locator('.room-member')).toHaveCount(2);
        await expect(ana.page.locator('.room-member').nth(1)).toContainText('Bia');
        await expect(ana.page.locator('.room-member').nth(1)).toContainText('Esperando para focar');

        // Bia começa a focar; Ana vê a tarefa e o relógio dela
        await bia.page.click('#focus-open');
        await bia.page.click('#focus-start');
        const biaOnAna = ana.page.locator('.room-member').nth(1);
        await expect(biaOnAna).toHaveClass(/is-running/);
        await expect(biaOnAna.locator('.room-member-task')).toHaveText('Resumo de história');
        await expect(biaOnAna.locator('.room-member-time')).toHaveText(/^2[45]:\d\d$/);

        await bia.page.click('#focus-toggle');
        await expect(biaOnAna).toHaveClass(/is-paused/);
        await expect(biaOnAna.locator('.room-member-time')).toHaveText(/^pausado · 2[45]:\d\d$/);

        // Bia sai; a sala da Ana fica só com ela e o endereço da Bia perde o convite
        await bia.page.click('#room-leave');
        await expect(ana.page.locator('.room-member')).toHaveCount(1);
        await expect(bia.page.locator('#room')).toBeHidden();
        await expect(bia.page).toHaveURL(/\/hub\/$/);

        await ana.context.close();
        await bia.context.close();
    });

    test('código que não existe avisa e continua no formulário', async ({ browser }) => {
        const { context, page } = await person(browser, 'Caio', 'Física');
        await page.click('#room-open');
        await page.fill('#room-code-input', 'zzz999');
        await expect(page.locator('#room-code-input')).toHaveValue('ZZZ999');
        await page.keyboard.press('Enter');
        await expect(page.locator('.toast')).toContainText('Sala não encontrada');
        await expect(page.locator('#room-lobby')).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(page.locator('#room')).toBeHidden();
        await expect(page.locator('#room-open')).toBeFocused();
        await context.close();
    });
});
