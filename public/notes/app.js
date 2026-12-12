// ============================================
// notes/app.js — Notes Application
// Grade de fichas com editor que abre a partir da ficha
// Data Layer: shared/notes-storage-supabase.js
// ============================================

const NotesApp = (() => {
    const LIMITS = {
        TITLE_MAX: 200,
        CONTENT_MAX: 50000,
    };

    const ICONS = {
        note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/>',
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    };

    // Quantas tags a ficha mostra antes de resumir em "+N"
    const CARD_TAGS_MAX = 3;

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    const state = {
        currentNoteId: null,
        isRemovingMode: false,
        mode: 'write',           // 'write' (Markdown) | 'read' (renderizado)
        opened: { title: '', content: '' },  // como a nota estava ao abrir (para "Desfazer alterações")
        saved: { title: '', content: '' },   // o que já está gravado
        linkTitle: '',           // título para o qual os [[links]] das outras notas apontam
        saveTimer: null,
        editSession: null,       // marca desta abertura: as gravações dela viram uma versão só no histórico
        suggest: null,           // { kind: 'link'|'tag', items, index, start, query } enquanto a lista de [[ ou # está aberta
        tag: null,               // tag escolhida para filtrar a grade (minúsculas, sem #)
        tagBarKey: '',           // tags e contagens desenhadas na barra, para não redesenhar à toa
    };

    // Salva sozinho este tempo depois da última tecla
    const AUTOSAVE_DELAY = 700;

    const elements = {
        grid: document.getElementById('notes-grid'),
        btnCreate: document.getElementById('btn-create'),
        btnRemove: document.getElementById('btn-remove'),
        btnRemoveLabel: document.querySelector('.np-remove-label'),
        removeHint: document.getElementById('remove-hint'),
        btnExport: document.getElementById('btn-export'),
        searchInput: document.getElementById('notes-search-input'),
        tagBar: document.getElementById('notes-tags'),
        stats: document.getElementById('notes-stats'),
        modal: document.getElementById('note-modal'),
        modalContent: document.querySelector('#note-modal .modal-content'),
        titleInput: document.getElementById('note-title-input'),
        noteText: document.getElementById('note-text'),
        dateDisplay: document.getElementById('note-date-display'),
        charCount: document.getElementById('note-char-count'),
        noteView: document.getElementById('note-view'),
        btnMode: document.getElementById('btn-mode'),
        btnModeLabel: document.getElementById('btn-mode-label'),
        saveStatus: document.getElementById('note-save-status'),
        suggest: document.getElementById('link-suggest'),
        btnSave: document.getElementById('btn-save'),
        btnUndo: document.getElementById('btn-cancel'),
        btnModalClose: document.getElementById('btn-modal-close'),
    };

    const { getNotes, createNote, updateNote, deleteNoteById, getNoteById } = NotesStorage;

    let linkPanel = null;   // área "Vínculos" do editor (shared/link-panel.js)

    // ==========================================
    // UI LAYER
    // ==========================================

    function renderCard(note) {
        const card = document.createElement('div');
        card.className = 'note-card' + (note.content ? '' : ' is-empty');
        card.dataset.id = note.id;
        card.setAttribute('role', 'listitem');
        card.tabIndex = 0;

        const title = note.title || 'Sem título';
        // A ficha mostra o texto sem a marcação do Markdown
        const preview = Markdown.plainText(note.content) || 'Nota vazia';
        const tags = Markdown.tags(note.content);
        const tagsHtml = tags.length
            ? `<div class="note-card-tags">${tags.slice(0, CARD_TAGS_MAX).map(t => `<span class="note-card-tag">#${Utils.escapeHtml(t)}</span>`).join('')}${tags.length > CARD_TAGS_MAX ? `<span class="note-card-tag is-more">+${tags.length - CARD_TAGS_MAX}</span>` : ''}</div>`
            : '';

        card.innerHTML = `
            <div class="note-card-title">${Utils.escapeHtml(title)}</div>
            <div class="note-card-preview">${Utils.escapeHtml(preview.substring(0, 180))}</div>
            ${tagsHtml}
            <div class="note-card-date">${Utils.formatDate(note.createdAt)}</div>
            <span class="note-card-del">${icon('trash')}</span>
        `;

        const activate = () => {
            if (state.isRemovingMode) handleDelete(note.id, card);
            else openEditor(note.id);
        };
        card.addEventListener('click', activate);
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
        });

        return card;
    }

    function renderEmpty(isSearch) {
        elements.grid.innerHTML = isSearch
            ? `<div class="empty-notes">
                    <div class="empty-notes-icon">${icon('search')}</div>
                    <p class="empty-notes-title">Nenhuma nota com esse termo</p>
                    <p class="empty-notes-desc">Busque por outra palavra do título ou do texto</p>
               </div>`
            : `<div class="empty-notes">
                    <div class="empty-notes-icon">${icon('note')}</div>
                    <p class="empty-notes-title">Nenhuma nota ainda</p>
                    <p class="empty-notes-desc">Ideias, listas, resumos e lembretes ficam aqui</p>
                    <button class="ui-btn ui-btn--primary" onclick="NotesApp.createAndRender()">Criar primeira nota</button>
               </div>`;
    }

    function render(notes, isSearch = false) {
        elements.grid.innerHTML = '';
        const total = getNotes().length;
        elements.stats.textContent = `${total} nota${total !== 1 ? 's' : ''}`;

        if (notes.length === 0) {
            renderEmpty(isSearch);
            return;
        }
        notes.forEach(note => elements.grid.appendChild(renderCard(note)));
    }

    /** Quantas notas usam cada tag: [tag, quantidade], das mais usadas para as menos */
    function tagCounts(notes) {
        const counts = new Map();
        notes.forEach(n => Markdown.tags(n.content).forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
        return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
    }

    /**
     * Barra de tags acima da grade. Só redesenha quando as tags mudam;
     * trocar o filtro só marca o botão, para a contagem virar × com transição.
     */
    function renderTagBar(notes) {
        const counts = tagCounts(notes);
        // A tag do filtro sumiu (a última nota com ela foi apagada ou editada): volta a mostrar tudo
        if (state.tag && !counts.some(([t]) => t === state.tag)) state.tag = null;

        const bar = elements.tagBar;
        const key = counts.map(([t, n]) => `${t}:${n}`).join('|');
        if (key !== state.tagBarKey) {
            state.tagBarKey = key;
            bar.hidden = counts.length === 0;
            bar.innerHTML = counts.map(([tag, n]) => `
                <button class="np-tag" data-tag="${Utils.escapeHtml(tag)}" title="Mostrar só as notas com #${Utils.escapeHtml(tag)}">
                    <span class="np-tag-name">#${Utils.escapeHtml(tag)}</span>
                    <span class="ui-swap">
                        <span class="np-tag-count ui-mono ui-swap-a">${n}</span>
                        <span class="ui-swap-b">${icon('x')}</span>
                    </span>
                </button>`).join('');
        }
        bar.querySelectorAll('.np-tag').forEach(btn => {
            const on = btn.dataset.tag === state.tag;
            btn.setAttribute('aria-pressed', String(on));
            btn.classList.toggle('is-swapped', on);
        });
    }

    /** Filtra a grade por uma tag (null mostra todas) */
    function setTag(tag) {
        state.tag = tag;
        handleSearch();
        if (tag) Utils.pulse(elements.tagBar.querySelector('.np-tag[aria-pressed="true"]'));
    }

    /** Clique numa #tag dentro da nota: fecha a nota e mostra as outras com a mesma tag */
    function showTag(tag) {
        state.tag = tag;
        closeEditor();
        Utils.pulse(elements.tagBar.querySelector('.np-tag[aria-pressed="true"]'));
    }

    function findCard(id) {
        return elements.grid.querySelector(`.note-card[data-id="${CSS.escape(String(id))}"]`);
    }

    function updateCharCount() {
        elements.charCount.textContent = Markdown.readingLabel(elements.noteText.value);
    }

    /* ---------- Prévia do [[link]] ao passar o mouse ---------- */

    const PREVIEW_DELAY = 250;   // Doherty: aparece rápido, mas não pisca ao só passar por cima
    const preview = { el: null, timer: null };

    function showPreview(link) {
        const note = findNoteByTitle(decodeURIComponent(link.getAttribute('href').slice(Markdown.NOTE_HREF.length)));
        if (!note) return;
        if (!preview.el) {
            preview.el = Object.assign(document.createElement('div'), { className: 'link-preview', role: 'tooltip' });
            document.body.appendChild(preview.el);
        }
        const text = Markdown.plainText(note.content).replace(/\s+/g, ' ').trim();
        preview.el.innerHTML = `<p class="link-preview-title">${Utils.escapeHtml(note.title || 'Sem título')}</p>
            <p class="link-preview-text">${Utils.escapeHtml(text.length > 220 ? `${text.slice(0, 219)}…` : text) || 'Nota vazia'}</p>`;
        preview.el.hidden = false;
        const r = link.getBoundingClientRect();
        const left = Math.max(8, Math.min(r.left, window.innerWidth - preview.el.offsetWidth - 8));
        const below = r.bottom + 8 + preview.el.offsetHeight < window.innerHeight;
        preview.el.style.left = `${left + window.scrollX}px`;
        preview.el.style.top = `${(below ? r.bottom + 8 : r.top - preview.el.offsetHeight - 8) + window.scrollY}px`;
        preview.el.classList.remove('ui-reveal');
        void preview.el.offsetWidth;
        preview.el.classList.add('ui-reveal');
    }

    function hidePreview() {
        clearTimeout(preview.timer);
        if (preview.el) preview.el.hidden = true;
    }

    function bindPreview() {
        const target = (e) => e.target.closest?.('a.wikilink:not(.is-missing)');
        elements.noteView.addEventListener('mouseover', (e) => {
            const link = target(e);
            if (!link) return;
            clearTimeout(preview.timer);
            preview.timer = setTimeout(() => showPreview(link), PREVIEW_DELAY);
        });
        elements.noteView.addEventListener('mouseout', (e) => { if (target(e)) hidePreview(); });
        elements.noteView.addEventListener('focusin', (e) => { const link = target(e); if (link) showPreview(link); });
        elements.noteView.addEventListener('focusout', hidePreview);
        elements.noteView.addEventListener('scroll', hidePreview);
    }

    // ==========================================
    // SALVAR SOZINHO
    // ==========================================

    function currentFields() {
        return { title: elements.titleInput.value, content: elements.noteText.value };
    }

    /** 'pending' enquanto espera a pausa na digitação, 'saved' depois de gravar, 'error' se não deu */
    function setSaveStatus(kind, text) {
        const el = elements.saveStatus;
        el.dataset.state = kind;
        el.textContent = text;
    }

    function updateUndo() {
        const { title, content } = currentFields();
        elements.btnUndo.hidden = title === state.opened.title && content === state.opened.content;
    }

    /** Grava agora o que está no editor, se mudou desde a última gravação */
    function flushSave() {
        clearTimeout(state.saveTimer);
        state.saveTimer = null;
        if (!state.currentNoteId) return true;

        const { title, content } = currentFields();
        if (title === state.saved.title && content === state.saved.content) return true;
        if (!validateNote(title, content)) {
            setSaveStatus('error', 'Não foi possível salvar');
            return false;
        }

        updateNote(state.currentNoteId, { title, content });
        state.saved = { title, content };
        VersionHistory.record({ kind: 'note', id: state.currentNoteId }, { title, content }, state.editSession);
        const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setSaveStatus('saved', `Salvo às ${time}`);
        Utils.pulse(elements.saveStatus);
        return true;
    }

    /** Chamado a cada mudança: mostra "Salvando" e grava depois de uma pausa */
    function scheduleSave() {
        updateUndo();
        const { title, content } = currentFields();
        if (title === state.saved.title && content === state.saved.content) return;
        setSaveStatus('pending', 'Salvando');
        clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(flushSave, AUTOSAVE_DELAY);
    }

    /**
     * O título ficou definido (saiu do campo, fechou a nota, seguiu um link):
     * os [[links]] das outras notas passam a apontar para ele.
     * Não roda a cada letra para não reescrever as outras notas enquanto se digita.
     */
    function settleTitle() {
        const title = elements.titleInput.value.trim();
        if (!state.currentNoteId || !title) return 0;
        const relinked = propagateRename(state.linkTitle, title, state.currentNoteId);
        state.linkTitle = title;
        if (relinked) {
            Toast.show(`Links atualizados em ${relinked} nota${relinked > 1 ? 's' : ''}`, { type: 'success', duration: 2500 });
        }
        return relinked;
    }

    function handleUndo() {
        elements.titleInput.value = state.opened.title;
        elements.noteText.value = state.opened.content;
        updateCharCount();
        flushSave();
        settleTitle();
        if (state.mode === 'read') renderView();
        updateUndo();
        setSaveStatus('saved', 'Alterações desfeitas');
    }

    // ==========================================
    // MARKDOWN: escrever e ler
    // ==========================================

    function findNoteByTitle(title) {
        const wanted = Markdown.normTitle(title);
        if (!wanted) return null;
        return getNotes().find(n => Markdown.normTitle(n.title) === wanted) || null;
    }

    /** Notas que apontam para `title` com [[...]], com a linha onde o link aparece */
    function backlinksFor(title, selfId) {
        const wanted = Markdown.normTitle(title);
        if (!wanted) return [];
        return getNotes()
            .filter(n => n.id !== selfId && Markdown.wikiLinks(n.content).includes(wanted))
            .map(n => {
                const line = (n.content || '').split('\n').find(l => Markdown.wikiLinks(l).includes(wanted)) || '';
                return { note: n, line: Markdown.plainText(line) };
            });
    }

    function renderBacklinks(view) {
        const title = elements.titleInput.value.trim();
        if (!title) return;
        const refs = backlinksFor(title, state.currentNoteId);
        // Sem [[menção]] nenhuma, a área Vínculos embaixo já diz como ligar
        if (!refs.length) return;

        const section = document.createElement('section');
        section.className = 'note-backlinks';
        section.innerHTML = `<h3 class="note-backlinks-title">Mencionada em ${refs.length} nota${refs.length > 1 ? 's' : ''}</h3>
               <ul class="note-backlinks-list">${refs.map(r => `
                   <li><button class="note-backlink" data-id="${Utils.escapeHtml(String(r.note.id))}">
                       <span class="note-backlink-name">${Utils.escapeHtml(r.note.title || 'Sem título')}</span>
                       <span class="note-backlink-line">${Utils.escapeHtml(r.line)}</span>
                   </button></li>`).join('')}
               </ul>`;

        section.querySelectorAll('.note-backlink').forEach(btn => {
            btn.addEventListener('click', () => goToNote(btn.dataset.id));
        });
        view.appendChild(section);
    }

    function renderView() {
        const source = elements.noteText.value;
        const view = elements.noteView;
        view.innerHTML = source.trim()
            ? Markdown.render(source)
            : '<p class="note-prose-empty">Nada escrito ainda. Aperte Ctrl E para escrever</p>';

        view.querySelectorAll('a[href]').forEach(a => {
            const href = a.getAttribute('href');
            if (href.startsWith(Markdown.TAG_HREF)) {
                const tag = decodeURIComponent(href.slice(Markdown.TAG_HREF.length));
                a.classList.add('note-tag');
                a.title = `Ver as notas com #${tag}`;
                a.addEventListener('click', (e) => { e.preventDefault(); showTag(tag); });
                return;
            }
            if (href.startsWith(PdfPane.PAGE_HREF)) {
                // [p. 12](#page:12), escrito pelo "Citar página": leva o PDF ao lado de volta à página
                const page = Number(href.slice(PdfPane.PAGE_HREF.length));
                a.classList.add('page-link');
                a.title = `Ir para a página ${page} do PDF`;
                a.addEventListener('click', (e) => { e.preventDefault(); PdfPane.goTo(page); });
                return;
            }
            if (href.startsWith(Markdown.NOTE_HREF)) {
                // [[Nota]]: abre a nota; se ainda não existe, fica tracejado e cria ao clicar (como no Obsidian)
                const target = decodeURIComponent(href.slice(Markdown.NOTE_HREF.length));
                const exists = Boolean(findNoteByTitle(target));
                a.classList.add('wikilink');
                a.classList.toggle('is-missing', !exists);
                a.title = exists ? `Abrir "${target}"` : `Criar a nota "${target}"`;
                a.addEventListener('click', (e) => { e.preventDefault(); followLink(target); });
                return;
            }
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
        });

        // Checkboxes de "- [ ]" viram clicáveis e mudam o texto da nota
        view.querySelectorAll('input[type="checkbox"]').forEach((box, index) => {
            box.disabled = false;
            box.setAttribute('aria-label', 'Marcar item');
            box.addEventListener('change', () => {
                elements.noteText.value = Markdown.toggleTask(elements.noteText.value, index);
                updateCharCount();
                scheduleSave();
                renderView();
                Utils.pulse(view.querySelectorAll('input[type="checkbox"]')[index]?.closest('li'));
            });
        });

        renderBacklinks(view);
    }

    // ==========================================
    // NAVEGAR ENTRE NOTAS LIGADAS
    // ==========================================

    /** Antes de trocar de nota pelo link, grava o que estava sendo editado */
    function saveCurrentQuietly() {
        flushSave();
        settleTitle();
    }

    function goToNote(id) {
        saveCurrentQuietly();
        handleSearch();
        openEditor(id);
    }

    function followLink(title) {
        saveCurrentQuietly();
        let note = findNoteByTitle(title);
        if (!note) {
            note = createNote();
            updateNote(note.id, { title: title.trim() });
            Toast.show(`Nota "${title.trim()}" criada`, { type: 'success', duration: 2000 });
        }
        handleSearch();
        openEditor(note.id);
    }

    /**
     * A nota mudou de título: atualiza os [[links]] das outras notas para não quebrarem.
     * @returns {number} Quantas notas foram atualizadas
     */
    function propagateRename(oldTitle, newTitle, selfId) {
        if (!oldTitle.trim() || !newTitle.trim()) return 0;
        if (Markdown.normTitle(oldTitle) === Markdown.normTitle(newTitle)) return 0;
        const old = Markdown.normTitle(oldTitle);
        let count = 0;
        getNotes().forEach(n => {
            if (n.id === selfId || !Markdown.wikiLinks(n.content).includes(old)) return;
            updateNote(n.id, { content: Markdown.renameLinks(n.content, oldTitle.trim(), newTitle.trim()) });
            count++;
        });
        return count;
    }

    // ==========================================
    // SUGESTÕES DEPOIS DE [[
    // ==========================================

    /** Posição do caractere `pos` dentro da textarea (espelho invisível com o mesmo estilo) */
    function caretCoords(textarea, pos) {
        const style = getComputedStyle(textarea);
        const mirror = document.createElement('div');
        ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
            'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
            'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'wordSpacing', 'tabSize']
            .forEach(prop => { mirror.style[prop] = style[prop]; });
        Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', top: '0', left: '-9999px' });
        mirror.textContent = textarea.value.slice(0, pos);
        const marker = document.createElement('span');
        marker.textContent = '​';
        mirror.appendChild(marker);
        document.body.appendChild(mirror);
        const coords = { top: marker.offsetTop + parseFloat(style.lineHeight), left: marker.offsetLeft };
        mirror.remove();
        return coords;
    }

    function closeSuggest() {
        state.suggest = null;
        elements.suggest.hidden = true;
    }

    function renderSuggest() {
        const { kind, items, index, query } = state.suggest;
        const box = elements.suggest;
        box.setAttribute('aria-label', kind === 'tag' ? 'Tags já usadas' : 'Notas para ligar');
        box.innerHTML = items.length
            ? items.map((item, i) => `<div class="link-suggest-item${i === index ? ' is-active' : ''}" role="option" aria-selected="${i === index}" data-index="${i}">${kind === 'tag' ? '#' : ''}${Utils.escapeHtml(item)}</div>`).join('')
            : `<div class="link-suggest-empty">${query ? `Nenhuma nota "${Utils.escapeHtml(query)}". Enter cria o link` : 'Nenhuma outra nota com título ainda'}</div>`;
        box.querySelectorAll('.link-suggest-item').forEach(item => {
            // mousedown + preventDefault: escolhe sem tirar o foco da textarea
            item.addEventListener('mousedown', (e) => { e.preventDefault(); pickSuggest(Number(item.dataset.index)); });
        });

        const ta = elements.noteText;
        const at = caretCoords(ta, state.suggest.start);
        box.hidden = false;
        box.style.top = `${ta.offsetTop + at.top - ta.scrollTop + 4}px`;
        box.style.left = `${ta.offsetLeft + Math.max(0, Math.min(at.left, ta.clientWidth - box.offsetWidth))}px`;
    }

    function updateSuggest() {
        const ta = elements.noteText;
        if (ta.selectionStart !== ta.selectionEnd) { closeSuggest(); return; }
        const link = Markdown.linkQueryAt(ta.value, ta.selectionStart);
        if (link) { suggestLinks(link); return; }
        const tag = Markdown.tagQueryAt(ta.value, ta.selectionStart);
        if (tag) suggestTags(tag);
        else closeSuggest();
    }

    /** Depois de #: as tags que as outras notas já usam, as mais usadas primeiro */
    function suggestTags(open) {
        const query = open.query.toLowerCase();
        const items = tagCounts(getNotes().filter(n => n.id !== state.currentNoteId))
            .map(([tag]) => tag)
            // A tag já digitada por inteiro não aparece: assim o Enter seguinte quebra a linha normalmente
            .filter(tag => tag !== query && tag.includes(query))
            .slice(0, 6);
        // Sem tag parecida (ou um "# " de título), não abre nada
        if (!items.length) { closeSuggest(); return; }
        state.suggest = { kind: 'tag', items, index: 0, start: open.start, query: open.query };
        renderSuggest();
    }

    /** Depois de [[: os títulos das outras notas */
    function suggestLinks(open) {
        const query = Markdown.normTitle(open.query);
        const seen = new Set();
        const items = getNotes()
            .filter(n => n.id !== state.currentNoteId)
            .map(n => (n.title || '').trim())
            .filter(title => {
                const key = Markdown.normTitle(title);
                if (!key || seen.has(key) || !key.includes(query)) return false;
                seen.add(key);
                return true;
            })
            .slice(0, 6);

        state.suggest = { kind: 'link', items, index: 0, start: open.start, query: open.query.trim() };
        renderSuggest();
    }

    function pickSuggest(index) {
        if (state.suggest.kind === 'tag') { pickTag(index); return; }
        const ta = elements.noteText;
        const { items, start, query } = state.suggest;
        const title = items[index] ?? query;
        if (!title) { closeSuggest(); return; }
        const caret = ta.selectionStart;
        // Se o ]] já estava digitado, não duplica
        const end = ta.value.slice(caret, caret + 2) === ']]' ? caret + 2 : caret;
        const value = ta.value.slice(0, start) + title + ']]' + ta.value.slice(end);
        replaceText(value, start + title.length + 2);
        closeSuggest();
    }

    /** Completa a #tag: troca a palavra inteira sob o cursor e deixa um espaço depois */
    function pickTag(index) {
        const ta = elements.noteText;
        const { items, start } = state.suggest;
        const tag = items[index];
        const caret = ta.selectionStart;
        const end = caret + ta.value.slice(caret).match(/^[\p{L}\p{N}_-]*/u)[0].length;
        const space = /^\s/.test(ta.value.slice(end)) ? '' : ' ';
        const value = ta.value.slice(0, start) + tag + space + ta.value.slice(end);
        replaceText(value, start + tag.length + 1);
        closeSuggest();
    }

    function setMode(mode) {
        state.mode = mode;
        const reading = mode === 'read';
        closeSuggest();
        if (reading) renderView();
        elements.noteText.hidden = reading;
        elements.noteView.hidden = !reading;
        elements.btnMode.setAttribute('aria-pressed', String(reading));
        // Crossfade com desfoque: livro (ler) ↔ lápis (escrever)
        elements.btnMode.classList.toggle('is-swapped', reading);
        elements.btnModeLabel.textContent = reading ? 'Escrever' : 'Ler';
        if (!reading) elements.noteText.focus();
    }

    function replaceText(value, selStart, selEnd = selStart) {
        elements.noteText.value = value;
        elements.noteText.setSelectionRange(selStart, selEnd);
        updateCharCount();
        scheduleSave();
    }

    /** Escreve `text` onde está o cursor, separado por espaço do que vem antes (o "Citar página" do PDF usa) */
    function insertText(text) {
        const { value, selectionStart: start, selectionEnd: end } = elements.noteText;
        const before = value.slice(0, start);
        const glue = before && !/\s$/.test(before) ? ' ' : '';
        replaceText(before + glue + text + value.slice(end), start + glue.length + text.length);
        if (state.mode === 'read') renderView();
        else elements.noteText.focus();
    }

    /** Atalhos do editor: Enter continua listas, Ctrl B/I/K formatam a seleção */
    function handleEditorKeys(e) {
        const ta = elements.noteText;
        const mod = e.ctrlKey || e.metaKey;

        // Lista de sugestões aberta: setas escolhem, Enter/Tab confirmam, Esc fecha só a lista
        if (state.suggest) {
            const total = state.suggest.items.length;
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && total) {
                e.preventDefault();
                const step = e.key === 'ArrowDown' ? 1 : -1;
                state.suggest.index = (state.suggest.index + step + total) % total;
                renderSuggest();
                return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                pickSuggest(state.suggest.index);
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeSuggest();
                return;
            }
        }

        if (e.key === 'Enter' && !mod && !e.shiftKey) {
            const next = Markdown.continueList(ta.value, ta.selectionStart, ta.selectionEnd);
            if (next) {
                e.preventDefault();
                replaceText(next.value, next.caret);
            }
            return;
        }

        const formats = { b: ['**', '**'], i: ['_', '_'], k: ['[', '](https://)'] };
        const format = mod && formats[e.key.toLowerCase()];
        if (format) {
            e.preventDefault();
            const out = Markdown.wrap(ta.value, ta.selectionStart, ta.selectionEnd, format[0], format[1]);
            replaceText(out.value, out.selStart, out.selEnd);
        }
    }

    // ==========================================
    // MODAL / EDITOR
    // ==========================================

    function getFocusableElements() {
        return [...elements.modal.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )].filter(el => !el.closest('[hidden]'));
    }

    function trapFocus(e) {
        if (e.key !== 'Tab') return;
        const focusable = getFocusableElements();
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    }

    /** Expand the same element: a folha do editor nasce na posição e no tamanho da ficha */
    function expandFromCard(id) {
        const content = elements.modalContent;
        const card = findCard(id);
        content.classList.remove('is-expanding');
        if (card) {
            const from = card.getBoundingClientRect();
            const to = content.getBoundingClientRect();
            content.style.setProperty('--dx', `${(from.left + from.width / 2) - (to.left + to.width / 2)}px`);
            content.style.setProperty('--dy', `${(from.top + from.height / 2) - (to.top + to.height / 2)}px`);
            content.style.setProperty('--s', Math.max(0.2, from.width / to.width).toFixed(3));
        }
        void content.offsetWidth;
        content.classList.add('is-expanding');
    }

    function openEditor(id) {
        state.currentNoteId = id;
        const note = getNoteById(id);

        elements.titleInput.value = note?.title || '';
        elements.noteText.value = note?.content || '';
        elements.dateDisplay.textContent = new Date(note?.createdAt || id).toLocaleDateString('pt-BR');
        state.opened = currentFields();
        state.saved = currentFields();
        // Como a nota estava ao abrir; o que for escrito agora vira outra versão
        state.editSession = VersionHistory.newSession();
        VersionHistory.record({ kind: 'note', id }, state.opened);
        state.linkTitle = elements.titleInput.value.trim();
        updateCharCount();
        updateUndo();
        setSaveStatus('saved', 'Salva sozinha enquanto você escreve');
        // Nota com conteúdo abre para ler; nota vazia abre para escrever
        setMode(elements.noteText.value.trim() ? 'read' : 'write');
        PdfPane.attach(id);
        linkPanel.show({ kind: 'note', id });
        endSaveTemplate();

        elements.modal.classList.add('modal-open');
        expandFromCard(id);
        document.addEventListener('keydown', trapFocus);
        setTimeout(() => elements.titleInput.focus(), 100);
    }

    /** Fechar grava. Nota que ficou sem título e sem texto não vira uma ficha vazia na grade */
    function closeEditor() {
        if (!state.currentNoteId) return;
        closeSuggest();
        const id = state.currentNoteId;
        // "- [ ] lista @amanhã" vira "@07/12": a data não anda quando a nota for editada outro dia
        elements.noteText.value = NoteTasks.fixDates(elements.noteText.value, Utils.toDateKey(new Date()));
        const saved = flushSave();
        settleTitle();

        const { title, content } = currentFields();
        const isEmpty = !title.trim() && !content.trim();
        if (isEmpty) {
            deleteNoteById(id, { trash: false });
            PdfPane.forget(id);
        }

        elements.modal.classList.remove('modal-open');
        hidePreview();
        PdfPane.detach();
        linkPanel.show(null);
        document.removeEventListener('keydown', trapFocus);
        state.currentNoteId = null;
        handleSearch();

        const card = findCard(id);
        if (card) {
            card.focus({ preventScroll: true });
            // Pulse to confirm na ficha que acabou de ser gravada
            if (saved && !isEmpty) Utils.pulse(card);
        }
    }

    // ==========================================
    // CONTROLLER
    // ==========================================

    function handleCreate() {
        setRemoving(false);
        // Sem aviso: se a nota ficar vazia, ela some ao fechar
        const note = createNote();
        // Sai do filtro de tag: a nota nova ainda não tem tag e sumiria da grade ao fechar
        state.tag = null;
        handleSearch();
        openEditor(note.id);
    }

    /** Nota nova já com o título e o texto do modelo, aberta para escrever */
    function createFromTemplate({ title, content }) {
        setRemoving(false);
        const note = createNote();
        updateNote(note.id, { title, content });
        state.tag = null;
        handleSearch();
        openEditor(note.id);
        setMode('write');
    }

    /* ---------- Salvar como modelo ---------- */

    function startSaveTemplate() {
        const input = document.getElementById('save-template-name');
        document.getElementById('btn-save-template').hidden = true;
        input.hidden = false;
        input.value = elements.titleInput.value.trim();
        input.focus();
        input.select();
    }

    function endSaveTemplate() {
        document.getElementById('save-template-name').hidden = true;
        document.getElementById('btn-save-template').hidden = false;
    }

    function saveTemplate(e) {
        e.preventDefault();
        const input = document.getElementById('save-template-name');
        const result = Templates.save({ name: input.value, content: elements.noteText.value });
        if (result.error) {
            Toast.show(result.error, { type: 'error', duration: 3000 });
            input.focus();
            return;
        }
        endSaveTemplate();
        const btn = document.getElementById('btn-save-template');
        Utils.pulse(btn);
        btn.focus();
        Toast.show(`Modelo "${result.template.name}" salvo. Está na setinha ao lado de Nova nota`, { type: 'success', duration: 3000 });
    }

    /** Volta a nota para uma versão do histórico; a de agora continua no histórico */
    function restoreVersion({ title, content }) {
        elements.titleInput.value = title;
        elements.noteText.value = content;
        state.editSession = VersionHistory.newSession();
        flushSave();
        updateCharCount();
        updateUndo();
        setMode(state.mode);
        Utils.pulse(elements.noteText.hidden ? elements.noteView : elements.noteText);
    }

    function createAndRender() {
        handleCreate();
    }

    function setRemoving(on) {
        state.isRemovingMode = on;
        elements.grid.classList.toggle('removing', on);
        elements.btnRemove.setAttribute('aria-pressed', String(on));
        elements.btnRemoveLabel.textContent = on ? 'Cancelar' : 'Remover';
        elements.removeHint.hidden = !on;
    }

    function handleRemoveToggle() {
        setRemoving(!state.isRemovingMode);
    }

    function handleDelete(id, cardElement) {
        deleteNoteById(id);
        PdfPane.forget(id);
        cardElement.classList.add('removing-animation');
        setTimeout(() => {
            handleSearch();
            Toast.show('Nota foi para a lixeira', { type: 'info', duration: 5000, action: { label: 'Desfazer', onClick: () => TrashView.restore('note', id) } });
        }, 260);
    }

    function validateNote(title, content) {
        if (title.length > LIMITS.TITLE_MAX) {
            Toast.show(`O título deve ter no máximo ${LIMITS.TITLE_MAX} caracteres`, { type: 'error', duration: 3000 });
            return false;
        }
        if (content.length > LIMITS.CONTENT_MAX) {
            Toast.show(`O conteúdo deve ter no máximo ${LIMITS.CONTENT_MAX} caracteres`, { type: 'error', duration: 3000 });
            return false;
        }
        return true;
    }


    function handleSearch() {
        const query = (elements.searchInput.value || '').toLowerCase().trim();

        const allNotes = getNotes();
        renderTagBar(allNotes);

        let notes = allNotes;
        if (state.tag) notes = notes.filter(n => Markdown.tags(n.content).includes(state.tag));
        if (query) {
            notes = notes.filter(n =>
                (n.title && n.title.toLowerCase().includes(query)) ||
                (n.content && n.content.toLowerCase().includes(query))
            );
        }

        render(notes, Boolean(query || state.tag));
        // Cartões novos ou apagados no texto mudam o número do botão Revisar
        ReviewSession.updateCount();

        const announce = document.getElementById('search-announce');
        if (announce) {
            const filter = [query && `"${query}"`, state.tag && `#${state.tag}`].filter(Boolean).join(' e ');
            announce.textContent = filter
                ? `${notes.length} nota${notes.length !== 1 ? 's' : ''} encontrada${notes.length !== 1 ? 's' : ''} para ${filter}`
                : `Mostrando todas as ${notes.length} nota${notes.length !== 1 ? 's' : ''}`;
        }
    }

    /* ---------- Arquivos .md ---------- */

    const filesMenu = document.getElementById('files-menu');
    // No body: a posição é a da página, sem depender de quem estiver em volta do botão
    document.body.appendChild(filesMenu);

    function toggleFilesMenu(open) {
        filesMenu.hidden = !open;
        elements.btnExport.setAttribute('aria-expanded', String(open));
        if (!open) return;
        const r = elements.btnExport.getBoundingClientRect();
        filesMenu.style.left = `${Math.max(8, r.left + window.scrollX)}px`;
        filesMenu.style.top = `${r.bottom + 6 + window.scrollY}px`;
        filesMenu.classList.remove('ui-reveal');
        void filesMenu.offsetWidth;
        filesMenu.classList.add('ui-reveal');
        filesMenu.querySelector('.tpl-item').focus();
    }

    /** Um .zip com as notas (Notas/) e os documentos (Documentos/) em Markdown */
    function handleExport() {
        const notes = getNotes();
        const docs = DocsStorage.getDocs();
        if (!notes.length && !docs.length) {
            Toast.show('Nenhuma nota ou documento para exportar', { type: 'info', duration: 2500 });
            return;
        }
        MdFiles.download(`commentarium-${Utils.toDateKey(new Date())}.zip`, MdFiles.zip(MdFiles.exportFiles(notes, docs)), 'application/zip');
        Utils.pulse(elements.btnExport);
        const parts = [notes.length && `${notes.length} nota${notes.length > 1 ? 's' : ''}`, docs.length && `${docs.length} documento${docs.length > 1 ? 's' : ''}`].filter(Boolean);
        Toast.show(`${parts.join(' e ')} em .md, num .zip`, { type: 'success', duration: 3000 });
    }

    /** Cada .md escolhido vira uma nota; os que não servem são avisados, os outros entram */
    async function handleImport(files) {
        const made = [];
        const problems = [];
        for (const file of files) {
            if (file.size > MdFiles.IMPORT_MAX_BYTES) { problems.push(`${file.name}: arquivo grande demais`); continue; }
            const result = MdFiles.fromFile(file.name, await file.text(), LIMITS.CONTENT_MAX);
            if (result.error) { problems.push(result.error); continue; }
            const note = createNote();
            updateNote(note.id, result);
            made.push(note.id);
        }
        state.tag = null;
        handleSearch();
        made.forEach(id => Utils.pulse(findCard(id)));
        if (made.length) Toast.show(`${made.length} nota${made.length > 1 ? 's' : ''} importada${made.length > 1 ? 's' : ''}`, { type: 'success', duration: 2500 });
        if (problems.length) Toast.show(problems.slice(0, 3).join(' · '), { type: 'error', duration: 5000 });
    }

    function handleOutsideClick(e) {
        if (state.isRemovingMode && !elements.grid.contains(e.target) && !elements.btnRemove.contains(e.target)) {
            setRemoving(false);
        }
    }

    function bindEvents() {
        elements.btnCreate.addEventListener('click', handleCreate);
        TemplateMenu.attach(document.getElementById('btn-templates'), createFromTemplate);
        document.getElementById('btn-history').addEventListener('click', () => {
            flushSave();
            HistoryView.open({ kind: 'note', id: state.currentNoteId }, restoreVersion);
        });
        document.getElementById('btn-save-template').addEventListener('click', startSaveTemplate);
        document.getElementById('save-template').addEventListener('submit', saveTemplate);
        document.getElementById('save-template-name').addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endSaveTemplate(); document.getElementById('btn-save-template').focus(); }
        });
        document.getElementById('save-template-name').addEventListener('blur', () => setTimeout(endSaveTemplate, 150));
        elements.btnRemove.addEventListener('click', handleRemoveToggle);
        elements.btnExport.addEventListener('click', () => toggleFilesMenu(filesMenu.hidden));
        filesMenu.addEventListener('click', (e) => {
            const item = e.target.closest('[data-files]');
            if (!item) return;
            toggleFilesMenu(false);
            if (item.dataset.files === 'export') handleExport();
            else document.getElementById('import-files').click();
        });
        filesMenu.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); toggleFilesMenu(false); elements.btnExport.focus(); }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const items = [...filesMenu.querySelectorAll('.tpl-item')];
                items[(items.indexOf(document.activeElement) + 1) % items.length].focus();
            }
        });
        document.addEventListener('mousedown', (e) => {
            if (!filesMenu.hidden && !filesMenu.contains(e.target) && !elements.btnExport.contains(e.target)) toggleFilesMenu(false);
        });
        document.getElementById('import-files').addEventListener('change', (e) => {
            handleImport([...e.target.files]);
            e.target.value = '';
        });
        // "Pronto" e o X só fecham: o que foi escrito já está salvo
        elements.btnSave.addEventListener('click', closeEditor);
        elements.btnModalClose.addEventListener('click', closeEditor);
        elements.btnUndo.addEventListener('click', handleUndo);
        elements.searchInput.addEventListener('input', handleSearch);
        // Clicar na tag filtra; clicar de novo na mesma (com o ×) volta a mostrar todas
        elements.tagBar.addEventListener('click', (e) => {
            const btn = e.target.closest('.np-tag');
            if (btn) setTag(btn.dataset.tag === state.tag ? null : btn.dataset.tag);
        });
        elements.noteText.addEventListener('input', () => { updateCharCount(); scheduleSave(); updateSuggest(); });
        elements.noteText.addEventListener('click', updateSuggest);
        elements.noteText.addEventListener('blur', closeSuggest);
        elements.titleInput.addEventListener('input', scheduleSave);
        elements.titleInput.addEventListener('blur', () => { flushSave(); settleTitle(); });

        // Fechar ou recarregar a aba no meio da pausa não perde a última frase
        window.addEventListener('beforeunload', flushSave);
        elements.noteText.addEventListener('keydown', handleEditorKeys);
        elements.btnMode.addEventListener('click', () => setMode(state.mode === 'read' ? 'write' : 'read'));
        document.addEventListener('click', handleOutsideClick);

        // Com o editor aberto: Ctrl+E alterna ler/escrever e Ctrl+S grava na hora, esteja o foco onde estiver
        document.addEventListener('keydown', (e) => {
            if (!(e.ctrlKey || e.metaKey) || !elements.modal.classList.contains('modal-open')) return;
            const key = e.key.toLowerCase();
            if (key === 'e') { e.preventDefault(); setMode(state.mode === 'read' ? 'write' : 'read'); }
            if (key === 's') {
                e.preventDefault();
                if (flushSave()) setSaveStatus('saved', `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
            }
        });

        // Outro aparelho mudou as notas (ou a lixeira devolveu uma): a grade se atualiza
        window.addEventListener('notes-synced', handleSearch);
        TrashView.bindButton(document.getElementById('btn-trash'));

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (elements.modal.classList.contains('modal-open')) closeEditor();
            else if (state.isRemovingMode) setRemoving(false);
        });
    }

    /** Abre uma nota a partir da busca (Ctrl+K), gravando antes a que estiver aberta */
    function openNote(id) {
        if (!getNoteById(id)) {
            Toast.show('Essa nota não existe mais', { type: 'error', duration: 2500 });
            return;
        }
        goToNote(id);
    }

    /** Abre a nota do dia, criando-a com as tarefas de hoje se ainda não existe */
    function openToday() {
        goToNote(DailyNote.ensure(Utils.toDateKey(new Date())));
    }

    /** ?open=<id> abre a nota; ?new=1 cria uma; ?today=1 abre a do dia; ?review=1 abre a revisão; ?map=1 abre o mapa; ?lixeira=1 abre a lixeira. Depois limpa o endereço */
    function handleUrlParams() {
        const params = new URLSearchParams(location.search);
        if (params.has('open')) openNote(params.get('open'));
        else if (params.has('new')) handleCreate();
        else if (params.has('today')) openToday();
        else if (params.has('review')) ReviewSession.open();
        else if (params.has('map')) NoteMap.open();
        else if (params.has('lixeira')) TrashView.open();
        if (['open', 'new', 'today', 'review', 'map', 'lixeira'].some(p => params.has(p))) history.replaceState(null, '', location.pathname);
    }

    /** Item ligado pela área Vínculos: nota abre aqui, documento na página dele */
    function openLinked(ref) {
        if (ref.kind === 'doc') {
            saveCurrentQuietly();
            location.href = `../docs/?doc=${encodeURIComponent(ref.id)}`;
            return;
        }
        const note = getNotes().find(n => String(n.id) === ref.id);
        if (note) goToNote(note.id);
    }

    function init() {
        linkPanel = LinkPanel.create(document.getElementById('note-links'), { open: openLinked });
        bindPreview();
        handleSearch();
        bindEvents();
        handleUrlParams();
    }

    return { init, createAndRender, openNote, openToday, insertText };
})();

document.addEventListener('DOMContentLoaded', () => NotesApp.init());
