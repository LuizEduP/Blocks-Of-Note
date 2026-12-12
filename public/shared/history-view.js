/* ============================================
   history-view.js — Janela do histórico (Notas e Documentos)
   Lista as versões à esquerda e mostra a escolhida à direita, com Restaurar.
   Os dados ficam em shared/history.js
   ============================================ */

const HistoryView = (() => {
    'use strict';

    const CLOSE = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

    let dialog = null;
    let current = { versions: [], onRestore: null, picked: 0 };

    function build() {
        dialog = document.createElement('dialog');
        dialog.className = 'lib-dialog history-dialog';
        dialog.setAttribute('aria-labelledby', 'history-heading');
        dialog.innerHTML = `
            <header class="lib-dialog-head">
                <h2 id="history-heading" class="lib-dialog-title">Histórico</h2>
                <span class="lib-dialog-count ui-mono" id="history-count"></span>
                <button type="button" class="ui-btn ui-btn--ghost ui-icon-btn" data-history="close" aria-label="Fechar histórico">${CLOSE}</button>
            </header>
            <div class="history-body">
                <ol class="history-list" id="history-list" aria-label="Versões"></ol>
                <article class="history-preview note-prose doc-prose" id="history-preview" tabindex="0" aria-label="Prévia da versão"></article>
            </div>
            <p class="trash-empty" id="history-empty" hidden>Ainda não há versões. Elas aparecem conforme você edita</p>
            <footer class="lib-dialog-foot">
                <span class="lib-dialog-hint">Guardado neste aparelho, até ${VersionHistory.MAX_VERSIONS} versões</span>
                <button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-history="restore">Restaurar esta versão</button>
            </footer>`;
        document.body.appendChild(dialog);
        dialog.addEventListener('click', onClick);
        dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) dialog.close(); });
        dialog.querySelector('#history-list').addEventListener('keydown', onKey);
    }

    function when(iso) {
        const date = new Date(iso);
        const today = Utils.toDateKey(new Date()) === Utils.toDateKey(date);
        const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        return today ? `Hoje, ${time}` : `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${time}`;
    }

    function render() {
        const { versions, picked } = current;
        const empty = versions.length === 0;
        dialog.querySelector('#history-count').textContent = empty ? '' : String(versions.length);
        dialog.querySelector('#history-empty').hidden = !empty;
        dialog.querySelector('.history-body').hidden = empty;
        dialog.querySelector('[data-history="restore"]').hidden = empty || picked === 0;
        dialog.querySelector('#history-list').innerHTML = versions.map((v, i) => `
            <li><button type="button" class="history-item${i === picked ? ' is-picked' : ''}" data-index="${i}" aria-pressed="${i === picked}">
                <span class="history-when">${when(v.at)}</span>
                <span class="history-meta">${i === 0 ? 'Como está agora · ' : ''}${Utils.escapeHtml(Markdown.readingStats(v.content).words + ' palavras')}</span>
            </button></li>`).join('');
        const v = versions[picked];
        if (!v) return;
        const preview = dialog.querySelector('#history-preview');
        preview.innerHTML = `<h1>${Utils.escapeHtml(v.title || 'Sem título')}</h1>${Markdown.render(v.content)}`;
        // Reveal with masks: a prévia nova entra de cima para baixo
        preview.classList.remove('ui-reveal');
        void preview.offsetWidth;
        preview.classList.add('ui-reveal');
    }

    function pick(index) {
        current.picked = index;
        render();
        dialog.querySelector(`.history-item[data-index="${index}"]`)?.focus();
    }

    function onKey(e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const next = current.picked + (e.key === 'ArrowDown' ? 1 : -1);
        if (next >= 0 && next < current.versions.length) pick(next);
    }

    function onClick(e) {
        const btn = e.target.closest('[data-history], .history-item');
        if (!btn) return;
        if (btn.dataset.index) { pick(Number(btn.dataset.index)); return; }
        if (btn.dataset.history === 'close') { dialog.close(); return; }
        if (btn.dataset.history === 'restore') {
            const version = current.versions[current.picked];
            dialog.close();
            current.onRestore({ title: version.title, content: version.content });
            Toast.show(`Voltou para a versão de ${when(version.at).toLowerCase()}`, { type: 'success', duration: 3000 });
        }
    }

    /**
     * Abre o histórico de uma nota ou documento.
     * @param {{ kind: 'note'|'doc', id: string }} ref
     * @param {(snap: { title, content }) => void} onRestore a página troca o texto e grava
     */
    async function open(ref, onRestore) {
        if (!dialog) build();
        let versions;
        try {
            versions = await VersionHistory.list(ref);
        } catch (err) {
            console.error('O histórico não abriu:', err);
            Toast.show('Não deu para abrir o histórico neste navegador', { type: 'error', duration: 3500 });
            return;
        }
        current = { versions, onRestore, picked: 0 };
        render();
        dialog.showModal();
        dialog.classList.remove('ui-reveal');
        void dialog.offsetWidth;
        dialog.classList.add('ui-reveal');
        dialog.querySelector('.history-item')?.focus();
    }

    return { open };
})();
