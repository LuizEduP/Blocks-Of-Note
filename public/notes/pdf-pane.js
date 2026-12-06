// ============================================
// notes/pdf-pane.js — PDF ao lado da nota
// Um PDF por nota, guardado neste aparelho (shared/pdf-store.js).
// "Citar página" escreve [p. 12](#page:12) na nota; no modo leitura,
// clicar nesse link leva o PDF de volta à página.
// O leitor (pdf.js) só é baixado quando um PDF é aberto.
// ============================================

const PdfPane = (() => {
    'use strict';

    const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs';
    const WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
    const PAGE_HREF = '#page:';

    const el = {
        content: document.querySelector('#note-modal .modal-content'),
        title: document.getElementById('note-title-input'),
        button: document.getElementById('btn-pdf'),
        file: document.getElementById('pdf-file'),
        pane: document.getElementById('pdf-pane'),
        name: document.getElementById('pdf-name'),
        prev: document.getElementById('pdf-prev'),
        next: document.getElementById('pdf-next'),
        pageInput: document.getElementById('pdf-page'),
        total: document.getElementById('pdf-total'),
        cite: document.getElementById('pdf-cite'),
        remove: document.getElementById('pdf-remove'),
        hide: document.getElementById('pdf-hide'),
        stage: document.getElementById('pdf-stage'),
        canvas: document.getElementById('pdf-canvas'),
        status: document.getElementById('pdf-status'),
    };

    const state = {
        noteId: null,
        record: null,     // { noteId, name, size, blob, page } do PdfStore
        doc: null,        // documento aberto pelo pdf.js
        page: 1,
        visible: false,
        renderTask: null,
        // Muda a cada nota aberta: o que chegar atrasado de outra nota é ignorado
        token: 0,
    };

    let pdfjs = null;

    async function loadPdfJs() {
        if (!pdfjs) {
            pdfjs = await import(PDFJS_URL);
            pdfjs.GlobalWorkerOptions.workerSrc = WORKER_URL;
        }
        return pdfjs;
    }

    function setStatus(text) {
        el.status.textContent = text;
        el.status.hidden = !text;
    }

    function updateButton() {
        const has = Boolean(state.record);
        el.button.setAttribute('aria-pressed', String(state.visible));
        el.button.classList.toggle('has-pdf', has);
        el.button.title = !has ? 'Abrir um PDF ao lado da nota (fica só neste aparelho)' : state.visible ? 'Esconder o PDF' : `Mostrar ${state.record.name}`;
        el.button.setAttribute('aria-label', el.button.title);
    }

    /* ---------- Documento e páginas ---------- */

    function closeDoc() {
        state.renderTask?.cancel();
        state.renderTask = null;
        state.doc?.destroy();
        state.doc = null;
    }

    async function openDoc() {
        if (state.doc) return true;
        const token = state.token;
        setStatus('Abrindo o PDF…');
        let lib;
        try {
            lib = await loadPdfJs();
        } catch (err) {
            console.error('pdf.js não carregou:', err);
            if (token === state.token) setStatus('Não deu para carregar o leitor de PDF. Confira a internet e abra de novo');
            return false;
        }
        try {
            const data = new Uint8Array(await state.record.blob.arrayBuffer());
            // isEvalSupported: false fecha a porta para um PDF rodar código (CVE-2024-4367)
            const doc = await lib.getDocument({ data, isEvalSupported: false }).promise;
            if (token !== state.token) { doc.destroy(); return false; }
            state.doc = doc;
            el.total.textContent = `/ ${doc.numPages}`;
            el.pageInput.max = String(doc.numPages);
            setStatus('');
            return true;
        } catch (err) {
            console.error('PDF não abriu:', err);
            if (token === state.token) setStatus('Não deu para abrir este PDF. Tire e anexe de novo');
            return false;
        }
    }

    /** Desenha a página na largura do painel, nítida em tela de alta densidade */
    async function renderPage(number) {
        if (!state.doc) return;
        const token = state.token;
        const page = Math.min(Math.max(Math.round(number) || 1, 1), state.doc.numPages);
        state.page = page;
        el.pageInput.value = String(page);

        const pdfPage = await state.doc.getPage(page);
        if (token !== state.token) return;
        state.renderTask?.cancel();

        const width = el.stage.clientWidth;
        const ratio = window.devicePixelRatio || 1;
        const scale = width / pdfPage.getViewport({ scale: 1 }).width;
        const viewport = pdfPage.getViewport({ scale: scale * ratio });
        el.canvas.width = Math.floor(viewport.width);
        el.canvas.height = Math.floor(viewport.height);
        el.canvas.style.width = `${width}px`;
        el.canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
        el.stage.scrollTop = 0;

        const task = pdfPage.render({ canvasContext: el.canvas.getContext('2d'), viewport });
        state.renderTask = task;
        try {
            await task.promise;
        } catch (err) {
            if (err?.name === 'RenderingCancelledException') return;
            console.error('Página não desenhou:', err);
            setStatus('Não deu para mostrar esta página');
            return;
        }
        el.pane.dataset.page = String(page);
        PdfStore.setPage(state.noteId, page).catch(err => console.error('Página do PDF não foi lembrada:', err));
    }

    /** Rubber band past the edge: antes da primeira ou depois da última, a página resiste e volta */
    function step(delta) {
        if (!state.doc) return;
        const target = state.page + delta;
        if (target < 1 || target > state.doc.numPages) {
            el.canvas.style.setProperty('--ui-rubber', delta > 0 ? '-10px' : '10px');
            el.canvas.classList.remove('ui-rubber');
            void el.canvas.offsetWidth;
            el.canvas.classList.add('ui-rubber');
            return;
        }
        renderPage(target);
    }

    /* ---------- Painel ---------- */

    async function show(page = state.record?.page || 1) {
        if (!state.record) return;
        state.visible = true;
        el.name.textContent = state.record.name;
        el.name.title = state.record.name;
        el.pane.hidden = false;
        el.content.classList.add('has-pdf');
        updateButton();
        // Reveal with masks: o painel se abre da esquerda
        el.pane.classList.remove('is-revealing');
        void el.pane.offsetWidth;
        el.pane.classList.add('is-revealing');
        if (await openDoc()) await renderPage(page);
    }

    function hide() {
        state.visible = false;
        el.pane.hidden = true;
        el.content.classList.remove('has-pdf');
        updateButton();
    }

    function toggle() {
        if (!state.record) { el.file.click(); return; }
        if (state.visible) { hide(); el.button.focus(); }
        else show();
    }

    /** A nota abriu: se ela tem PDF neste aparelho, ele já aparece ao lado */
    async function attach(noteId) {
        detach();
        state.noteId = noteId;
        const token = state.token;
        let record;
        try {
            record = await PdfStore.get(noteId);
        } catch (err) {
            console.error('IndexedDB indisponível:', err);
            return;
        }
        if (token !== state.token || !record) return;
        state.record = record;
        show();
    }

    /** A nota fechou: solta o documento da memória */
    function detach() {
        state.token++;
        closeDoc();
        state.noteId = null;
        state.record = null;
        setStatus('');
        hide();
    }

    /** O nome do arquivo vira o título de uma nota ainda sem título */
    function titleFromFile(name) {
        if (el.title.value.trim()) return;
        el.title.value = name.replace(/\.pdf$/i, '').trim().slice(0, 200);
        el.title.dispatchEvent(new Event('input'));
    }

    async function onFileChosen() {
        const file = el.file.files[0];
        el.file.value = '';
        if (!file || !state.noteId) return;
        const token = state.token;
        let result;
        try {
            result = await PdfStore.save(state.noteId, file);
        } catch (err) {
            console.error('PDF não foi guardado:', err);
            Toast.show('Não deu para guardar o PDF neste aparelho (pode faltar espaço)', { type: 'error', duration: 4000 });
            return;
        }
        if (result.error) {
            Toast.show(result.error, { type: 'error', duration: 3000 });
            return;
        }
        if (token !== state.token) return;
        closeDoc();
        state.record = result.record;
        titleFromFile(file.name);
        Utils.pulse(el.button);
        show(1);
    }

    async function removePdf() {
        if (!state.record) return;
        if (!confirm(`Tirar "${state.record.name}" desta nota? O PDF sai deste aparelho; as citações [p. N] continuam no texto.`)) return;
        try {
            await PdfStore.remove(state.noteId);
        } catch (err) {
            console.error('PDF não foi tirado:', err);
            Toast.show('Não deu para tirar o PDF. Tente de novo', { type: 'error', duration: 3000 });
            return;
        }
        closeDoc();
        state.record = null;
        hide();
        el.button.focus();
        Toast.show('PDF tirado da nota', { type: 'success', duration: 2000 });
    }

    /* ---------- Usados pela página de Notas ---------- */

    /** Link [p. N](#page:N) clicado no modo leitura */
    async function goTo(page) {
        if (!state.record) {
            Toast.show(`O PDF desta nota não está neste aparelho. Anexe o PDF para ir à página ${page}`, { type: 'info', duration: 4000 });
            return;
        }
        if (!state.visible) await show(page);
        else await renderPage(page);
        Utils.pulse(el.canvas);
    }

    /** A nota foi apagada: o PDF dela sai do aparelho também */
    function forget(noteId) {
        PdfStore.remove(noteId).catch(err => console.error('PDF da nota apagada ficou no aparelho:', err));
    }

    function cite() {
        if (!state.doc) return;
        NotesApp.insertText(`[p. ${state.page}](${PAGE_HREF}${state.page})`);
        Utils.pulse(el.cite);
    }

    function init() {
        el.button.addEventListener('click', toggle);
        el.file.addEventListener('change', onFileChosen);
        el.prev.addEventListener('click', () => step(-1));
        el.next.addEventListener('click', () => step(1));
        el.pageInput.addEventListener('change', () => renderPage(Number(el.pageInput.value)));
        el.cite.addEventListener('click', cite);
        el.remove.addEventListener('click', removePdf);
        el.hide.addEventListener('click', () => { hide(); el.button.focus(); });
        // Setas e Page Up/Down trocam a página quando o foco está no PDF
        el.stage.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
            if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
        });
        let resizeTimer = null;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => { if (state.visible && state.doc) renderPage(state.page); }, 150);
        });
    }

    return { PAGE_HREF, init, attach, detach, forget, goTo };
})();

document.addEventListener('DOMContentLoaded', () => PdfPane.init());
