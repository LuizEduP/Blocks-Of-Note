/* ============================================
   notes.spec.js — E2E da página de Notas (/notes/)
   Uso: npx playwright test e2e/notes.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const NOTES_URL = '/notes/';

test.describe('Notas — CRUD E2E', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto(NOTES_URL);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
    });

    test('deve carregar a página de notas', async ({ page }) => {
        await expect(page).toHaveTitle(/Notas/);
        await expect(page.locator('#notes-grid')).toBeVisible();
        await expect(page.locator('#btn-create')).toBeVisible();
        await expect(page.locator('.empty-notes')).toBeVisible();
    });

    test('deve criar uma nova nota e abrir o editor', async ({ page }) => {
        await page.click('#btn-create');

        await expect(page.locator('#note-modal')).toBeVisible();
        await expect(page.locator('#note-title-input')).toBeVisible();
        await expect(page.locator('#note-text')).toBeVisible();
        await expect(page.locator('.toast-success', { hasText: 'Nova nota criada' })).toBeVisible();
    });

    test('deve editar título e conteúdo de uma nota', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Minha Nota E2E');
        await page.locator('#note-text').fill('Conteúdo criado via Playwright.');
        await page.click('#btn-save');

        await expect(page.locator('#note-modal')).toBeHidden();
        await expect(page.locator('.toast-success', { hasText: 'Nota salva' })).toBeVisible();
        const cards = page.locator('.note-card');
        await expect(cards).toHaveCount(1);
        await expect(cards.first()).toContainText('Minha Nota E2E');
    });

    test('deve excluir uma nota', async ({ page }) => {
        await page.click('#btn-create');
        await page.click('#btn-cancel');

        await page.click('#btn-remove');
        await expect(page.locator('#btn-remove')).toHaveText('Cancelar');
        await expect(page.locator('#btn-remove')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#remove-hint')).toBeVisible();

        await page.click('.note-card');
        await expect(page.locator('.note-card')).toHaveCount(0);
        await expect(page.locator('.empty-notes')).toBeVisible();
    });

    test('deve buscar notas pelo título', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Nota Buscável');
        await page.click('#btn-save');
        await expect(page.locator('.note-card')).toHaveCount(1);

        const searchInput = page.locator('#notes-search-input');
        await searchInput.fill('Buscável');
        await expect(page.locator('.note-card')).toHaveCount(1);

        await searchInput.fill('Inexistente');
        await expect(page.locator('.empty-notes')).toBeVisible();
    });

    test('deve buscar notas pelo conteúdo', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Título Qualquer');
        await page.locator('#note-text').fill('Conteúdo específico para busca');
        await page.click('#btn-save');
        await expect(page.locator('.note-card')).toHaveCount(1);

        await page.locator('#notes-search-input').fill('específico');
        await expect(page.locator('.note-card')).toHaveCount(1);
    });

    test('deve exportar notas como JSON', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Nota para Exportar');
        await page.click('#btn-save');
        await expect(page.locator('.note-card')).toHaveCount(1);

        const download = page.waitForEvent('download');
        await page.click('#btn-export');
        expect((await download).suggestedFilename()).toMatch(/^commentarium-export-\d+\.json$/);
        await expect(page.locator('.toast-success', { hasText: 'exportada' })).toBeVisible();
    });

    test('deve mostrar toast de info ao exportar sem notas', async ({ page }) => {
        await page.click('#btn-export');
        await expect(page.locator('.toast-info')).toBeVisible();
    });

    test('deve respeitar maxlength do título', async ({ page }) => {
        await page.click('#btn-create');
        await expect(page.locator('#note-title-input')).toHaveAttribute('maxlength', '200');
    });

    test('deve fechar modal com tecla Escape', async ({ page }) => {
        await page.click('#btn-create');
        await expect(page.locator('#note-modal')).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(page.locator('#note-modal')).toBeHidden();
    });
});
