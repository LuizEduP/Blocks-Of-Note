/* ============================================
   pdf-pane.spec.js — E2E do PDF ao lado da nota
   O PDF de teste é gerado na hora pelo Chromium (3 páginas)
   Uso: npx playwright test e2e/pdf-pane.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

/** PDF de 3 páginas, cada uma com um título grande */
async function makePdf(browser) {
    const page = await browser.newPage();
    await page.setContent(['um', 'dois', 'três']
        .map(n => `<h1 style="font-size:80px;page-break-after:always">Página ${n}</h1>`).join(''));
    const buffer = await page.pdf({ format: 'A5' });
    await page.close();
    return buffer;
}

async function openNote(page) {
    await page.goto('/');
    await page.evaluate(() => {
        const now = new Date().toISOString();
        localStorage.clear();
        localStorage.setItem('my_3d_notes', JSON.stringify([{ id: 'n1', title: '', content: 'Resumo:', createdAt: now, updatedAt: now }]));
    });
    await page.goto('/notes/?open=n1');
    await expect(page.locator('#note-modal')).toHaveClass(/modal-open/);
}

/** Quantos pixels escuros o canvas tem (a página desenhou alguma coisa) */
const inkOnCanvas = (page) => page.locator('#pdf-canvas').evaluate((canvas) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 100) dark++;
    return dark;
});

test.describe('PDF ao lado da nota', () => {

    test('anexa, troca de página, cita a página e o link volta para ela', async ({ page, browser }) => {
        const pdf = await makePdf(browser);
        await openNote(page);

        await page.locator('#pdf-file').setInputFiles({ name: 'Apostila de Cálculo.pdf', mimeType: 'application/pdf', buffer: pdf });

        await expect(page.locator('#pdf-pane')).toBeVisible();
        await expect(page.locator('.modal-content')).toHaveClass(/has-pdf/);
        await expect(page.locator('#pdf-name')).toHaveText('Apostila de Cálculo.pdf');
        await expect(page.locator('#pdf-total')).toHaveText('/ 3', { timeout: 15000 });
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '1');
        expect(await inkOnCanvas(page)).toBeGreaterThan(100);
        // Nota sem título ganha o nome do arquivo
        await expect(page.locator('#note-title-input')).toHaveValue('Apostila de Cálculo');

        await page.click('#pdf-next');
        await page.click('#pdf-next');
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '3');
        // Depois da última, a página resiste e volta
        await page.click('#pdf-next');
        await expect(page.locator('#pdf-canvas')).toHaveClass(/ui-rubber/);
        await expect(page.locator('#pdf-page')).toHaveValue('3');

        // Citar no modo escrita: o link entra no cursor, depois do que já estava escrito
        await page.click('#btn-mode');
        await page.locator('#note-text').evaluate((area) => area.setSelectionRange(area.value.length, area.value.length));
        await page.click('#pdf-cite');
        await expect(page.locator('#note-text')).toHaveValue('Resumo: [p. 3](#page:3)');

        await page.fill('#pdf-page', '1');
        await page.locator('#pdf-page').press('Enter');
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '1');

        // No modo leitura o link leva o PDF de volta à página 3
        await page.click('#btn-mode');
        const link = page.locator('#note-view a.page-link');
        await expect(link).toHaveText('p. 3');
        await link.click();
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '3');
    });

    test('o PDF fica no aparelho: reabrir a nota volta na mesma página; tirar o PDF apaga', async ({ page, browser }) => {
        const pdf = await makePdf(browser);
        await openNote(page);
        await page.locator('#pdf-file').setInputFiles({ name: 'texto.pdf', mimeType: 'application/pdf', buffer: pdf });
        await expect(page.locator('#pdf-total')).toHaveText('/ 3', { timeout: 15000 });
        await page.click('#pdf-next');
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '2');

        await page.goto('/notes/?open=n1');
        await expect(page.locator('#pdf-pane')).toHaveAttribute('data-page', '2', { timeout: 15000 });
        await expect(page.locator('#btn-pdf')).toHaveClass(/has-pdf/);

        // Esconder e mostrar de novo pelo botão PDF
        await page.click('#pdf-hide');
        await expect(page.locator('#pdf-pane')).toBeHidden();
        await expect(page.locator('#btn-pdf')).toHaveAttribute('aria-pressed', 'false');
        await page.click('#btn-pdf');
        await expect(page.locator('#pdf-pane')).toBeVisible();

        page.once('dialog', dialog => dialog.accept());
        await page.click('#pdf-remove');
        await expect(page.locator('#pdf-pane')).toBeHidden();
        await expect(page.locator('#btn-pdf')).not.toHaveClass(/has-pdf/);
        await page.goto('/notes/?open=n1');
        await expect(page.locator('#note-modal')).toHaveClass(/modal-open/);
        await expect(page.locator('#pdf-pane')).toBeHidden();
    });

    test('arquivo que não é PDF é recusado', async ({ page }) => {
        await openNote(page);
        await page.locator('#pdf-file').setInputFiles({ name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('não sou um pdf') });
        await expect(page.locator('.toast')).toContainText('Esse arquivo não é um PDF');
        await expect(page.locator('#pdf-pane')).toBeHidden();
    });
});
