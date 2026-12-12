/* ============================================
   documents.test.js — Regras dos Documentos (shared/documents.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/documents.js'), 'utf-8');
eval(code.replace('const Documents =', 'globalThis.Documents ='));

describe('Documents.slashQuery', () => {
    it('abre no começo do bloco ou depois de espaço', () => {
        expect(Documents.slashQuery('/')).toBe('');
        expect(Documents.slashQuery('/tab')).toBe('tab');
        expect(Documents.slashQuery('Veja a /lista num')).toBe('lista num');
    });

    it('não abre no meio de uma palavra, com espaço logo depois da barra ou sem barra', () => {
        expect(Documents.slashQuery('e/ou')).toBeNull();
        expect(Documents.slashQuery('https://site')).toBeNull();
        expect(Documents.slashQuery('/ tabela')).toBeNull();
        expect(Documents.slashQuery('texto comum')).toBeNull();
    });
});

describe('Documents.filterSlash', () => {
    it('sem busca mostra todos os blocos', () => {
        expect(Documents.filterSlash('')).toHaveLength(Documents.SLASH_ITEMS.length);
    });

    it('acha pelo nome e por palavras parecidas, sem ligar para acento', () => {
        expect(Documents.filterSlash('titulo').map(i => i.command)).toEqual(['heading1', 'heading2', 'heading3']);
        expect(Documents.filterSlash('Citação').map(i => i.command)).toEqual(['blockquote']);
        expect(Documents.filterSlash('todo').map(i => i.command)).toEqual(['taskList']);
        expect(Documents.filterSlash('xyz')).toEqual([]);
    });

    it('"quadro" acha os dois do grupo Workspace, que vem depois dos blocos', () => {
        expect(Documents.filterSlash('quadro').map(i => i.command)).toEqual(['workspaceNew', 'workspaceBring']);
        const groups = Documents.SLASH_ITEMS.map(i => i.group);
        expect(groups.lastIndexOf('Blocos')).toBeLessThan(groups.indexOf('Workspace'));
    });
});

describe('Documents: bloco de mapa no Markdown', () => {
    it('reconhece a linha ![[mapa]] e o trecho da lista pula ela', () => {
        expect(Documents.parseMapLine('![[mapa]]\nresto')).toEqual({ raw: '![[mapa]]\n' });
        expect(Documents.parseMapLine('texto ![[mapa]]')).toBeNull();
        expect(Documents.excerpt('![[mapa]]\nPrimeira frase')).toBe('Primeira frase');
    });

    it('"/mapa" e "/vincular" acham os blocos do grupo Vincular', () => {
        expect(Documents.filterSlash('mapa').map(i => i.command)).toEqual(['noteMap']);
        expect(Documents.filterSlash('vincular').map(i => i.command)).toEqual(['linkPicker']);
    });
});

describe('Documents: bloco de workspace no Markdown', () => {
    it('a linha volta com o mesmo código', () => {
        const line = Documents.workspaceMarkdown('5YN2U4');
        expect(line).toBe('![[workspace:5YN2U4]]');
        expect(Documents.parseWorkspaceLine(`${line}\n\nDepois`)).toEqual({ code: '5YN2U4', raw: `${line}\n` });
        expect(Documents.parseWorkspaceLine(line)).toEqual({ code: '5YN2U4', raw: line });
    });

    it('só reconhece a linha inteira, com código de letras maiúsculas e números', () => {
        expect(Documents.parseWorkspaceLine('Texto ![[workspace:ABC123]]')).toBeNull();
        expect(Documents.parseWorkspaceLine('![[workspace:abc]]')).toBeNull();
        expect(Documents.parseWorkspaceLine('![[workspace:ABC123]] e mais')).toBeNull();
        expect(Documents.parseWorkspaceLine('![[workspace:../X]]')).toBeNull();
    });

    it('o trecho da lista pula a linha do quadro', () => {
        expect(Documents.excerpt('![[workspace:ABC123]]\n\nDepois do quadro')).toBe('Depois do quadro');
        expect(Documents.excerpt('![[workspace:ABC123]]')).toBe('');
    });
});

describe('Documents.check', () => {
    it('limpa o título e guarda o texto como veio', () => {
        expect(Documents.check({ title: '  Revolução   Francesa ', content: '# A\n' }).value)
            .toEqual({ title: 'Revolução Francesa', content: '# A\n' });
    });

    it('recusa título ou texto grande demais', () => {
        expect(Documents.check({ title: 'x'.repeat(201), content: '' }).error).toMatch(/200/);
        expect(Documents.check({ title: '', content: 'x'.repeat(Documents.CONTENT_MAX + 1) }).error).toMatch(/Divida/);
        expect(Documents.check({ title: '', content: 'x'.repeat(Documents.CONTENT_MAX) }).value).toBeDefined();
    });
});

describe('Documents: lista', () => {
    it('excerpt tira a marcação e pula linhas vazias e divisores', () => {
        expect(Documents.excerpt('\n---\n## Causas da **crise**\ntexto')).toBe('Causas da crise');
        expect(Documents.excerpt('- [ ] ler o capítulo')).toBe('ler o capítulo');
        expect(Documents.excerpt('| Fase | Ano |')).toBe('Fase Ano');
        expect(Documents.excerpt('')).toBe('');
        expect(Documents.excerpt('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`);
    });

    it('título mostrado, vazio e ordem pela última edição', () => {
        expect(Documents.displayTitle({ title: '' })).toBe('Sem título');
        expect(Documents.isEmpty({ title: ' ', content: '\n' })).toBe(true);
        const docs = [{ id: 'a', updatedAt: '2026-12-01' }, { id: 'b', updatedAt: '2026-12-05' }];
        expect(docs.sort(Documents.byUpdated).map(d => d.id)).toEqual(['b', 'a']);
    });
});
