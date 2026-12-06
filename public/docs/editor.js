// ============================================
// docs/editor.js — Editor visual dos Documentos (TipTap)
// O texto aparece formatado enquanto se digita e é guardado em Markdown.
// Menu "/" para inserir blocos e barra de formatação ao selecionar texto.
// O TipTap vem do CDN só nesta página, na primeira vez que um documento abre.
// ============================================

const DocEditor = (() => {
    'use strict';

    const TIPTAP_VERSION = '3.35.1';
    const cdn = (pkg) => `https://esm.sh/${pkg}@${TIPTAP_VERSION}`;
    const SAFE_HREF = /^(https?:\/\/|mailto:)/i;

    const el = {
        host: document.getElementById('doc-editor'),
        slash: document.getElementById('doc-slash'),
        bubble: document.getElementById('doc-bubble'),
        linkForm: document.getElementById('doc-link-form'),
        linkInput: document.getElementById('doc-link-input'),
    };

    let lib = null;
    let editor = null;
    let onChange = () => {};
    const slash = { open: false, items: [], active: 0, from: 0 };

    async function loadTipTap() {
        if (lib) return lib;
        const [core, starter, markdown, list, table, extensions] = await Promise.all([
            import(cdn('@tiptap/core')),
            import(cdn('@tiptap/starter-kit')),
            import(cdn('@tiptap/markdown')),
            import(cdn('@tiptap/extension-list')),
            import(cdn('@tiptap/extension-table')),
            import(cdn('@tiptap/extensions')),
        ]);
        lib = { core, starter, markdown, list, table, extensions };
        return lib;
    }

    /* ---------- Comandos ---------- */

    const COMMANDS = {
        paragraph: (c) => c.setParagraph(),
        heading1: (c) => c.setHeading({ level: 1 }),
        heading2: (c) => c.setHeading({ level: 2 }),
        heading3: (c) => c.setHeading({ level: 3 }),
        bulletList: (c) => c.toggleBulletList(),
        orderedList: (c) => c.toggleOrderedList(),
        taskList: (c) => c.toggleTaskList(),
        blockquote: (c) => c.toggleBlockquote(),
        codeBlock: (c) => c.toggleCodeBlock(),
        divider: (c) => c.setHorizontalRule(),
        table: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    };

    /* ---------- Menu "/" ---------- */

    function textBeforeCursor() {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name === 'codeBlock') return null;
        return $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
    }

    function updateSlash() {
        const before = textBeforeCursor();
        const query = before === null ? null : Documents.slashQuery(before);
        if (query === null) { closeSlash(); return; }
        const items = Documents.filterSlash(query);
        if (!items.length) { closeSlash(); return; }

        const wasOpen = slash.open;
        slash.open = true;
        slash.items = items;
        slash.active = Math.min(slash.active, items.length - 1);
        slash.from = editor.state.selection.from - query.length - 1;
        renderSlash();
        place(el.slash, editor.view.coordsAtPos(slash.from), 'below');
        // Reveal with masks: o menu se abre de cima para baixo na primeira vez
        if (!wasOpen) {
            el.slash.classList.remove('is-revealing');
            void el.slash.offsetWidth;
            el.slash.classList.add('is-revealing');
        }
    }

    function renderSlash() {
        el.slash.hidden = false;
        el.slash.innerHTML = slash.items.map((item, i) => `
            <button type="button" class="doc-slash-item${i === slash.active ? ' is-active' : ''}" role="option" aria-selected="${i === slash.active}" data-index="${i}">
                <span class="doc-slash-text"><span class="doc-slash-label">${item.label}</span><span class="doc-slash-hint">${item.hint}</span></span>
                ${item.markdown ? `<span class="ui-kbd">${Utils.escapeHtml(item.markdown)}</span>` : ''}
            </button>`).join('');
        el.slash.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    }

    function closeSlash() {
        if (!slash.open) return;
        slash.open = false;
        slash.active = 0;
        el.slash.hidden = true;
    }

    function applySlash(index) {
        const item = slash.items[index];
        if (!item) return;
        const to = editor.state.selection.from;
        closeSlash();
        COMMANDS[item.command](editor.chain().focus().deleteRange({ from: slash.from, to })).run();
    }

    /** Enquanto o menu está aberto, as setas, Enter e Esc são dele */
    function slashKey(event) {
        if (!slash.open) return false;
        const count = slash.items.length;
        if (event.key === 'ArrowDown') slash.active = (slash.active + 1) % count;
        else if (event.key === 'ArrowUp') slash.active = (slash.active - 1 + count) % count;
        else if (event.key === 'Enter' || event.key === 'Tab') { applySlash(slash.active); return true; }
        else if (event.key === 'Escape') { closeSlash(); return true; }
        else return false;
        renderSlash();
        return true;
    }

    /* ---------- Barra ao selecionar ---------- */

    function updateBubble() {
        const { empty, from, to } = editor.state.selection;
        const usingBubble = el.bubble.contains(document.activeElement);
        if (usingBubble) return; // escrevendo o link: a barra fica onde está
        if (empty || editor.isActive('codeBlock') || !editor.isFocused) {
            hideBubble();
            return;
        }
        el.bubble.hidden = false;
        el.bubble.querySelectorAll('[data-mark]').forEach(btn => {
            const on = editor.isActive(btn.dataset.mark);
            btn.classList.toggle('is-on', on);
            btn.setAttribute('aria-pressed', String(on));
        });
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        place(el.bubble, { left: (start.left + end.left) / 2, top: Math.min(start.top, end.top), bottom: start.bottom }, 'above');
    }

    function hideBubble() {
        el.bubble.hidden = true;
        el.bubble.classList.remove('is-linking');
    }

    function toggleMark(mark) {
        const chain = editor.chain().focus();
        ({ bold: () => chain.toggleBold(), italic: () => chain.toggleItalic(), strike: () => chain.toggleStrike(), code: () => chain.toggleCode() })[mark]().run();
        Utils.pulse(el.bubble.querySelector(`[data-mark="${mark}"]`));
    }

    /** Expand the same element: o botão de link vira o campo do endereço dentro da própria barra */
    function startLink() {
        el.bubble.classList.add('is-linking');
        el.linkInput.value = editor.getAttributes('link').href || '';
        el.linkInput.focus();
        el.linkInput.select();
    }

    function applyLink() {
        const href = el.linkInput.value.trim();
        const chain = editor.chain().focus().extendMarkRange('link');
        if (!href) {
            chain.unsetLink().run();
        } else if (!SAFE_HREF.test(href)) {
            Toast.show('O link precisa começar com https://, http:// ou mailto:', { type: 'error', duration: 3000 });
            el.linkInput.focus();
            return;
        } else {
            chain.setLink({ href }).run();
        }
        el.bubble.classList.remove('is-linking');
        updateBubble();
    }

    /** Põe o menu ou a barra junto do texto, sem sair da tela */
    function place(node, coords, side) {
        const width = node.offsetWidth;
        const left = Math.max(8, Math.min(coords.left - (side === 'above' ? width / 2 : 0), window.innerWidth - width - 8));
        const top = side === 'above' ? coords.top - node.offsetHeight - 8 : coords.bottom + 6;
        node.style.left = `${left + window.scrollX}px`;
        node.style.top = `${Math.max(8, top) + window.scrollY}px`;
    }

    /* ---------- Ciclo de vida ---------- */

    /**
     * Cria o editor com o Markdown do documento.
     * @param {string} markdown
     * @param {(markdown: string) => void} changed chamado a cada edição
     */
    async function mount(markdown, changed) {
        const { core, starter, markdown: md, list, table, extensions } = await loadTipTap();
        destroy();
        onChange = changed;
        editor = new core.Editor({
            element: el.host,
            extensions: [
                // Sublinhado não existe no Markdown: fica de fora para o texto voltar igual
                starter.default.configure({ underline: false, link: { openOnClick: false, autolink: true, isAllowedUri: (url) => SAFE_HREF.test(url) } }),
                md.Markdown,
                list.TaskList,
                list.TaskItem.configure({ nested: true }),
                table.TableKit.configure({ table: { resizable: false } }),
                extensions.Placeholder.configure({ placeholder: 'Escreva, ou digite / para inserir um bloco' }),
            ],
            content: markdown,
            contentType: 'markdown',
            editorProps: {
                attributes: { class: 'doc-prose', 'aria-label': 'Texto do documento', 'aria-multiline': 'true' },
                handleKeyDown: (_view, event) => slashKey(event),
            },
            onUpdate: () => { onChange(editor.getMarkdown()); updateSlash(); },
            onSelectionUpdate: () => { updateSlash(); updateBubble(); },
            onBlur: () => setTimeout(() => {
                if (!el.bubble.contains(document.activeElement)) hideBubble();
                if (!el.slash.contains(document.activeElement)) closeSlash();
            }, 120),
        });
    }

    function destroy() {
        closeSlash();
        hideBubble();
        editor?.destroy();
        editor = null;
    }

    function focus(position = 'start') {
        editor?.commands.focus(position);
    }

    function init() {
        // mousedown em vez de click: o editor não perde a seleção antes do comando
        el.slash.addEventListener('mousedown', (e) => {
            const item = e.target.closest('.doc-slash-item');
            if (!item) return;
            e.preventDefault();
            applySlash(Number(item.dataset.index));
        });
        el.bubble.addEventListener('mousedown', (e) => {
            const btn = e.target.closest('button');
            if (!btn || btn.type === 'submit') return;
            e.preventDefault();
            if (btn.dataset.action === 'link') startLink();
            else if (btn.dataset.mark) toggleMark(btn.dataset.mark);
        });
        el.linkForm.addEventListener('submit', (e) => { e.preventDefault(); applyLink(); });
        el.linkInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { el.bubble.classList.remove('is-linking'); editor?.commands.focus(); }
        });
        window.addEventListener('resize', () => { closeSlash(); hideBubble(); });
    }

    function isReady() {
        return Boolean(editor);
    }

    return { init, mount, destroy, focus, isReady };
})();

document.addEventListener('DOMContentLoaded', () => DocEditor.init());
