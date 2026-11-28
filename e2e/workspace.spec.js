/* ============================================
   workspace.spec.js — E2E do Workspace colaborativo (/workspace/)
   Duas páginas na mesma sala para testar presença e chat
   Uso: npx playwright test e2e/workspace.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const WS_URL = '/workspace/';

async function createRoom(page) {
    await page.goto(WS_URL);
    await page.click('#btn-create-room');
    await expect(page.locator('#room-screen')).toBeVisible();
    return (await page.locator('#room-code-display').textContent()).trim();
}

test.describe('Workspace — sala', () => {

    test('deve criar uma sala com código de 6 caracteres e 1 pessoa online', async ({ page }) => {
        const code = await createRoom(page);
        expect(code).toMatch(/^[A-Z0-9]{6}$/);
        await expect(page.locator('#room-users-count')).toHaveText('1 online');
        await expect(page.locator('#board-hint')).toBeVisible();
    });

    test('deve criar o bloco de texto onde a pessoa clicou', async ({ page }) => {
        await createRoom(page);
        await page.click('#tool-text');

        const board = await page.locator('#board-canvas').boundingBox();
        const click = { x: board.x + 300, y: board.y + 200 };
        await page.mouse.click(click.x, click.y);

        const block = await page.locator('.ws-block').boundingBox();
        // O bloco encaixa na grade de 20px, então fica a menos de 20px do clique
        expect(Math.abs(block.x - click.x)).toBeLessThan(20);
        expect(Math.abs(block.y - click.y)).toBeLessThan(20);
        await expect(page.locator('#board-hint')).toBeHidden();
    });

    test('deve trocar a cor do giz', async ({ page }) => {
        await createRoom(page);
        const coral = page.locator('.chalk[data-chalk="--color-success"]');
        await coral.click();
        await expect(coral).toHaveClass(/is-active/);
        await expect(coral).toHaveAttribute('aria-checked', 'true');
    });

    test('deve abrir e fechar o chat ao lado do quadro', async ({ page }) => {
        await createRoom(page);
        const toggle = page.locator('#btn-toggle-chat');

        await toggle.click();
        await expect(page.locator('#panel-chat')).toBeVisible();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#chat-input')).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(page.locator('#panel-chat')).toBeHidden();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    test('deve mostrar presença e mensagens entre duas pessoas', async ({ browser }) => {
        const ana = await browser.newPage();
        const bruno = await browser.newPage();
        const code = await createRoom(ana);

        await bruno.goto(WS_URL);
        await bruno.fill('#room-code-input', code);
        await bruno.click('#btn-join-room');

        await expect(ana.locator('#room-users-count')).toHaveText('2 online');
        await expect(bruno.locator('#room-users-count')).toHaveText('2 online');

        // Mensagem do Bruno chega para a Ana como não lida
        await bruno.click('#btn-toggle-chat');
        await bruno.fill('#chat-input', 'Oi, Ana');
        await bruno.press('#chat-input', 'Enter');
        await expect(bruno.locator('.ws-chat-msg.own')).toContainText('Oi, Ana');
        await expect(ana.locator('#chat-unread')).toHaveText('1');

        await ana.click('#btn-toggle-chat');
        await expect(ana.locator('.ws-chat-msg.other')).toContainText('Oi, Ana');
        await expect(ana.locator('#chat-unread')).toBeHidden();

        // Quando o Bruno sai, a Ana volta a ver 1 online
        await bruno.close();
        await expect(ana.locator('#room-users-count')).toHaveText('1 online');
        await ana.close();
    });
});
