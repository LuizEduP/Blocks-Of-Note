/* ============================================
   documents.js — Regras dos Documentos (página /docs/)
   Limites, título mostrado, trecho da lista e o menu "/".
   Funções puras, testadas em tests/documents.test.js
   ============================================ */

const Documents = (() => {
    'use strict';

    const TITLE_MAX = 200;
    // ~100 páginas. O localStorage inteiro tem uns 5 MB, divididos com notas e tarefas
    const CONTENT_MAX = 200000;

    /**
     * Blocos do menu "/". `markdown` é o atalho que faz o mesmo digitando.
     * `command` é o nome que o editor (docs/editor.js) sabe executar.
     */
    const SLASH_ITEMS = [
        { command: 'paragraph', label: 'Texto', hint: 'Parágrafo comum', markdown: '', keywords: 'texto paragrafo normal', group: 'Blocos' },
        { command: 'heading1', label: 'Título 1', hint: 'Título grande de seção', markdown: '#', keywords: 'titulo cabecalho h1', group: 'Blocos' },
        { command: 'heading2', label: 'Título 2', hint: 'Título médio', markdown: '##', keywords: 'titulo subtitulo h2', group: 'Blocos' },
        { command: 'heading3', label: 'Título 3', hint: 'Título pequeno', markdown: '###', keywords: 'titulo h3', group: 'Blocos' },
        { command: 'bulletList', label: 'Lista', hint: 'Lista com marcadores', markdown: '-', keywords: 'lista marcadores topicos', group: 'Blocos' },
        { command: 'orderedList', label: 'Lista numerada', hint: 'Lista com números', markdown: '1.', keywords: 'lista numerada ordem passos', group: 'Blocos' },
        { command: 'taskList', label: 'Checklist', hint: 'Itens para marcar', markdown: '[ ]', keywords: 'checklist tarefas caixa marcar todo', group: 'Blocos' },
        { command: 'blockquote', label: 'Citação', hint: 'Trecho destacado', markdown: '>', keywords: 'citacao quote destaque', group: 'Blocos' },
        { command: 'codeBlock', label: 'Código', hint: 'Bloco de código', markdown: '```', keywords: 'codigo code programacao', group: 'Blocos' },
        { command: 'divider', label: 'Divisor', hint: 'Linha entre seções', markdown: '---', keywords: 'divisor linha separador', group: 'Blocos' },
        { command: 'table', label: 'Tabela', hint: 'Tabela 3 × 3 com cabeçalho', markdown: '', keywords: 'tabela grade colunas linhas', group: 'Blocos' },
        { command: 'workspaceNew', label: 'Novo workspace', hint: 'Quadro para desenhar e ligar ideias', markdown: '', keywords: 'workspace quadro lousa desenho fluxograma novo', group: 'Workspace' },
        { command: 'workspaceBring', label: 'Trazer workspace', hint: 'Um quadro que você já tem', markdown: '›', keywords: 'workspace quadro lousa trazer existente codigo sala', group: 'Workspace' },
        { command: 'noteMap', label: 'Mapa das notas', hint: 'Notas, documentos e as ligações entre eles', markdown: '', keywords: 'mapa grafo ligacoes conexoes rede notas', group: 'Vincular' },
        { command: 'linkPicker', label: 'Vincular', hint: 'Ligar este documento a notas e documentos', markdown: '', keywords: 'vincular ligar link relacionar conectar', group: 'Vincular' },
    ];

    // O bloco de workspace no Markdown: uma linha só, com o código da sala
    const WORKSPACE_LINE = /^!\[\[workspace:([A-Z0-9]{2,12})\]\][ \t]*(?:\n|$)/;

    // O bloco do mapa das notas: a linha ![[mapa]]
    const MAP_MARKDOWN = '![[mapa]]';
    const MAP_LINE = /^!\[\[mapa\]\][ \t]*(?:\n|$)/;

    /** O começo do texto é a linha do bloco de mapa? @returns {{ raw } | null} */
    function parseMapLine(src) {
        const match = MAP_LINE.exec(src);
        return match ? { raw: match[0] } : null;
    }

    function workspaceMarkdown(code) {
        return `![[workspace:${code}]]`;
    }

    /** O começo do texto é uma linha de bloco de workspace? @returns {{ code, raw } | null} */
    function parseWorkspaceLine(src) {
        const match = WORKSPACE_LINE.exec(src);
        return match ? { code: match[1], raw: match[0] } : null;
    }

    /** Minúsculas e sem acento: "Título" e "titulo" são o mesmo */
    function fold(text) {
        return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    }

    /**
     * O que foi digitado depois da "/" no bloco atual, ou null se não há menu.
     * A barra precisa estar no começo do bloco ou depois de um espaço (não abre em "e/ou").
     */
    function slashQuery(textBefore) {
        const match = /(?:^|\s)\/([\p{L}\p{N} ]{0,20})$/u.exec(textBefore);
        if (!match || match[1].startsWith(' ')) return null;
        return match[1];
    }

    /** Itens do menu que combinam com a busca, na ordem do menu */
    function filterSlash(query) {
        const q = fold(query.trim());
        if (!q) return SLASH_ITEMS;
        return SLASH_ITEMS.filter(item => fold(`${item.label} ${item.keywords}`).includes(q));
    }

    /**
     * Confere o documento antes de guardar.
     * @returns {{ value: { title: string, content: string } } | { error: string }}
     */
    function check({ title, content }) {
        const cleanTitle = String(title ?? '').replace(/\s+/g, ' ').trim();
        const text = String(content ?? '');
        if (cleanTitle.length > TITLE_MAX) return { error: `O título passa de ${TITLE_MAX} caracteres` };
        if (text.length > CONTENT_MAX) return { error: `O documento passou de ${CONTENT_MAX.toLocaleString('pt-BR')} caracteres. Divida em dois para continuar salvando` };
        return { value: { title: cleanTitle, content: text } };
    }

    function displayTitle(doc) {
        return doc.title || 'Sem título';
    }

    /** Primeira linha com texto, sem a marcação do Markdown, para a lista lateral */
    function excerpt(content, max = 80) {
        const line = String(content || '')
            .split('\n')
            .map(l => l.replace(/^\s*(#{1,6}\s|>\s?|[-*+]\s(\[[ xX]\]\s)?|\d+\.\s|\|)/, '').replace(/[*_`~\\|]/g, '').replace(/\s+/g, ' ').trim())
            .find(l => l && !/^-{3,}$/.test(l) && !parseWorkspaceLine(l) && !parseMapLine(l));
        if (!line) return '';
        return line.length > max ? `${line.slice(0, max - 1)}…` : line;
    }

    /** Editado por último primeiro */
    function byUpdated(a, b) {
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    }

    function isEmpty(doc) {
        return !doc.title.trim() && !doc.content.trim();
    }

    return { TITLE_MAX, CONTENT_MAX, SLASH_ITEMS, MAP_MARKDOWN, parseMapLine, workspaceMarkdown, parseWorkspaceLine, slashQuery, filterSlash, check, displayTitle, excerpt, byUpdated, isEmpty };
})();
