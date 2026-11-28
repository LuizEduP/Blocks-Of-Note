/* ============================================
   home.spec.js — E2E da página inicial (/)
   Uso: npx playwright test e2e/home.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Página inicial', () => {

    test('deve mostrar o nome e as duas ações do hero', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.hero-title')).toContainText('Commentariu');
        await expect(page.locator('.hero-actions a')).toHaveCount(2);
    });

    test('deve abrir o changelog pela barra lateral e fechar com Esc', async ({ page }) => {
        await page.goto('/');
        await page.click('#changelog-bar');
        await expect(page.locator('#changelog-modal')).toHaveClass(/open/);

        await page.keyboard.press('Escape');
        await expect(page.locator('#changelog-modal')).not.toHaveClass(/open/);
        await expect(page.locator('#changelog-bar')).toBeFocused();
    });

    test('o sumário deve levar às páginas', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.index-item')).toHaveCount(6);

        // Nome exato: "GitHub" também contém "Hub"
        await page.locator('.index-name', { hasText: /^Hub$/ }).click();
        await expect(page).toHaveURL(/\/hub\/$/);
    });
});
