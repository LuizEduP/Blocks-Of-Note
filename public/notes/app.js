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
    };

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    const state = {
        currentNoteId: null,
        isRemovingMode: false,
        mode: 'write',           // 'write' (Markdown) | 'read' (renderizado)
        original: { title: '', content: '' },
    };

    const elements = {
        grid: document.getElementById('notes-grid'),
        btnCreate: document.getElementById('btn-create'),
        btnRemove: document.getElementById('btn-remove'),
        btnRemoveLabel: document.querySelector('.np-remove-label'),
        removeHint: document.getElementById('remove-hint'),
        btnExport: document.getElementById('btn-export'),
        searchInput: document.getElementById('notes-search-input'),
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
        dirty: document.getElementById('note-dirty'),
        btnSave: document.getElementById('btn-save'),
        btnCancel: document.getElementById('btn-cancel'),
        btnModalClose: document.getElementById('btn-modal-close'),
    };

    const { getNotes, createNote, updateNote, deleteNoteById, getNoteById } = NotesStorage;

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

        card.innerHTML = `
            <div class="note-card-title">${Utils.escapeHtml(title)}</div>
            <div class="note-card-preview">${Utils.escapeHtml(preview.substring(0, 180))}</div>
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
                    <p class="empty-notes-desc">Anotações de aula, resumos e ideias ficam aqui</p>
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

    function loadAndRender() {
        render(getNotes());
    }

    function findCard(id) {
        return elements.grid.querySelector(`.note-card[data-id="${CSS.escape(String(id))}"]`);
    }

    function updateCharCount() {
        const n = elements.noteText.value.length;
        elements.charCount.textContent = `${n} caractere${n !== 1 ? 's' : ''}`;
    }

    function updateDirty() {
        const changed = elements.titleInput.value !== state.original.title
            || elements.noteText.value !== state.original.content;
        elements.dirty.hidden = !changed;
    }

    // ==========================================
    // MARKDOWN: escrever e ler
    // ==========================================

    function renderView() {
        const source = elements.noteText.value;
        const view = elements.noteView;
        view.innerHTML = source.trim()
            ? Markdown.render(source)
            : '<p class="note-prose-empty">Nada escrito ainda. Aperte Ctrl E para escrever</p>';

        view.querySelectorAll('a[href]').forEach(a => {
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
                updateDirty();
                renderView();
                Utils.pulse(view.querySelectorAll('input[type="checkbox"]')[index]?.closest('li'));
            });
        });
    }

    function setMode(mode) {
        state.mode = mode;
        const reading = mode === 'read';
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
        updateDirty();
    }

    /** Atalhos do editor: Enter continua listas, Ctrl B/I/K formatam a seleção */
    function handleEditorKeys(e) {
        const ta = elements.noteText;
        const mod = e.ctrlKey || e.metaKey;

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
        state.original = { title: elements.titleInput.value, content: elements.noteText.value };
        updateCharCount();
        updateDirty();
        // Nota com conteúdo abre para ler; nota vazia abre para escrever
        setMode(elements.noteText.value.trim() ? 'read' : 'write');

        elements.modal.classList.add('modal-open');
        expandFromCard(id);
        document.addEventListener('keydown', trapFocus);
        setTimeout(() => elements.titleInput.focus(), 100);
    }

    function closeEditor() {
        elements.modal.classList.remove('modal-open');
        document.removeEventListener('keydown', trapFocus);
        const card = findCard(state.currentNoteId);
        if (card) card.focus({ preventScroll: true });
        state.currentNoteId = null;
    }

    // ==========================================
    // CONTROLLER
    // ==========================================

    function handleCreate() {
        setRemoving(false);
        const note = createNote();
        loadAndRender();
        openEditor(note.id);
        Toast.show('Nova nota criada', { type: 'success', duration: 2000 });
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
        cardElement.classList.add('removing-animation');
        setTimeout(() => {
            loadAndRender();
            Toast.show('Nota excluída', { type: 'info', duration: 2000 });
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

    function handleSave() {
        const title = elements.titleInput.value;
        const content = elements.noteText.value;

        if (!validateNote(title, content)) return;

        const savedId = state.currentNoteId;
        elements.btnSave.classList.add('btn-loading');
        elements.btnSave.disabled = true;

        setTimeout(() => {
            const saved = updateNote(savedId, { title, content });
            closeEditor();
            loadAndRender();

            elements.btnSave.classList.remove('btn-loading');
            elements.btnSave.disabled = false;

            if (saved) {
                // Pulse to confirm na própria ficha que acabou de ser salva
                Utils.pulse(findCard(savedId));
                Toast.show('Nota salva', { type: 'success', duration: 2000 });
            } else {
                Toast.show('Erro ao salvar nota', { type: 'error', duration: 3000 });
            }
        }, 300);
    }

    function handleCancel() {
        closeEditor();
    }

    function handleSearch() {
        const query = (elements.searchInput.value || '').toLowerCase().trim();

        let notes = getNotes();
        if (query) {
            notes = notes.filter(n =>
                (n.title && n.title.toLowerCase().includes(query)) ||
                (n.content && n.content.toLowerCase().includes(query))
            );
        }

        render(notes, Boolean(query));

        const announce = document.getElementById('search-announce');
        if (announce) {
            announce.textContent = query
                ? `${notes.length} nota${notes.length !== 1 ? 's' : ''} encontrada${notes.length !== 1 ? 's' : ''} para "${query}"`
                : `Mostrando todas as ${notes.length} nota${notes.length !== 1 ? 's' : ''}`;
        }
    }

    function handleExport() {
        try {
            const notes = getNotes();
            if (notes.length === 0) {
                Toast.show('Nenhuma nota para exportar', { type: 'info', duration: 2500 });
                return;
            }

            const data = JSON.stringify(notes, null, 2);
            const blob = new Blob([data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `commentarium-export-${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            Utils.pulse(elements.btnExport);
            Toast.show(`${notes.length} nota(s) exportada(s)`, { type: 'success', duration: 2500 });
        } catch (e) {
            console.error('Erro ao exportar notas:', e);
            Toast.show('Erro ao exportar notas', { type: 'error', duration: 3000 });
        }
    }

    function handleOutsideClick(e) {
        if (state.isRemovingMode && !elements.grid.contains(e.target) && !elements.btnRemove.contains(e.target)) {
            setRemoving(false);
        }
    }

    function bindEvents() {
        elements.btnCreate.addEventListener('click', handleCreate);
        elements.btnRemove.addEventListener('click', handleRemoveToggle);
        elements.btnExport.addEventListener('click', handleExport);
        elements.btnSave.addEventListener('click', handleSave);
        elements.btnCancel.addEventListener('click', handleCancel);
        elements.btnModalClose.addEventListener('click', handleCancel);
        elements.searchInput.addEventListener('input', handleSearch);
        elements.noteText.addEventListener('input', () => { updateCharCount(); updateDirty(); });
        elements.titleInput.addEventListener('input', updateDirty);
        elements.noteText.addEventListener('keydown', handleEditorKeys);
        elements.btnMode.addEventListener('click', () => setMode(state.mode === 'read' ? 'write' : 'read'));
        document.addEventListener('click', handleOutsideClick);

        // Com o editor aberto: Ctrl+E alterna ler/escrever e Ctrl+S salva, esteja o foco onde estiver
        document.addEventListener('keydown', (e) => {
            if (!(e.ctrlKey || e.metaKey) || !elements.modal.classList.contains('modal-open')) return;
            const key = e.key.toLowerCase();
            if (key === 'e') { e.preventDefault(); setMode(state.mode === 'read' ? 'write' : 'read'); }
            if (key === 's') { e.preventDefault(); handleSave(); }
        });

        // Outro aparelho mudou as notas: a sincronização trouxe e a grade se atualiza
        window.addEventListener('notes-synced', handleSearch);

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (elements.modal.classList.contains('modal-open')) closeEditor();
            else if (state.isRemovingMode) setRemoving(false);
        });
    }

    function init() {
        loadAndRender();
        bindEvents();
    }

    return { init, createAndRender };
})();

document.addEventListener('DOMContentLoaded', () => NotesApp.init());
