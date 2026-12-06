/* ============================================
   review.spec.js — E2E da revisão espaçada (cartões "pergunta :: resposta")
   Uso: npx playwright test e2e/review.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** Uma nota com dois cartões, gravada direto no formato do NotesStorage */
async function seedCards(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.setItem('my_3d_notes', JSON.stringify([
            { id: 'nota-calc', title: 'Cálculo', content: '# Derivadas\nDerivada de sen x :: cos x\n- Derivada de e^x :: **e^x**', createdAt: now, updatedAt: now },
        ]));
    });
}

test.describe('Revisão espaçada', () => {

    test('sem cartões, a revisão explica como criar um', async ({ page }) => {
        await page.goto('/notes/');
        await expect(page.locator('#review-count')).toBeHidden();
        await page.click('#btn-review');

        const message = page.locator('#review-message');
        await expect(message).toContainText('Nenhum cartão ainda');
        await expect(message).toContainText('Derivada de sen x :: cos x');
        await message.getByRole('button', { name: 'Entendi' }).click();
        await expect(page.locator('#review-modal')).toBeHidden();
    });

    test('revisa pelo teclado: Espaço mostra, 1 repete o cartão, 3 e 4 agendam', async ({ page }) => {
        await seedCards(page);
        await page.goto('/notes/');
        await expect(page.locator('#review-count')).toHaveText('2');

        await page.click('#btn-review');
        await expect(page.locator('#review-question')).toHaveText('Derivada de sen x');
        await expect(page.locator('#review-progress')).toHaveText('2 restantes');
        await expect(page.locator('#review-answer')).toBeHidden();

        await page.keyboard.press('Space');
        await expect(page.locator('#review-answer')).toHaveText('cos x');
        await expect(page.locator('.review-grade-when')).toHaveText(['agora', '1 dia', '1 dia', '4 dias']);
        await expect(page.locator('.review-grade[data-grade="good"]')).toBeFocused();

        // Errei: o cartão volta para o fim da fila
        await page.keyboard.press('1');
        await expect(page.locator('#review-question')).toHaveText('Derivada de e^x');
        await expect(page.locator('#review-progress')).toHaveText('2 restantes');

        await page.keyboard.press('Space');
        await expect(page.locator('#review-answer strong')).toHaveText('e^x');
        await page.keyboard.press('4');

        await expect(page.locator('#review-question')).toHaveText('Derivada de sen x');
        await page.keyboard.press('Space');
        await page.keyboard.press('Enter');

        await expect(page.locator('#review-message')).toContainText('Revisão concluída');
        await expect(page.locator('#review-message')).toContainText('2 cartões revisados');
        await expect(page.locator('#review-message')).toContainText('A próxima revisão é amanhã, com 1 cartão');

        await page.keyboard.press('Escape');
        await expect(page.locator('#review-modal')).toBeHidden();
        await expect(page.locator('#review-count')).toBeHidden();

        const states = await page.evaluate(() => JSON.parse(localStorage.getItem('commentarium_review_cards') || '[]'));
        expect(states.map(s => s.interval).sort()).toEqual([1, 4]);
    });

    test('com tudo em dia, diz quando é a próxima revisão', async ({ page }) => {
        await seedCards(page);
        // Agenda os dois cartões para amanhã pela própria revisão
        await page.goto('/notes/');
        await page.click('#btn-review');
        for (let i = 0; i < 2; i++) {
            await page.keyboard.press('Space');
            await page.keyboard.press('3');
        }
        await page.keyboard.press('Escape');

        await page.click('#btn-review');
        await expect(page.locator('#review-message')).toContainText('Nada para revisar hoje');
        await expect(page.locator('#review-message')).toContainText('amanhã, com 2 cartões');
    });

    test('o nome da nota no cartão abre a nota', async ({ page }) => {
        await seedCards(page);
        await page.goto('/notes/');
        await page.click('#btn-review');
        await page.click('#review-source');

        await expect(page.locator('#review-modal')).toBeHidden();
        await expect(page.locator('#note-modal')).toBeVisible();
        await expect(page.locator('#note-title-input')).toHaveValue('Cálculo');
    });

    test('{{lacuna}} vira cartão que esconde o trecho e aparece marcada na nota', async ({ page }) => {
        await page.goto('/');
        await page.evaluate(() => {
            const now = new Date().toISOString();
            localStorage.setItem('my_3d_notes', JSON.stringify([
                { id: 'nota-bio', title: 'Biologia', content: 'A mitocôndria produz {{ATP}}', createdAt: now, updatedAt: now },
            ]));
        });
        await page.goto('/notes/');
        await expect(page.locator('#review-count')).toHaveText('1');

        await page.click('#btn-review');
        await expect(page.locator('#review-question')).toHaveText('A mitocôndria produz […]');
        await page.keyboard.press('Space');
        await expect(page.locator('#review-answer strong')).toHaveText('ATP');
        await page.keyboard.press('3');
        await expect(page.locator('#review-message')).toContainText('Revisão concluída');
        await page.keyboard.press('Escape');

        // Nota com texto abre no modo leitura
        await page.locator('.note-card', { hasText: 'Biologia' }).click();
        await expect(page.locator('#note-view')).toBeVisible();
        await expect(page.locator('#note-view mark.note-cloze')).toHaveText('ATP');
        await expect(page.locator('#note-view')).not.toContainText('{{');
    });

    test('Ctrl+K "revisar" abre a revisão de qualquer página', async ({ page }) => {
        await seedCards(page);
        await page.goto('/hub/');
        await page.keyboard.press('Control+k');
        await page.keyboard.type('revisar');
        await expect(page.locator('.palette-item.is-active')).toContainText('Revisar cartões');
        await page.keyboard.press('Enter');

        await expect(page).toHaveURL(/\/notes\/$/);
        await expect(page.locator('#review-modal')).toBeVisible();
        await expect(page.locator('#review-question')).toHaveText('Derivada de sen x');
    });
});
