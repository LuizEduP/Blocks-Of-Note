/* ============================================
   documents-workspace.spec.js — Bloco de workspace dentro dos Documentos
   API /api/rooms, "/" → Novo workspace e Trazer workspace, abrir e voltar
   O editor (TipTap) vem do CDN: estes testes precisam de internet
   Uso: npx playwright test e2e/documents-workspace.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const KEY = 'commentarium_documents';

async function openNewDoc(page) {
    await page.goto('/docs/');
    await page.evaluate((key) => { localStorage.clear(); localStorage.setItem(key, '[]'); }, KEY);
    await page.reload();
    await page.click('#docs-new');
    await page.keyboard.type('Plano de estudo');
    await page.keyboard.press('Enter');
    await expect(page.locator('.doc-prose')).toBeFocused();
}

function storedContent(page) {
    return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]')[0]?.content || '', KEY);
}

test.describe('API das salas', () => {
    test('cria sala, mostra a miniatura e recusa código inválido ou inexistente', async ({ request }) => {
        const created = await request.post('/api/rooms');
        expect(created.status()).toBe(201);
        const { code } = await created.json();
        expect(code).toMatch(/^[A-Z0-9]{6}$/);

        const room = await request.get(`/api/rooms/${code}`);
        expect(room.status()).toBe(200);
        expect(await room.json()).toMatchObject({ code, count: 0, preview: { title: 'Sem título', blocks: [], bounds: null } });

        expect((await request.get('/api/rooms/ZZZZZZZZZZ')).status()).toBe(404);
        expect((await request.get('/api/rooms/..%2Fx')).status()).toBe(400);
    });
});

test.describe('Bloco de workspace no documento', () => {
    test('"/" → Novo workspace põe o bloco; Abrir expande com o quadro; Voltar recolhe; fica salvo no Markdown', async ({ page }) => {
        await openNewDoc(page);
        await page.keyboard.type('/quadro');
        const slash = page.locator('#doc-slash');
        await expect(slash.locator('.doc-slash-group')).toHaveText(['Workspace']);
        await page.keyboard.press('Enter');

        const block = page.locator('.doc-prose .ws-block');
        await expect(block).toHaveCount(1);
        const code = await block.getAttribute('data-workspace');
        expect(code).toMatch(/^[A-Z0-9]{6}$/);
        await expect(block.locator('.ws-block-code')).toHaveText(`sala ${code}`);
        await expect(block.locator('.ws-block-empty')).toHaveText(/Quadro vazio/);
        await expect.poll(() => storedContent(page)).toContain(`![[workspace:${code}]]`);

        await block.locator('.ws-block-toggle').click();
        const card = block.locator('.ws-block-card');
        await expect(card).toHaveClass(/is-open/);
        await expect(card).toHaveCSS('position', 'fixed');
        const frame = block.locator('iframe.ws-block-frame');
        await expect(frame).toHaveAttribute('src', `/workspace/?sala=${code}&embed=1`);
        // O quadro dentro entra na sala certa e sem a navegação do site
        const inner = page.frameLocator('iframe.ws-block-frame');
        await expect(inner.locator('body')).toHaveClass(/is-embed/);
        await expect(inner.locator('#navbar')).toBeHidden();

        await page.keyboard.press('Escape');
        await expect(card).not.toHaveClass(/is-open/);
        await expect(frame).toHaveCount(0);
        await expect(block.locator('.ws-block-toggle')).toBeFocused();

        // Recarregar traz o bloco de volta do Markdown
        await page.reload();
        await expect(page.locator(`.doc-prose .ws-block[data-workspace="${code}"]`)).toBeVisible();
    });

    test('"/" → Trazer workspace: código colado entra; código que não existe avisa', async ({ page, request }) => {
        const { code } = await (await request.post('/api/rooms')).json();
        await openNewDoc(page);
        await page.keyboard.type('/trazer');
        await page.keyboard.press('Enter');

        const input = page.locator('.doc-bring-input');
        await expect(input).toBeFocused();
        await input.fill('NAOEXISTE9');
        await page.keyboard.press('Enter');
        await expect(page.locator('.toast').last()).toContainText('não encontrada');
        await expect(page.locator('.doc-prose .ws-block')).toHaveCount(0);

        await input.fill(code.toLowerCase());
        await page.keyboard.press('Enter');
        await expect(page.locator('#doc-slash')).toBeHidden();
        await expect(page.locator(`.doc-prose .ws-block[data-workspace="${code}"]`)).toBeVisible();
        await expect(page.locator('.doc-prose')).not.toContainText('/trazer');
    });

    test('Esc na lista de quadros volta para o menu "/"; tirar o bloco apaga só a linha', async ({ page, request }) => {
        const { code } = await (await request.post('/api/rooms')).json();
        await page.goto('/docs/');
        await page.evaluate(([key, c]) => {
            localStorage.clear();
            const now = new Date().toISOString();
            localStorage.setItem(key, JSON.stringify([{ id: 'd1', title: 'Com quadro', content: `Antes\n\n![[workspace:${c}]]\n\nDepois`, createdAt: now, updatedAt: now }]));
        }, [KEY, code]);
        await page.goto('/docs/?doc=d1');
        const block = page.locator('.doc-prose .ws-block');
        await expect(block).toBeVisible();

        await page.locator('.doc-prose p', { hasText: 'Depois' }).click();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await page.keyboard.type('/trazer');
        await page.keyboard.press('Enter');
        await expect(page.locator('.doc-bring-input')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.locator('#doc-slash .doc-slash-item')).toHaveCount(1);
        await page.keyboard.press('Escape');

        await block.locator('.ws-block-remove').click();
        await expect(block).toHaveCount(0);
        await expect.poll(() => storedContent(page)).not.toContain('workspace:');
        expect(await storedContent(page)).toContain('Depois');
    });
});
