/* ============================================
   markdown.js — Markdown das notas
   render() usa marked + DOMPurify (carregados pela página);
   o resto são funções puras de texto, testadas em tests/markdown.test.js
   ============================================ */

const Markdown = (() => {
    'use strict';

    // "- [ ] item", "* [x] item", "1. [ ] item" — o prefixo fica no grupo 1
    const TASK_RE = /^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/gm;
    // Início de item de lista: recuo, marcador (bullet ou número + separador) e checkbox opcional
    const LIST_RE = /^(\s*)(?:([-*+])|(\d+)([.)]))\s+(\[[ xX]\]\s+)?/;
    // [[Título da nota]] ou [[Título da nota|texto mostrado]]
    const WIKI_RE = /\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]/g;
    // Código em bloco ou em linha: lá dentro [[...]] é texto, não link
    const CODE_RE = /(```[\s\S]*?```|`[^`\n]*`)/g;
    // Prefixo usado no href dos links entre notas depois de renderizar
    const NOTE_HREF = '#note:';
    // #prova, #cálculo-2: depois de espaço ou no início da linha e com pelo menos uma letra,
    // para que "# Título", "#1" e "site.com/#parte" não virem tag
    const TAG_RE = /(^|\s)#([\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*)/gmu;
    // Links [[...]] e [texto](url): um # lá dentro é parte do link, não tag
    const LINK_SPAN_RE = /(\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\))/g;
    const TAG_HREF = '#tag:';
    // {{lacuna}} dos cartões de revisão (ver review.js)
    const CLOZE_RE = /\{\{([^{}\n]*[^{}\s][^{}\n]*)\}\}/g;

    /** Mesmo título, sem diferença de maiúsculas ou espaços nas pontas */
    function normTitle(title) {
        return (title || '').trim().toLowerCase();
    }

    /** Aplica fn só nos trechos fora de código */
    function outsideCode(md, fn) {
        return (md || '').split(CODE_RE).map((part, i) => (i % 2 === 1 ? part : fn(part))).join('');
    }

    /** Títulos para os quais a nota aponta com [[...]] (normalizados, sem repetição) */
    function wikiLinks(md) {
        const found = new Set();
        outsideCode(md, part => {
            for (const m of part.matchAll(WIKI_RE)) found.add(normTitle(m[1]));
            return part;
        });
        return [...found];
    }

    /** Troca [[...]] por links Markdown que o marked entende (#note:título) */
    function linkify(md) {
        return outsideCode(md, part => part.replace(WIKI_RE, (_, target, label) => {
            const text = (label || target).trim().replace(/[[\]]/g, '');
            return `[${text}](${NOTE_HREF}${encodeURIComponent(target.trim())})`;
        }));
    }

    /** Atualiza os links para uma nota que mudou de título, mantendo o texto mostrado */
    function renameLinks(md, oldTitle, newTitle) {
        const old = normTitle(oldTitle);
        return outsideCode(md, part => part.replace(WIKI_RE, (match, target, label) => {
            if (normTitle(target) !== old) return match;
            return label ? `[[${newTitle}|${label}]]` : `[[${newTitle}]]`;
        }));
    }

    /**
     * Se o cursor está logo depois de um [[ ainda aberto, devolve o que já foi digitado.
     * @returns {{ query: string, start: number } | null} start = posição logo após o [[
     */
    function linkQueryAt(value, caret) {
        const before = value.slice(0, caret);
        const match = before.match(/\[\[([^[\]\n|]*)$/);
        if (!match) return null;
        return { query: match[1], start: caret - match[1].length };
    }

    /** Aplica fn só nos trechos fora de código e fora de links */
    function outsideLinks(md, fn) {
        return outsideCode(md, part => part.split(LINK_SPAN_RE).map((p, i) => (i % 2 === 1 ? p : fn(p))).join(''));
    }

    /** Tags da nota (#prova), em minúsculas, sem repetição e em ordem alfabética */
    function tags(md) {
        const found = new Set();
        outsideLinks(md, part => {
            for (const m of part.matchAll(TAG_RE)) found.add(m[2].toLowerCase());
            return part;
        });
        return [...found].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }

    /** Troca #tag por um link Markdown (#tag:nome) que a página transforma em filtro */
    function tagify(md) {
        return outsideLinks(md, part => part.replace(TAG_RE, (_, before, name) =>
            `${before}[#${name}](${TAG_HREF}${encodeURIComponent(name.toLowerCase())})`));
    }

    /**
     * Se o cursor está numa #tag ainda sendo digitada, devolve o que já foi digitado.
     * @returns {{ query: string, start: number } | null} start = posição logo após o #
     */
    function tagQueryAt(value, caret) {
        const match = value.slice(0, caret).match(/(?:^|\s)#([\p{L}\p{N}_-]*)$/u);
        if (!match) return null;
        return { query: match[1], start: caret - match[1].length };
    }

    /** Markdown → HTML já limpo (sem scripts nem atributos perigosos). [[links]] viram <a href="#note:...">, #tags viram <a href="#tag:..."> */
    /** {{lacuna}} vira um trecho marcado no modo leitura, sem as chaves */
    function clozify(md) {
        return outsideCode(md, part => part.replace(CLOZE_RE, '<mark class="note-cloze">$1</mark>'));
    }

    // Caixas de destaque: "> [!dica] texto" vira uma caixa com título e cor
    const CALLOUTS = { nota: 'Nota', dica: 'Dica', atencao: 'Atenção', importante: 'Importante' };
    const CALLOUT_RE = /<blockquote>\s*<p>\[!([\p{L}]+)\][ \t]*(?:<br>\s*)?/giu;

    function foldWord(word) {
        return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    /** HTML já limpo → o blockquote que começa com [!tipo] conhecido vira caixa. Tipo desconhecido fica como citação */
    function calloutify(html) {
        return html.replace(CALLOUT_RE, (whole, word) => {
            const kind = foldWord(word);
            if (!CALLOUTS[kind]) return whole;
            return `<blockquote class="callout callout--${kind}"><p class="callout-title">${CALLOUTS[kind]}</p><p>`;
        });
    }

    function render(md) {
        // tagify antes de linkify: ele pula os [[...]] ainda intactos.
        // O DOMPurify limpa também o que estiver dentro da lacuna; a caixa entra depois, com classes fixas
        const html = marked.parse(clozify(linkify(tagify(md))), { gfm: true, breaks: true });
        return calloutify(DOMPurify.sanitize(html));
    }

    /** Palavras e minutos de leitura (200 palavras por minuto, no mínimo 1 se há texto) */
    function readingStats(md) {
        const words = plainText(md).split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
        return { words, minutes: words ? Math.max(1, Math.round(words / 200)) : 0 };
    }

    /** "120 palavras · 1 min de leitura" */
    function readingLabel(md) {
        const { words, minutes } = readingStats(md);
        if (!words) return '0 palavras';
        return `${words} palavra${words > 1 ? 's' : ''} · ${minutes} min de leitura`;
    }

    /** Texto sem a marcação, para a prévia das fichas e a busca visual */
    function plainText(md) {
        return (md || '')
            .replace(WIKI_RE, (_, target, label) => (label || target).trim())
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(CLOZE_RE, '$1')
            .replace(/`([^`]*)`/g, '$1')
            .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/^\s{0,3}#{1,6}\s+/gm, '')
            .replace(/^\s*>\s?\[!\p{L}+\][ \t]*/gmu, '')
            .replace(/^\s*>\s?/gm, '')
            .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/gm, '')
            .replace(/(\*\*|__)(.+?)\1/g, '$2')
            .replace(/(\*|_)(.+?)\1/g, '$2')
            .replace(/~~(.+?)~~/g, '$1')
            .replace(/\n{2,}/g, '\n')
            .trim();
    }

    /**
     * Checkboxes do texto, contadas como o toggleTask conta (index serve para ele).
     * @returns {Array<{ index: number, line: number, done: boolean, text: string, inCode: boolean }>}
     */
    function taskLines(md) {
        const found = [];
        let inCode = false;
        (md || '').split('\n').forEach((line, lineNo) => {
            if (/^\s*```/.test(line)) { inCode = !inCode; return; }
            const m = line.match(/^\s*(?:[-*+]|\d+[.)])\s+\[( |x|X)\](.*)$/);
            if (m) found.push({ index: found.length, line: lineNo, done: m[1] !== ' ', text: m[2].trim(), inCode });
        });
        return found;
    }

    /** Marca ou desmarca a checkbox de número `index` (0 = a primeira do texto) */
    function toggleTask(md, index) {
        let n = -1;
        return md.replace(TASK_RE, (match, prefix, mark) => {
            n++;
            if (n !== index) return match;
            return `${prefix}${mark === ' ' ? '[x]' : '[ ]'}`;
        });
    }

    /**
     * Enter dentro de uma lista: cria o próximo item com o mesmo marcador.
     * Num item vazio, tira o marcador e sai da lista (como no Notion e no Obsidian).
     * @returns {{ value: string, caret: number } | null} null quando o Enter deve ser normal
     */
    function continueList(value, start, end) {
        if (start !== end) return null;
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const lineBefore = value.slice(lineStart, start);
        const match = lineBefore.match(LIST_RE);
        if (!match) return null;

        const lineEnd = value.indexOf('\n', start);
        const rest = value.slice(start, lineEnd === -1 ? value.length : lineEnd);
        if (match[0].length === lineBefore.length && rest.trim() === '') {
            // Item vazio: remove o marcador
            return { value: value.slice(0, lineStart) + value.slice(start), caret: lineStart };
        }

        const [, indent, bullet, number, separator, task] = match;
        const marker = bullet ? `${bullet} ` : `${Number(number) + 1}${separator} `;
        const insert = `\n${indent}${marker}${task ? '[ ] ' : ''}`;
        return { value: value.slice(0, start) + insert + value.slice(start), caret: start + insert.length };
    }

    /**
     * Envolve a seleção com marcação (ex.: ** para negrito).
     * Sem seleção, insere um texto de exemplo já selecionado.
     * @returns {{ value: string, selStart: number, selEnd: number }}
     */
    function wrap(value, start, end, before, after = before, placeholder = 'texto') {
        const selected = value.slice(start, end) || placeholder;
        return {
            value: value.slice(0, start) + before + selected + after + value.slice(end),
            selStart: start + before.length,
            selEnd: start + before.length + selected.length,
        };
    }

    return {
        NOTE_HREF,
        TAG_HREF,
        render,
        plainText,
        toggleTask,
        taskLines,
        continueList,
        wrap,
        normTitle,
        wikiLinks,
        linkify,
        renameLinks,
        linkQueryAt,
        tags,
        tagify,
        tagQueryAt,
        clozify,
        calloutify,
        readingStats,
        readingLabel,
    };
})();
