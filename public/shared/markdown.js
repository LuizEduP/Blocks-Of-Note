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

    /** Markdown → HTML já limpo (sem scripts nem atributos perigosos) */
    function render(md) {
        const html = marked.parse(md || '', { gfm: true, breaks: true });
        return DOMPurify.sanitize(html);
    }

    /** Texto sem a marcação, para a prévia das fichas e a busca visual */
    function plainText(md) {
        return (md || '')
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/`([^`]*)`/g, '$1')
            .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/^\s{0,3}#{1,6}\s+/gm, '')
            .replace(/^\s*>\s?/gm, '')
            .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/gm, '')
            .replace(/(\*\*|__)(.+?)\1/g, '$2')
            .replace(/(\*|_)(.+?)\1/g, '$2')
            .replace(/~~(.+?)~~/g, '$1')
            .replace(/\n{2,}/g, '\n')
            .trim();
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

    return { render, plainText, toggleTask, continueList, wrap };
})();
