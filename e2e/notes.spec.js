/* ============================================
   notes.spec.js — E2E da página de Notas (/notes/)
   Uso: npx playwright test e2e/notes.spec.js
   ============================================ */

// @ts-check
import { test, expect } from '@playwright/test';
import fs from 'fs';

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
        await expect(page.locator('#note-save-status')).toHaveText('Salva sozinha enquanto você escreve');
    });

    test('deve editar título e conteúdo de uma nota', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Minha Nota E2E');
        await page.locator('#note-text').fill('Conteúdo criado via Playwright.');
        await page.click('#btn-save');

        await expect(page.locator('#note-modal')).toBeHidden();
        const cards = page.locator('.note-card');
        await expect(cards).toHaveCount(1);
        await expect(cards.first()).toContainText('Minha Nota E2E');
    });

    test('deve excluir uma nota', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Para apagar');
        await page.click('#btn-modal-close');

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

    test('Arquivos > Exportar baixa um .zip com as notas em .md', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Nota para Exportar');
        await page.click('#btn-save');
        await expect(page.locator('.note-card')).toHaveCount(1);

        await page.click('#btn-export');
        const download = page.waitForEvent('download');
        await page.getByRole('menuitem', { name: /Exportar tudo/ }).click();
        const file = await download;
        expect(file.suggestedFilename()).toMatch(/^commentarium-\d{4}-\d{2}-\d{2}\.zip$/);
        const bytes = fs.readFileSync(await file.path());
        expect(bytes.subarray(0, 2).toString()).toBe('PK');
        expect(bytes.includes(Buffer.from('Notas/Nota para Exportar.md'))).toBe(true);
        await expect(page.locator('.toast-success', { hasText: '.zip' })).toBeVisible();
    });

    test('exportar sem nada avisa', async ({ page }) => {
        await page.click('#btn-export');
        await page.getByRole('menuitem', { name: /Exportar tudo/ }).click();
        await expect(page.locator('.toast-info')).toBeVisible();
    });

    test('Arquivos > Importar transforma cada .md numa nota e avisa o que não serve', async ({ page }) => {
        await page.click('#btn-export');
        const chooser = page.waitForEvent('filechooser');
        await page.getByRole('menuitem', { name: /Importar/ }).click();
        await (await chooser).setFiles([
            { name: 'Receita de bolo.md', mimeType: 'text/markdown', buffer: Buffer.from('# Bolo\r\n- farinha #cozinha') },
            { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('x') },
        ]);
        await expect(page.locator('.note-card')).toHaveCount(1);
        await expect(page.locator('.note-card')).toContainText('Receita de bolo');
        await expect(page.locator('.toast-error')).toContainText('foto.png');
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('my_3d_notes'))[0]);
        expect(stored.content).toBe('# Bolo\n- farinha #cozinha');
    });

    test('deve respeitar maxlength do título', async ({ page }) => {
        await page.click('#btn-create');
        await expect(page.locator('#note-title-input')).toHaveAttribute('maxlength', '200');
    });

    test('deve mostrar o Markdown renderizado e marcar checkbox no modo leitura', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-text').fill('# Regra da cadeia\n\nDerive a de **fora**\n\n- [ ] Ler capítulo 3\n- [x] Fazer lista 2');
        await page.click('#btn-mode');

        const view = page.locator('#note-view');
        await expect(view).toBeVisible();
        await expect(view.locator('h1')).toHaveText('Regra da cadeia');
        await expect(view.locator('strong')).toHaveText('fora');
        await expect(view.locator('input[type="checkbox"]')).toHaveCount(2);

        await view.locator('input[type="checkbox"]').first().check();
        await expect(page.locator('#note-text')).toHaveValue(/- \[x\] Ler capítulo 3/);
        // A marcação também é gravada sozinha
        await expect(page.locator('#note-save-status')).toHaveText(/^Salvo às/);
        const content = await page.evaluate(() => NotesStorage.getNotes()[0].content);
        expect(content).toContain('- [x] Ler capítulo 3');
    });

    test('não deve executar HTML perigoso escrito na nota', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-text').fill('<img src=x onerror="window.__xss = 1"> <a href="javascript:alert(1)">link</a>');
        await page.click('#btn-mode');

        await expect(page.locator('#note-view img')).toHaveCount(1);
        await expect(page.locator('#note-view img[onerror]')).toHaveCount(0);
        await expect(page.locator('#note-view a[href^="javascript"]')).toHaveCount(0);
        expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    test('Enter deve continuar a lista e sair dela num item vazio', async ({ page }) => {
        await page.click('#btn-create');
        const text = page.locator('#note-text');
        await text.fill('- item');
        await text.press('End');
        await text.press('Enter');
        await expect(text).toHaveValue('- item\n- ');

        await text.press('Enter');
        await expect(text).toHaveValue('- item\n');
    });

    test('nota com conteúdo abre para ler e Ctrl+E volta a escrever', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Com conteúdo');
        await page.locator('#note-text').fill('Texto da nota');
        // Ctrl+S grava na hora e mantém a nota aberta
        await page.keyboard.press('Control+s');
        await expect(page.locator('#note-save-status')).toHaveText(/^Salvo às/);
        await expect(page.locator('#note-modal')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#note-modal')).toBeHidden();

        await page.click('.note-card');
        await expect(page.locator('#note-view')).toBeVisible();
        await expect(page.locator('#note-text')).toBeHidden();

        await page.keyboard.press('Control+e');
        await expect(page.locator('#note-text')).toBeVisible();
        await expect(page.locator('#btn-mode-label')).toHaveText('Ler');
    });

    test('a ficha deve mostrar o texto sem a marcação', async ({ page }) => {
        await page.click('#btn-create');
        await page.locator('#note-title-input').fill('Resumo');
        await page.locator('#note-text').fill('## Tópicos\n- **Derivadas**');
        await page.click('#btn-save');

        const preview = page.locator('.note-card-preview');
        await expect(preview).toContainText('Tópicos');
        await expect(preview).not.toContainText('##');
        await expect(preview).not.toContainText('**');
    });

    test.describe('Salvar sozinho', () => {
        test('grava numa pausa da digitação, sem clicar em nada', async ({ page }) => {
            await page.click('#btn-create');
            await page.locator('#note-title-input').fill('Aula 12');
            await page.locator('#note-text').fill('Resumo da aula');

            await expect(page.locator('#note-save-status')).toHaveText(/^Salvo às/);
            // Recarregar a página sem fechar a nota não perde nada
            await page.reload();
            await expect(page.locator('.note-card')).toHaveCount(1);
            await expect(page.locator('.note-card')).toContainText('Aula 12');
            await expect(page.locator('.note-card')).toContainText('Resumo da aula');
        });

        test('Esc fecha e mantém o que foi escrito', async ({ page }) => {
            await page.click('#btn-create');
            await page.locator('#note-title-input').fill('Rascunho');
            await page.locator('#note-text').fill('Escrito e fechado com Esc');
            await page.keyboard.press('Escape');

            await expect(page.locator('#note-modal')).toBeHidden();
            await expect(page.locator('.note-card')).toContainText('Escrito e fechado com Esc');
        });

        test('nota que ficou vazia não vira ficha ao fechar', async ({ page }) => {
            await page.click('#btn-create');
            await page.click('#btn-save');

            await expect(page.locator('.note-card')).toHaveCount(0);
            await expect(page.locator('.empty-notes')).toBeVisible();
        });

        test('Desfazer alterações volta a nota ao que era ao abrir', async ({ page }) => {
            await page.click('#btn-create');
            await page.locator('#note-title-input').fill('Original');
            await page.locator('#note-text').fill('Texto original');
            await page.click('#btn-save');

            await page.click('.note-card');
            await expect(page.locator('#btn-cancel')).toBeHidden();
            await page.keyboard.press('Control+e');
            await page.locator('#note-text').fill('Texto mudado sem querer');
            await expect(page.locator('#btn-cancel')).toBeVisible();

            await page.click('#btn-cancel');
            await expect(page.locator('#note-text')).toHaveValue('Texto original');
            await expect(page.locator('#btn-cancel')).toBeHidden();
            const content = await page.evaluate(() => NotesStorage.getNotes()[0].content);
            expect(content).toBe('Texto original');
        });
    });

    test.describe('Links entre notas', () => {
        // Cria duas notas pela interface: "Cálculo" e outra que aponta para ela
        async function seedLinkedNotes(page) {
            await page.click('#btn-create');
            await page.locator('#note-title-input').fill('Cálculo');
            await page.locator('#note-text').fill('Derivadas e integrais');
            await page.click('#btn-save');
            await expect(page.locator('#note-modal')).toBeHidden();

            await page.click('#btn-create');
            await page.locator('#note-title-input').fill('Prova de sexta');
            await page.locator('#note-text').fill('Revisar [[Cálculo]] e [[Física]]');
            await page.click('#btn-save');
            await expect(page.locator('#note-modal')).toBeHidden();
        }

        test('[[link]] abre a nota e ela mostra quem aponta para ela', async ({ page }) => {
            await seedLinkedNotes(page);
            await page.locator('.note-card', { hasText: 'Prova de sexta' }).click();

            await expect(page.locator('#note-view a.wikilink')).toHaveCount(2);
            await expect(page.locator('#note-view a.wikilink.is-missing')).toHaveText('Física');

            await page.locator('#note-view a.wikilink', { hasText: 'Cálculo' }).click();
            await expect(page.locator('#note-title-input')).toHaveValue('Cálculo');
            await expect(page.locator('.note-backlinks')).toContainText('Mencionada em 1 nota');
            await expect(page.locator('.note-backlink')).toContainText('Prova de sexta');

            await page.locator('.note-backlink').click();
            await expect(page.locator('#note-title-input')).toHaveValue('Prova de sexta');
        });

        test('clicar num link para nota inexistente cria a nota', async ({ page }) => {
            await seedLinkedNotes(page);
            await page.locator('.note-card', { hasText: 'Prova de sexta' }).click();
            await page.locator('#note-view a.wikilink', { hasText: 'Física' }).click();

            await expect(page.locator('#note-title-input')).toHaveValue('Física');
            await expect(page.locator('#notes-stats')).toHaveText('3 notas');
        });

        test('[[ sugere notas e Enter completa o link', async ({ page }) => {
            await seedLinkedNotes(page);
            await page.click('#btn-create');
            const text = page.locator('#note-text');
            await text.click();
            await text.pressSequentially('Ver [[Cál');

            const suggest = page.locator('#link-suggest');
            await expect(suggest).toBeVisible();
            await expect(suggest.locator('.link-suggest-item')).toHaveText(['Cálculo']);

            await text.press('Enter');
            await expect(text).toHaveValue('Ver [[Cálculo]]');
            await expect(suggest).toBeHidden();
        });

        test('renomear a nota atualiza os links nas outras', async ({ page }) => {
            await seedLinkedNotes(page);
            await page.locator('.note-card', { hasText: 'Derivadas' }).click();
            await page.locator('#note-title-input').fill('Cálculo I');
            await page.click('#btn-save');
            await expect(page.locator('.toast-success', { hasText: 'links atualizados em 1 nota' })).toBeVisible();

            const content = await page.evaluate(() => NotesStorage.getNotes().find(n => n.title === 'Prova de sexta').content);
            expect(content).toBe('Revisar [[Cálculo I]] e [[Física]]');
        });
    });

    test.describe('Tags', () => {
        // Três notas pela interface: duas com #prova, uma com #leitura
        async function seedTaggedNotes(page) {
            const notes = [
                ['Cálculo', 'Derivadas para a #prova de #cálculo'],
                ['Física', 'Lista 3 #prova'],
                ['Livro', 'Capítulo 2 #leitura'],
            ];
            for (const [title, content] of notes) {
                await page.click('#btn-create');
                await page.locator('#note-title-input').fill(title);
                await page.locator('#note-text').fill(content);
                await page.click('#btn-save');
                await expect(page.locator('#note-modal')).toBeHidden();
            }
        }

        test('a ficha mostra as tags e a barra conta quantas notas usam cada uma', async ({ page }) => {
            await expect(page.locator('#notes-tags')).toBeHidden();
            await seedTaggedNotes(page);

            await expect(page.locator('.note-card', { hasText: 'Cálculo' }).locator('.note-card-tag')).toHaveText(['#cálculo', '#prova']);
            await expect(page.locator('#notes-tags .np-tag-name')).toHaveText(['#prova', '#cálculo', '#leitura']);
            await expect(page.locator('.np-tag', { hasText: '#prova' }).locator('.np-tag-count')).toHaveText('2');
        });

        test('clicar na tag filtra a grade e clicar de novo mostra todas', async ({ page }) => {
            await seedTaggedNotes(page);
            const tag = page.locator('.np-tag', { hasText: '#prova' });

            await tag.click();
            await expect(tag).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('.note-card')).toHaveCount(2);
            await expect(page.locator('.note-card', { hasText: 'Livro' })).toHaveCount(0);

            await tag.click();
            await expect(tag).toHaveAttribute('aria-pressed', 'false');
            await expect(page.locator('.note-card')).toHaveCount(3);
        });

        test('a tag no texto da nota leva às notas com a mesma tag', async ({ page }) => {
            await seedTaggedNotes(page);
            await page.locator('.note-card', { hasText: 'Física' }).click();

            await page.locator('#note-view a.note-tag', { hasText: '#prova' }).click();
            await expect(page.locator('#note-modal')).toBeHidden();
            await expect(page.locator('.np-tag', { hasText: '#prova' })).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('.note-card')).toHaveCount(2);
        });

        test('# sugere as tags já usadas e Enter completa', async ({ page }) => {
            await seedTaggedNotes(page);
            await page.click('#btn-create');
            const text = page.locator('#note-text');
            await text.click();
            await text.pressSequentially('Revisar #pr');

            const suggest = page.locator('#link-suggest');
            await expect(suggest.locator('.link-suggest-item')).toHaveText(['#prova']);
            await text.press('Enter');
            await expect(text).toHaveValue('Revisar #prova ');
            await expect(suggest).toBeHidden();

            // "# " de título não abre sugestão
            await text.press('Enter');
            await text.pressSequentially('# Título');
            await expect(suggest).toBeHidden();
        });
    });

    test('deve fechar modal com tecla Escape', async ({ page }) => {
        await page.click('#btn-create');
        await expect(page.locator('#note-modal')).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(page.locator('#note-modal')).toBeHidden();
    });
});
