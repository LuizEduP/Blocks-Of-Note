/* ============================================
   templates.spec.js — E2E dos modelos (Notas e Documentos)
   Uso: npx playwright test e2e/templates.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Modelos', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/notes/');
        await page.evaluate(() => localStorage.clear());
        await page.reload();
    });

    test('a setinha de Nova nota abre os modelos e cria a nota já preenchida', async ({ page }) => {
        await page.click('#btn-templates');
        const menu = page.locator('.tpl-templates');
        await expect(menu).toBeVisible();
        await expect(menu.locator('.tpl-item').first()).toBeFocused();
        await menu.locator('.tpl-item', { hasText: 'Viagem' }).click();
        await expect(menu).toBeHidden();
        await expect(page.locator('#note-title-input')).toHaveValue('Viagem');
        await expect(page.locator('#note-text')).toHaveValue(/## Roteiro/);
    });

    test('Salvar como modelo guarda a nota e ela aparece em "Seus modelos"', async ({ page }) => {
        await page.click('#btn-create');
        await page.fill('#note-title-input', 'Ata do condomínio');
        await page.fill('#note-text', '## Presentes\n- \n## Assuntos\n- ');
        await page.click('#btn-save-template');
        await expect(page.locator('#save-template-name')).toBeFocused();
        await expect(page.locator('#save-template-name')).toHaveValue('Ata do condomínio');
        await page.keyboard.press('Enter');
        await expect(page.locator('.toast').last()).toContainText('Modelo "Ata do condomínio" salvo');
        await page.keyboard.press('Escape');

        await page.click('#btn-templates');
        await page.locator('.tpl-item', { hasText: 'Ata do condomínio' }).click();
        await expect(page.locator('#note-text')).toHaveValue('## Presentes\n- \n## Assuntos\n- ');
        await page.keyboard.press('Escape');

        // Apagar o modelo pelo ×
        await page.click('#btn-templates');
        await page.locator('.tpl-delete').click();
        await expect(page.locator('.tpl-item', { hasText: 'Ata do condomínio' })).toHaveCount(0);
    });

    test('nos Documentos, o modelo vira um documento formatado', async ({ page }) => {
        await page.goto('/docs/');
        await page.click('#docs-templates');
        await page.locator('.tpl-item', { hasText: 'Reunião' }).click();
        await expect(page.locator('#doc-title')).toHaveValue(/^Reunião \d{2}\/\d{2}\/\d{4}$/);
        await expect(page.locator('.doc-prose h2', { hasText: 'Pauta' })).toBeVisible();
        await expect(page.locator('.doc-prose ul[data-type="taskList"]')).toHaveCount(1);
    });
});
