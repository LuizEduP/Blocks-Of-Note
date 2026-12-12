/* ============================================
   documents.spec.js — E2E dos Documentos (/docs/)
   O editor (TipTap) vem do CDN: estes testes precisam de internet
   Uso: npx playwright test e2e/documents.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';

const DOCS_URL = '/docs/';
const KEY = 'commentarium_documents';

function stored(page) {
    return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), KEY);
}

async function seed(page, docs) {
    await page.goto(DOCS_URL);
    await page.evaluate(([key, list]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(list));
    }, [KEY, docs]);
}

function doc(id, title, content, updatedAt = '2026-12-01T10:00:00.000Z') {
    return { id, title, content, createdAt: updatedAt, updatedAt };
}

test.describe('Documentos', () => {
    test.beforeEach(async ({ page }) => {
        await seed(page, []);
        await page.reload();
    });

    test('sem documentos mostra o vazio; criar abre no título e o texto sai formatado e salvo em Markdown', async ({ page }) => {
        await expect(page.locator('#docs-empty')).toBeVisible();

        await page.click('#docs-new');
        await expect(page.locator('#doc-title')).toBeFocused();
        await page.keyboard.type('Revolução Francesa');
        await page.keyboard.press('Enter');
        const prose = page.locator('.doc-prose');
        await expect(prose).toBeFocused();

        // Atalhos de Markdown viram formatação enquanto se digita
        await page.keyboard.type('## Causas');
        await page.keyboard.press('Enter');
        await page.keyboard.type('A crise **fiscal** ');
        await page.keyboard.press('Enter');
        await page.keyboard.type('- Iluminismo');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await page.keyboard.type('[ ] ler o capítulo 3');

        await expect(prose.locator('h2')).toHaveText('Causas');
        await expect(prose.locator('strong')).toHaveText('fiscal');
        await expect(prose.locator('ul:not([data-type]) li')).toHaveText('Iluminismo');
        await expect(prose.locator('ul[data-type="taskList"] li')).toHaveText(/ler o capítulo 3/);
        await expect(page.locator('#doc-saved')).toHaveText(/Salvo às/);

        const [saved] = await stored(page);
        expect(saved.title).toBe('Revolução Francesa');
        expect(saved.content).toContain('## Causas');
        expect(saved.content).toContain('A crise **fiscal**');
        expect(saved.content).toContain('- Iluminismo');
        expect(saved.content).toContain('- [ ] ler o capítulo 3');
        await expect(page.locator('.docs-item.is-active')).toContainText('Revolução Francesa');
        await expect(page).toHaveURL(new RegExp(`\\?doc=${saved.id}`));
    });

    test('menu "/" filtra, anda com as setas e insere tabela; Esc fecha', async ({ page }) => {
        await page.click('#docs-new');
        await page.keyboard.press('Enter');
        const prose = page.locator('.doc-prose');
        await expect(prose).toBeFocused();

        await page.keyboard.type('/');
        const menu = page.locator('#doc-slash');
        await expect(menu).toBeVisible();
        await expect(menu.locator('.doc-slash-item')).toHaveCount(15);
        await page.keyboard.type('titulo');
        await expect(menu.locator('.doc-slash-item')).toHaveCount(3);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(menu).toBeHidden();
        await page.keyboard.type('Fases');
        await expect(prose.locator('h2')).toHaveText('Fases');

        await page.keyboard.press('Enter');
        await page.keyboard.type('/tab');
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Backspace');
        await page.keyboard.type('/tabela');
        await page.keyboard.press('Enter');
        await expect(prose.locator('table th')).toHaveCount(3);
        await page.keyboard.type('Fase');
        await expect.poll(async () => (await stored(page))[0].content).toMatch(/\| Fase\s*\|/);
    });

    test('a barra de seleção põe negrito e só aceita link seguro', async ({ page }) => {
        await seed(page, [doc('d1', 'Aula', 'A crise fiscal de 1788')]);
        await page.goto(`${DOCS_URL}?doc=d1`);
        const prose = page.locator('.doc-prose');
        await expect(prose).toContainText('A crise fiscal');

        await prose.locator('p').dblclick({ position: { x: 30, y: 10 } });
        const bubble = page.locator('#doc-bubble');
        await expect(bubble).toBeVisible();
        await bubble.getByRole('button', { name: 'Negrito' }).click();
        await expect(prose.locator('strong')).toHaveText('crise');

        await bubble.getByRole('button', { name: 'Link' }).click();
        await page.locator('#doc-link-input').fill('javascript:alert(1)');
        await page.locator('#doc-link-input').press('Enter');
        await expect(page.locator('.toast-error')).toContainText('https://');
        await expect(prose.locator('a')).toHaveCount(0);

        await page.locator('#doc-link-input').fill('https://pt.wikipedia.org/wiki/Revolução_Francesa');
        await page.locator('#doc-link-input').press('Enter');
        await expect(prose.locator('a')).toHaveAttribute('href', 'https://pt.wikipedia.org/wiki/Revolução_Francesa');
        await expect.poll(async () => (await stored(page))[0].content).toContain('[**crise**](https://pt.wikipedia.org/wiki/Revolução_Francesa)');
    });

    test('HTML colado no Markdown não vira código na página', async ({ page }) => {
        await seed(page, [doc('d1', 'Teste', 'Oi <img src=x onerror="window.__xss=1"><script>window.__xss=1</script>\n\n[x](javascript:window.__xss=1)')]);
        await page.goto(`${DOCS_URL}?doc=d1`);
        await expect(page.locator('.doc-prose')).toContainText('Oi');
        await expect(page.locator('.doc-prose img, .doc-prose script')).toHaveCount(0);
        await page.locator('.doc-prose a').click({ modifiers: ['Control'] }).catch(() => {});
        expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('lista busca, abre o último editado e documento vazio some ao trocar', async ({ page }) => {
        await seed(page, [
            doc('old', 'Relatório de Química', 'Titulação ácido-base', '2026-12-01T10:00:00.000Z'),
            doc('new', 'Plano de estudo', '## Semana 1\n\nCálculo', '2026-12-05T10:00:00.000Z'),
        ]);
        await page.goto(DOCS_URL);
        await expect(page.locator('.docs-item')).toHaveCount(2);
        await expect(page.locator('.docs-item').first()).toContainText('Semana 1'); // trecho sem o "##"
        await expect(page.locator('#doc-title')).toHaveValue('Plano de estudo');

        await page.locator('#docs-search').fill('ácido');
        await expect(page.locator('.docs-item')).toHaveCount(1);
        await page.locator('#docs-search').fill('');

        await page.click('#docs-new');
        await expect(page.locator('.docs-item')).toHaveCount(3);
        await page.locator('.docs-item', { hasText: 'Relatório de Química' }).click();
        await expect(page.locator('#doc-title')).toHaveValue('Relatório de Química');
        await expect(page.locator('.docs-item')).toHaveCount(2);
    });

    test('apagar manda para a lixeira e abre o próximo; Desfazer traz de volta', async ({ page }) => {
        await seed(page, [doc('a', 'Primeiro', 'texto', '2026-12-05T10:00:00.000Z'), doc('b', 'Segundo', 'texto', '2026-12-01T10:00:00.000Z')]);
        await page.goto(`${DOCS_URL}?doc=a`);
        await expect(page.locator('#doc-title')).toHaveValue('Primeiro');
        await page.click('#doc-delete');
        await expect(page.locator('#doc-title')).toHaveValue('Segundo');
        expect((await stored(page)).map(d => d.id)).toEqual(['b']);
        await expect(page.locator('#docs-trash')).toContainText('1');

        await page.locator('.toast-action', { hasText: 'Desfazer' }).click();
        await expect(page.locator('#doc-title')).toHaveValue('Primeiro');
        expect((await stored(page)).map(d => d.id).sort()).toEqual(['a', 'b']);
        await expect(page.locator('#docs-trash')).toBeHidden();
    });

    test('o botão de baixar dá o documento em .md', async ({ page }) => {
        await seed(page, [doc('a', 'Plano: 2027', '# Metas\n- correr')]);
        await page.goto(`${DOCS_URL}?doc=a`);
        await expect(page.locator('#doc-title')).toHaveValue('Plano: 2027');
        const download = page.waitForEvent('download');
        await page.click('#doc-download');
        const file = await download;
        expect(file.suggestedFilename()).toBe('Plano 2027.md');
    });

    test('no celular, a lista e o documento aparecem um de cada vez', async ({ page }) => {
        await seed(page, [doc('a', 'Plano', 'texto')]);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(DOCS_URL);
        await expect(page.locator('#doc')).toBeHidden();
        await page.locator('.docs-item').click();
        await expect(page.locator('#doc-title')).toHaveValue('Plano');
        await expect(page.locator('.docs-side')).toBeHidden();
        await page.click('#doc-back');
        await expect(page.locator('.docs-side')).toBeVisible();
        await expect(page.locator('#doc')).toBeHidden();
    });
});
