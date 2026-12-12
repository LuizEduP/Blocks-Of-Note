/* ============================================
   trash-view.js — Janela da Lixeira (Notas e Documentos)
   Lista o que foi apagado nos últimos 30 dias, com Restaurar e Apagar de vez.
   Os dados ficam em shared/trash.js; precisa de NotesStorage e DocsStorage na página
   ============================================ */

const TrashView = (() => {
    'use strict';

    const ICONS = {
        note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
        doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
        close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    };
    const KIND_NAME = { note: 'Nota', doc: 'Documento' };

    let dialog = null;

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function build() {
        dialog = document.createElement('dialog');
        dialog.className = 'lib-dialog trash-dialog';
        dialog.setAttribute('aria-labelledby', 'trash-heading');
        dialog.innerHTML = `
            <header class="lib-dialog-head">
                <h2 id="trash-heading" class="lib-dialog-title">Lixeira</h2>
                <span class="lib-dialog-count ui-mono" id="trash-count"></span>
                <button type="button" class="ui-btn ui-btn--ghost ui-icon-btn" data-trash="close" aria-label="Fechar lixeira">${icon('close')}</button>
            </header>
            <ul class="trash-list" id="trash-list"></ul>
            <p class="trash-empty" id="trash-empty" hidden>A lixeira está vazia</p>
            <footer class="lib-dialog-foot">
                <span class="lib-dialog-hint">O que você apaga fica aqui ${Trash.KEEP_DAYS} dias, neste aparelho</span>
                <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm" data-trash="clear">Esvaziar</button>
            </footer>`;
        document.body.appendChild(dialog);
        dialog.addEventListener('click', onClick);
        // Clicar fora da caixa fecha
        dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) dialog.close(); });
        window.addEventListener('trash-changed', () => { if (dialog.open) render(); });
    }

    function render() {
        const entries = Trash.list();
        const now = Date.now();
        dialog.querySelector('#trash-count').textContent = entries.length ? String(entries.length) : '';
        dialog.querySelector('#trash-empty').hidden = entries.length > 0;
        dialog.querySelector('[data-trash="clear"]').hidden = entries.length === 0;
        dialog.querySelector('#trash-list').innerHTML = entries.map(e => {
            const days = Trash.daysLeft(e, now);
            const title = Utils.escapeHtml(e.item.title || 'Sem título');
            return `<li class="trash-item" data-kind="${e.kind}" data-id="${Utils.escapeHtml(String(e.item.id))}">
                <span class="trash-icon">${icon(e.kind)}</span>
                <span class="trash-text">
                    <span class="trash-title">${title}</span>
                    <span class="trash-meta">${KIND_NAME[e.kind]} · some em ${days} dia${days > 1 ? 's' : ''}</span>
                </span>
                <button type="button" class="ui-btn ui-btn--sm" data-trash="restore">Restaurar</button>
                <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn" data-trash="purge" aria-label="Apagar ${title} de vez" title="Apagar de vez">${icon('trash')}</button>
            </li>`;
        }).join('');
    }

    /** Devolve o item à página dele; o próprio storage avisa a página para redesenhar */
    function restore(kind, id) {
        const item = Trash.take(kind, id);
        if (!item) return;
        if (kind === 'note') NotesStorage.restoreNote(item);
        else DocsStorage.restoreDoc(item);
        Toast.show(`"${item.title || 'Sem título'}" voltou`, { type: 'success', duration: 2500 });
    }

    function onClick(e) {
        const btn = e.target.closest('[data-trash]');
        if (!btn) return;
        const action = btn.dataset.trash;
        if (action === 'close') { dialog.close(); return; }
        if (action === 'clear') {
            if (confirm('Esvaziar a lixeira? O que está nela some de vez.')) Trash.clear();
            return;
        }
        const row = btn.closest('.trash-item');
        const { kind, id } = row.dataset;
        if (action === 'restore') {
            // Pulse to confirm antes de a linha sair
            Utils.pulse(row);
            setTimeout(() => restore(kind, id), 200);
        } else if (action === 'purge' && confirm('Apagar de vez? Não dá para desfazer.')) {
            Trash.take(kind, id);
        }
    }

    function open() {
        if (!dialog) build();
        render();
        dialog.showModal();
        dialog.classList.remove('ui-reveal');
        void dialog.offsetWidth;
        dialog.classList.add('ui-reveal');
    }

    /** "Lixeira · 3" num botão da página; some quando não há nada */
    function bindButton(button) {
        const label = () => {
            const n = Trash.list().length;
            button.hidden = n === 0;
            button.querySelector('.lib-trash-count').textContent = String(n);
        };
        button.addEventListener('click', open);
        window.addEventListener('trash-changed', label);
        label();
    }

    return { open, restore, bindButton };
})();
