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

describe('Links entre notas [[...]]', () => {
    it('wikiLinks acha os títulos apontados, sem repetir e sem diferença de maiúsculas', () => {
        const md = 'Ver [[Cálculo]], [[ física |Física 1]] e [[cálculo]] de novo';
        expect(Markdown.wikiLinks(md)).toEqual(['cálculo', 'física']);
    });

    it('wikiLinks ignora [[...]] dentro de código', () => {
        expect(Markdown.wikiLinks('`[[Não]]`\n```\n[[Também não]]\n```\n[[Sim]]')).toEqual(['sim']);
    });

    it('linkify transforma em link Markdown com o título codificado', () => {
        expect(Markdown.linkify('Ver [[Regra da cadeia]]')).toBe('Ver [Regra da cadeia](#note:Regra%20da%20cadeia)');
    });

    it('linkify usa o texto depois da barra e não mexe em código', () => {
        expect(Markdown.linkify('[[Cálculo|a aula]] `[[x]]`')).toBe('[a aula](#note:C%C3%A1lculo) `[[x]]`');
    });

    it('renameLinks troca só os links do título antigo e mantém o texto mostrado', () => {
        const md = '[[Cálculo]], [[cálculo|aula]] e [[Física]]';
        expect(Markdown.renameLinks(md, 'Cálculo', 'Cálculo I')).toBe('[[Cálculo I]], [[Cálculo I|aula]] e [[Física]]');
    });

    it('linkQueryAt devolve o que foi digitado depois de [[', () => {
        expect(Markdown.linkQueryAt('Ver [[Cál', 9)).toEqual({ query: 'Cál', start: 6 });
        expect(Markdown.linkQueryAt('Ver [[', 6)).toEqual({ query: '', start: 6 });
    });

    it('linkQueryAt não abre sugestão fora de um [[ aberto', () => {
        expect(Markdown.linkQueryAt('Ver [[Cálculo]] e', 17)).toBeNull();
        expect(Markdown.linkQueryAt('sem link', 8)).toBeNull();
    });

    it('plainText mostra o texto do link, sem colchetes', () => {
        expect(Markdown.plainText('Ver [[Cálculo]] e [[Física|a outra]]')).toBe('Ver Cálculo e a outra');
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

describe('Markdown: #tags', () => {
    it('tags acha as tags com acento e hífen, em minúsculas, sem repetir e em ordem', () => {
        expect(Markdown.tags('#Prova de #cálculo-2\nrevisar #prova')).toEqual(['cálculo-2', 'prova']);
    });

    it('tags não confunde título, número, âncora de link nem código com tag', () => {
        const md = '# Título\n## Seção\nitem #1 em site.com/#parte\n[ver](https://x.com/#a) [[Nota #b]]\n`#c`\n```\n#d\n```';
        expect(Markdown.tags(md)).toEqual([]);
    });

    it('tags devolve lista vazia para nota vazia', () => {
        expect(Markdown.tags('')).toEqual([]);
        expect(Markdown.tags(undefined)).toEqual([]);
    });

    it('tagify troca a tag por link #tag: e mantém o texto como foi escrito', () => {
        expect(Markdown.tagify('Estudar #Cálculo hoje')).toBe('Estudar [#Cálculo](#tag:c%C3%A1lculo) hoje');
    });

    it('tagify não mexe em títulos, links nem código', () => {
        const md = '# Título\n[[Nota #b]] `#c`';
        expect(Markdown.tagify(md)).toBe(md);
    });

    it('tagQueryAt devolve o que foi digitado depois de #', () => {
        expect(Markdown.tagQueryAt('Ver #pro', 8)).toEqual({ query: 'pro', start: 5 });
        expect(Markdown.tagQueryAt('#', 1)).toEqual({ query: '', start: 1 });
    });

    it('tagQueryAt não abre sugestão em título, âncora ou tag já terminada', () => {
        expect(Markdown.tagQueryAt('# T', 3)).toBeNull();
        expect(Markdown.tagQueryAt('site.com/#a', 11)).toBeNull();
        expect(Markdown.tagQueryAt('#prova ', 7)).toBeNull();
    });
});

describe('Markdown: {{lacuna}}', () => {
    it('no modo leitura a lacuna vira um trecho marcado, sem as chaves', () => {
        expect(Markdown.clozify('produz {{ATP}} e {{NADH}}'))
            .toBe('produz <mark class="note-cloze">ATP</mark> e <mark class="note-cloze">NADH</mark>');
    });

    it('não mexe em código', () => {
        expect(Markdown.clozify('`{{ nome }}`')).toBe('`{{ nome }}`');
    });

    it('a prévia mostra o texto sem as chaves', () => {
        expect(Markdown.plainText('A mitocôndria produz {{ATP}}')).toBe('A mitocôndria produz ATP');
    });
});

describe('Markdown.calloutify', () => {
    it('"> [!dica]" vira caixa com título; o tipo aceita acento e maiúscula', () => {
        expect(Markdown.calloutify('<blockquote>\n<p>[!dica] Beba água</p>\n</blockquote>'))
            .toBe('<blockquote class="callout callout--dica"><p class="callout-title">Dica</p><p>Beba água</p>\n</blockquote>');
        expect(Markdown.calloutify('<blockquote><p>[!Atenção]<br>\nCuidado</p></blockquote>'))
            .toBe('<blockquote class="callout callout--atencao"><p class="callout-title">Atenção</p><p>Cuidado</p></blockquote>');
    });

    it('tipo desconhecido e citação comum ficam como estão', () => {
        const quote = '<blockquote>\n<p>[!xyz] texto</p>\n</blockquote>';
        expect(Markdown.calloutify(quote)).toBe(quote);
        expect(Markdown.calloutify('<blockquote><p>Uma citação</p></blockquote>')).toBe('<blockquote><p>Uma citação</p></blockquote>');
    });
});

describe('Markdown.readingStats e readingLabel', () => {
    it('conta palavras sem a marcação e arredonda os minutos', () => {
        expect(Markdown.readingStats('# Título\n- [ ] **comprar** pão @sexta')).toEqual({ words: 4, minutes: 1 });
        expect(Markdown.readingStats('palavra '.repeat(500)).minutes).toBe(3);
        expect(Markdown.readingLabel('')).toBe('0 palavras');
        expect(Markdown.readingLabel('uma')).toBe('1 palavra · 1 min de leitura');
    });
});

describe('Markdown.plainText com caixa de destaque', () => {
    it('tira o [!tipo] da prévia', () => {
        expect(Markdown.plainText('> [!dica] Leve um casaco')).toBe('Leve um casaco');
    });
});
