/* ============================================
   markdown.test.js — Funções puras de shared/markdown.js
   (render() depende de marked/DOMPurify e é coberto pelo E2E)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/markdown.js'), 'utf-8');
eval(code.replace('const Markdown =', 'globalThis.Markdown ='));

describe('Markdown.plainText', () => {
    it('tira títulos, ênfase, links e marcadores de lista', () => {
        const md = '# Revisão\n\n- [ ] **Derivadas** e _limites_\n1. Ler [capítulo 3](https://exemplo.com)';
        expect(Markdown.plainText(md)).toBe('Revisão\nDerivadas e limites\nLer capítulo 3');
    });

    it('ignora blocos de código e mantém código em linha como texto', () => {
        expect(Markdown.plainText('Use `f(x)`\n```\nconst a = 1\n```')).toBe('Use f(x)');
    });

    it('devolve vazio para nota vazia', () => {
        expect(Markdown.plainText('')).toBe('');
        expect(Markdown.plainText(undefined)).toBe('');
    });
});

describe('Markdown.toggleTask', () => {
    const md = '- [ ] derivadas\n- [x] limites\n1. [ ] integrais';

    it('marca a checkbox pelo índice', () => {
        expect(Markdown.toggleTask(md, 0)).toBe('- [x] derivadas\n- [x] limites\n1. [ ] integrais');
    });

    it('desmarca uma checkbox marcada', () => {
        expect(Markdown.toggleTask(md, 1)).toBe('- [ ] derivadas\n- [ ] limites\n1. [ ] integrais');
    });

    it('funciona em lista numerada e não mexe nas outras', () => {
        expect(Markdown.toggleTask(md, 2)).toBe('- [ ] derivadas\n- [x] limites\n1. [x] integrais');
    });
});

describe('Markdown.continueList', () => {
    const atEnd = (value) => Markdown.continueList(value, value.length, value.length);

    it('continua lista com marcador', () => {
        expect(atEnd('- item')).toEqual({ value: '- item\n- ', caret: 9 });
    });

    it('incrementa lista numerada', () => {
        expect(atEnd('1. primeiro').value).toBe('1. primeiro\n2. ');
    });

    it('continua lista de tarefas com checkbox vazia, mesmo depois de uma marcada', () => {
        expect(atEnd('- [x] feito').value).toBe('- [x] feito\n- [ ] ');
    });

    it('mantém o recuo de sublistas', () => {
        expect(atEnd('- pai\n  - filho').value).toBe('- pai\n  - filho\n  - ');
    });

    it('item vazio sai da lista removendo o marcador', () => {
        expect(atEnd('- item\n- ')).toEqual({ value: '- item\n', caret: 7 });
    });

    it('fora de lista não faz nada', () => {
        expect(atEnd('um parágrafo')).toBeNull();
    });

    it('com texto selecionado não faz nada', () => {
        expect(Markdown.continueList('- item', 2, 6)).toBeNull();
    });
});

describe('Markdown.wrap', () => {
    it('envolve a seleção e mantém o texto selecionado', () => {
        expect(Markdown.wrap('estudar hoje', 0, 7, '**')).toEqual({ value: '**estudar** hoje', selStart: 2, selEnd: 9 });
    });

    it('sem seleção, insere um exemplo selecionado', () => {
        expect(Markdown.wrap('', 0, 0, '_')).toEqual({ value: '_texto_', selStart: 1, selEnd: 6 });
    });
});
