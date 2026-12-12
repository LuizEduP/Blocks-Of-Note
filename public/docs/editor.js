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
    // Ganchos da página: abrir item do mapa, id do documento aberto e abrir o Vincular
    let hooks = { openNode: () => {}, currentId: () => null, linkPicker: () => {} };
    // view: 'blocks' (lista do "/") ou 'bring' (escolher um quadro que já existe)
    const slash = { open: false, view: 'blocks', items: [], active: 0, from: 0, to: 0 };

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

    /* ---------- Bloco de workspace ---------- */

    /** Nó do quadro: no Markdown é a linha ![[workspace:CÓDIGO]] */
    function workspaceNode(core) {
        return core.Node.create({
            name: 'workspaceBlock',
            group: 'block',
            atom: true,
            draggable: true,
            selectable: true,
            addAttributes: () => ({ code: { default: null } }),
            parseHTML: () => [{ tag: 'div[data-workspace]', getAttrs: (node) => ({ code: node.getAttribute('data-workspace') }) }],
            renderHTML: ({ HTMLAttributes }) => ['div', { 'data-workspace': HTMLAttributes.code }],
            markdownTokenizer: {
                name: 'workspaceBlock',
                level: 'block',
                start: (src) => src.indexOf('![[workspace:'),
                tokenize: (src) => {
                    const line = Documents.parseWorkspaceLine(src);
                    return line ? { type: 'workspaceBlock', raw: line.raw, code: line.code } : undefined;
                },
            },
            parseMarkdown: (token) => ({ type: 'workspaceBlock', attrs: { code: token.code } }),
            renderMarkdown: (node) => Documents.workspaceMarkdown(node.attrs.code),
            addNodeView: () => ({ node, editor: owner, getPos }) => {
                const block = WorkspaceBlock.view(node.attrs.code, {
                    remove: () => {
                        const pos = getPos();
                        owner.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
                    },
                });
                // O bloco cuida dos próprios cliques e teclas; o editor não mexe dentro dele
                return { dom: block.dom, stopEvent: () => true, ignoreMutation: () => true, destroy: block.destroy };
            },
        });
    }

    /* ---------- Bloco de mapa ---------- */

    /** Nó do mapa das notas: no Markdown é a linha ![[mapa]] */
    function mapNode(core) {
        return core.Node.create({
            name: 'mapBlock',
            group: 'block',
            atom: true,
            draggable: true,
            selectable: true,
            parseHTML: () => [{ tag: 'div[data-note-map]' }],
            renderHTML: () => ['div', { 'data-note-map': '' }],
            markdownTokenizer: {
                name: 'mapBlock',
                level: 'block',
                start: (src) => src.indexOf(Documents.MAP_MARKDOWN),
                tokenize: (src) => {
                    const line = Documents.parseMapLine(src);
                    return line ? { type: 'mapBlock', raw: line.raw } : undefined;
                },
            },
            parseMarkdown: () => ({ type: 'mapBlock' }),
            renderMarkdown: () => Documents.MAP_MARKDOWN,
            addNodeView: () => ({ node, editor: owner, getPos }) => {
                const block = MapBlock.view({
                    current: () => hooks.currentId(),
                    open: (graphNode) => hooks.openNode(graphNode),
                    remove: () => {
                        const pos = getPos();
                        owner.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
                    },
                });
                return { dom: block.dom, stopEvent: () => true, ignoreMutation: () => true, destroy: block.destroy };
            },
        });
    }

    function insertMap() {
        // O parágrafo depois leva o cursor para fora do bloco: digitar em seguida não apaga o mapa
        editor.chain().focus().insertContent([{ type: 'mapBlock' }, { type: 'paragraph' }]).run();
        const cards = el.host.querySelectorAll('.map-block-card');
        if (cards.length) Utils.pulse(cards[cards.length - 1]);
    }

    function insertWorkspace(code) {
        editor.chain().focus().insertContent({ type: 'workspaceBlock', attrs: { code } }).run();
        const blocks = el.host.querySelectorAll(`.ws-block[data-workspace="${code}"] .ws-block-card`);
        if (blocks.length) Utils.pulse(blocks[blocks.length - 1]);
    }

    async function newWorkspace() {
        try {
            insertWorkspace(await WorkspaceBlock.createRoom());
        } catch (err) {
            console.error('Quadro novo não foi criado:', err);
            Toast.show('Não deu para criar o quadro. Confira a conexão e tente de novo', { type: 'error', duration: 3500 });
        }
    }

    /** Expand the same element: o próprio menu "/" vira a lista de quadros */
    async function openBring() {
        slash.view = 'bring';
        el.slash.innerHTML = `
            <div class="doc-bring">
                <button type="button" class="doc-bring-back" data-bring="back">
                    <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                    Trazer workspace
                </button>
                <p class="doc-slash-group">Seus quadros salvos</p>
                <div class="doc-bring-list"><p class="doc-bring-note">Carregando…</p></div>
                <form class="doc-bring-form" novalidate>
                    <label class="doc-slash-group" for="doc-bring-code">Ou cole o código de uma sala</label>
                    <div class="doc-bring-row">
                        <input id="doc-bring-code" class="doc-bring-input ui-mono" maxlength="12" placeholder="EX: 5YN2U4" autocomplete="off" spellcheck="false">
                        <button type="submit" class="ui-btn ui-btn--primary ui-btn--sm">Trazer</button>
                    </div>
                </form>
            </div>`;
        placeSlash();
        el.slash.querySelector('.doc-bring-input').focus();
        const list = el.slash.querySelector('.doc-bring-list');
        try {
            const boards = await WorkspaceBlock.savedBoards();
            if (slash.view !== 'bring') return;
            list.replaceChildren(...(boards.length ? boards.map(boardButton) : [note('Nenhum quadro salvo ainda. Salve um na página do Workspace ou cole o código')]));
            placeSlash();
        } catch (err) {
            console.error('Lista de quadros não carregou:', err);
            if (slash.view === 'bring') list.replaceChildren(note('A lista não carregou. Cole o código da sala'));
        }
    }

    function note(text) {
        return Object.assign(document.createElement('p'), { className: 'doc-bring-note', textContent: text });
    }

    function boardButton(board) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'doc-bring-board';
        btn.dataset.code = board.code;
        const title = Object.assign(document.createElement('span'), { className: 'doc-slash-label', textContent: board.title || 'Sem título' });
        const code = Object.assign(document.createElement('span'), { className: 'ui-kbd', textContent: board.code });
        btn.append(title, code);
        return btn;
    }

    async function bring(rawCode) {
        const code = String(rawCode).trim().toUpperCase();
        if (!/^[A-Z0-9]{2,12}$/.test(code)) {
            Toast.show('O código tem só letras e números, como 5YN2U4', { type: 'error', duration: 3000 });
            return;
        }
        let found;
        try {
            found = await WorkspaceBlock.exists(code);
        } catch (err) {
            console.error('Sala não foi conferida:', err);
            Toast.show('Não deu para falar com o servidor. Tente de novo', { type: 'error', duration: 3000 });
            return;
        }
        if (!found) {
            Toast.show(`Sala ${code} não encontrada`, { type: 'error', duration: 3000 });
            el.slash.querySelector('.doc-bring-input')?.focus();
            return;
        }
        const { from, to } = slash;
        closeSlash();
        editor.chain().focus().deleteRange({ from, to }).run();
        insertWorkspace(code);
    }

    /** Volta da lista de quadros para o menu "/" de antes */
    function leaveBring() {
        slash.view = 'blocks';
        editor.commands.focus();
        updateSlash();
    }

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
        placeSlash();
        // Reveal with masks: o menu se abre de cima para baixo na primeira vez
        if (!wasOpen) {
            el.slash.classList.remove('is-revealing');
            void el.slash.offsetWidth;
            el.slash.classList.add('is-revealing');
        }
    }

    function placeSlash() {
        place(el.slash, editor.view.coordsAtPos(slash.from), 'below');
    }

    function renderSlash() {
        el.slash.hidden = false;
        el.slash.innerHTML = slash.items.map((item, i) => `
            ${item.group !== slash.items[i - 1]?.group ? `<p class="doc-slash-group">${item.group}</p>` : ''}
            <button type="button" class="doc-slash-item${i === slash.active ? ' is-active' : ''}" role="option" aria-selected="${i === slash.active}" data-index="${i}">
                <span class="doc-slash-text"><span class="doc-slash-label">${item.label}</span><span class="doc-slash-hint">${item.hint}</span></span>
                ${item.markdown ? `<span class="ui-kbd">${Utils.escapeHtml(item.markdown)}</span>` : ''}
            </button>`).join('');
        el.slash.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    }

    function closeSlash() {
        if (!slash.open) return;
        slash.open = false;
        slash.view = 'blocks';
        slash.active = 0;
        el.slash.hidden = true;
    }

    function applySlash(index) {
        const item = slash.items[index];
        if (!item) return;
        const to = editor.state.selection.from;
        if (item.command === 'workspaceBring') {
            slash.to = to;
            openBring();
            return;
        }
        closeSlash();
        const chain = editor.chain().focus().deleteRange({ from: slash.from, to });
        if (item.command === 'workspaceNew') { chain.run(); newWorkspace(); return; }
        if (item.command === 'noteMap') { chain.run(); insertMap(); return; }
        if (item.command === 'linkPicker') { chain.run(); hooks.linkPicker(); return; }
        COMMANDS[item.command](chain).run();
    }

    /** Enquanto o menu está aberto, as setas, Enter e Esc são dele */
    function slashKey(event) {
        if (!slash.open || slash.view !== 'blocks') return false;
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
        let top = side === 'above' ? coords.top - node.offsetHeight - 8 : coords.bottom + 6;
        // Embaixo não cabe: abre para cima do texto
        if (side === 'below' && top + node.offsetHeight > window.innerHeight - 8) top = Math.max(8, coords.top - node.offsetHeight - 6);
        node.style.left = `${left + window.scrollX}px`;
        node.style.top = `${Math.max(8, top) + window.scrollY}px`;
    }

    /* ---------- Ciclo de vida ---------- */

    /**
     * Cria o editor com o Markdown do documento.
     * @param {string} markdown
     * @param {(markdown: string) => void} changed chamado a cada edição
     * @param {{ openNode, currentId, linkPicker }} [pageHooks] o que o bloco de mapa e o "/vincular" pedem à página
     */
    async function mount(markdown, changed, pageHooks = {}) {
        const { core, starter, markdown: md, list, table, extensions } = await loadTipTap();
        const WorkspaceNode = workspaceNode(core);
        const MapNode = mapNode(core);
        destroy();
        onChange = changed;
        hooks = { ...hooks, ...pageHooks };
        editor = new core.Editor({
            element: el.host,
            extensions: [
                // O StarterKit já traz o TrailingNode: sempre um parágrafo no fim, para o documento
                // que termina num bloco (mapa, quadro) não prender o cursor nele.
                // Sublinhado não existe no Markdown: fica de fora para o texto voltar igual
                starter.default.configure({ underline: false, link: { openOnClick: false, autolink: true, isAllowedUri: (url) => SAFE_HREF.test(url) } }),
                md.Markdown,
                list.TaskList,
                list.TaskItem.configure({ nested: true }),
                table.TableKit.configure({ table: { resizable: false } }),
                WorkspaceNode,
                MapNode,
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
            if (slash.view === 'bring') return;
            const item = e.target.closest('.doc-slash-item');
            if (!item) return;
            e.preventDefault();
            applySlash(Number(item.dataset.index));
        });
        el.slash.addEventListener('click', (e) => {
            if (slash.view !== 'bring') return;
            if (e.target.closest('[data-bring="back"]')) leaveBring();
            const board = e.target.closest('.doc-bring-board');
            if (board) bring(board.dataset.code);
        });
        el.slash.addEventListener('submit', (e) => {
            e.preventDefault();
            bring(el.slash.querySelector('.doc-bring-input').value);
        });
        el.slash.addEventListener('keydown', (e) => {
            if (slash.view === 'bring' && e.key === 'Escape') { e.preventDefault(); leaveBring(); }
        });
        el.slash.addEventListener('focusout', () => setTimeout(() => {
            // Saiu da lista de quadros para fora do menu e do editor: fecha
            if (slash.view === 'bring' && !el.slash.contains(document.activeElement) && !editor?.isFocused) closeSlash();
        }, 120));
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
