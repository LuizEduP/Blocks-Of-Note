// ============================================
// docs/app.js — Página de Documentos
// Biblioteca na lateral, um documento aberto por vez, salvar sozinho.
// O editor fica em docs/editor.js; as regras em shared/documents.js
// ============================================

const DocsApp = (() => {
    'use strict';

    const SAVE_DELAY = 700;
    const mobile = window.matchMedia('(max-width: 900px)');

    const el = {
        root: document.getElementById('docs'),
        count: document.getElementById('docs-count'),
        newBtn: document.getElementById('docs-new'),
        search: document.getElementById('docs-search'),
        list: document.getElementById('docs-list'),
        listEmpty: document.getElementById('docs-list-empty'),
        empty: document.getElementById('docs-empty'),
        doc: document.getElementById('doc'),
        back: document.getElementById('doc-back'),
        saved: document.getElementById('doc-saved'),
        remove: document.getElementById('doc-delete'),
        title: document.getElementById('doc-title'),
        links: document.getElementById('doc-links'),
        words: document.getElementById('doc-words'),
        toc: document.getElementById('doc-toc'),
        tocList: document.getElementById('doc-toc-list'),
        status: document.getElementById('doc-status'),
    };

    const state = {
        id: null,
        markdown: '',     // texto atual do editor
        dirty: false,     // há edição ainda não guardada
        saveTimer: null,
        editSession: null, // marca desta abertura: as gravações dela viram uma versão só no histórico
        opening: 0,       // muda a cada abertura: editor que chegar atrasado é ignorado
        links: null,      // área "Vínculos" (shared/link-panel.js)
        focusText: false, // Enter no título antes de o editor carregar: vai para o texto ao carregar
    };

    /* ---------- Lista ---------- */

    function matches(doc, query) {
        if (!query) return true;
        const q = query.toLowerCase();
        return doc.title.toLowerCase().includes(q) || doc.content.toLowerCase().includes(q);
    }

    function renderList() {
        const all = DocsStorage.getDocs();
        const query = el.search.value.trim();
        const docs = all.filter(d => matches(d, query));
        el.count.textContent = all.length ? String(all.length) : '';
        el.list.innerHTML = docs.map(doc => `
            <a class="docs-item${doc.id === state.id ? ' is-active' : ''}" href="?doc=${encodeURIComponent(doc.id)}" data-id="${Utils.escapeHtml(doc.id)}"${doc.id === state.id ? ' aria-current="page"' : ''}>
                <span class="docs-item-title">${Utils.escapeHtml(Documents.displayTitle(doc))}</span>
                <span class="docs-item-excerpt">${Utils.escapeHtml(Documents.excerpt(doc.content)) || 'Vazio'}</span>
            </a>`).join('');
        el.listEmpty.hidden = docs.length > 0;
        el.listEmpty.textContent = query ? 'Nenhum documento com esse termo' : 'Os seus documentos aparecem aqui';
    }

    /* ---------- Palavras e sumário ---------- */

    function renderWords() {
        el.words.textContent = state.id ? Markdown.readingLabel(state.markdown) : '';
    }

    /** Os títulos do editor viram o sumário ao lado; com menos de 2, ele some */
    function renderToc() {
        const heads = state.id ? [...document.querySelectorAll('#doc-editor .doc-prose :is(h1, h2, h3)')].filter(h => h.textContent.trim()) : [];
        el.toc.hidden = heads.length < 2;
        el.tocList.innerHTML = heads.map((h, i) => `
            <li class="doc-toc-item is-${h.tagName.toLowerCase()}"><button type="button" data-index="${i}">${Utils.escapeHtml(h.textContent.trim())}</button></li>`).join('');
    }

    function goToHeading(index) {
        const head = document.querySelectorAll('#doc-editor .doc-prose :is(h1, h2, h3)')[index];
        if (!head) return;
        head.scrollIntoView({ behavior: 'smooth', block: 'start' });
        Utils.pulse(head);
    }

    /* ---------- Salvar ---------- */

    function setSaved(text) {
        el.saved.textContent = text;
    }

    function scheduleSave() {
        state.dirty = true;
        renderWords();
        renderToc();
        setSaved('Editando…');
        clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(save, SAVE_DELAY);
    }

    function save() {
        clearTimeout(state.saveTimer);
        if (!state.id || !state.dirty) return true;
        const result = Documents.check({ title: el.title.value, content: state.markdown });
        if (result.error) {
            setSaved('Não salvo');
            Toast.show(result.error, { type: 'error', duration: 4000 });
            return false;
        }
        if (!DocsStorage.updateDoc(state.id, result.value)) {
            setSaved('Não salvo');
            return false;
        }
        state.dirty = false;
        VersionHistory.record({ kind: 'doc', id: state.id }, result.value, state.editSession);
        setSaved(`Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
        renderList();
        return true;
    }

    /* ---------- Abrir e fechar ---------- */

    /** Guarda o que está aberto; documento sem título e sem texto não fica na lista */
    function closeCurrent() {
        if (!state.id) return;
        save();
        const doc = DocsStorage.getDocById(state.id);
        if (doc && Documents.isEmpty(doc)) DocsStorage.deleteDocById(doc.id, { trash: false });
        DocEditor.destroy();
        state.id = null;
        state.links.show(null);
        renderWords();
        renderToc();
    }

    function setStatus(text) {
        el.status.textContent = text;
        el.status.hidden = !text;
    }

    function showView() {
        const open = Boolean(state.id);
        el.root.classList.toggle('has-doc', open);
        el.doc.hidden = !open;
        el.empty.hidden = open || mobile.matches;
    }

    function fitTitle() {
        el.title.style.height = 'auto';
        el.title.style.height = `${el.title.scrollHeight}px`;
    }

    async function open(id, { focusTitle = false } = {}) {
        const doc = DocsStorage.getDocById(id);
        if (!doc) {
            Toast.show('Esse documento não existe mais', { type: 'error', duration: 2500 });
            return;
        }
        if (state.id !== id) closeCurrent();
        state.id = id;
        state.markdown = doc.content;
        state.dirty = false;
        state.focusText = false;
        const token = ++state.opening;
        // Como o documento estava ao abrir; o que for escrito agora vira outra versão
        state.editSession = VersionHistory.newSession();
        VersionHistory.record({ kind: 'doc', id }, { title: doc.title, content: doc.content });

        history.replaceState(null, '', `?doc=${encodeURIComponent(id)}`);
        el.title.value = doc.title;
        setSaved('');
        showView();
        fitTitle();
        renderList();
        state.links.show({ kind: 'doc', id });
        // O título já pode ser escrito enquanto o editor carrega
        if (focusTitle) el.title.focus();
        setStatus('Abrindo o editor…');
        try {
            await DocEditor.mount(doc.content, (markdown) => { state.markdown = markdown; scheduleSave(); }, {
                openNode: (node) => openLinked(node.ref),
                currentId: () => state.id,
                linkPicker: () => { el.links.scrollIntoView({ block: 'center', behavior: 'smooth' }); state.links.openPicker(); },
            });
        } catch (err) {
            console.error('O editor não carregou:', err);
            if (token === state.opening) setStatus('Não deu para carregar o editor. Confira a internet e abra o documento de novo');
            return;
        }
        if (token !== state.opening) return;
        setStatus('');
        renderWords();
        renderToc();
        if (state.focusText) DocEditor.focus('start');
        else if (document.activeElement !== el.title) DocEditor.focus('end');
    }

    function create() {
        const doc = DocsStorage.createDoc();
        open(doc.id, { focusTitle: true });
        Utils.pulse(el.newBtn);
    }

    /** Documento novo já com o título e o texto do modelo */
    function createFromTemplate({ title, content }) {
        const doc = DocsStorage.createDoc();
        DocsStorage.updateDoc(doc.id, { title, content });
        open(doc.id);
    }

    /** Volta o documento para uma versão do histórico: grava e abre de novo no editor */
    function restoreVersion({ title, content }) {
        const id = state.id;
        if (!DocsStorage.updateDoc(id, { title, content })) {
            Toast.show('Não deu para restaurar', { type: 'error', duration: 3000 });
            return;
        }
        state.dirty = false;
        DocEditor.destroy();
        state.id = null;
        open(id);
    }

    function backToList() {
        closeCurrent();
        history.replaceState(null, '', location.pathname);
        showView();
        renderList();
        el.list.querySelector('.docs-item')?.focus();
    }

    function removeCurrent() {
        const doc = DocsStorage.getDocById(state.id);
        if (!doc) return;
        save();
        clearTimeout(state.saveTimer);
        state.dirty = false;
        DocEditor.destroy();
        DocsStorage.deleteDocById(doc.id);
        state.id = null;
        state.links.show(null);
        history.replaceState(null, '', location.pathname);
        Toast.show('Documento foi para a lixeira', { type: 'info', duration: 5000, action: { label: 'Desfazer', onClick: () => { TrashView.restore('doc', doc.id); open(doc.id); } } });
        const next = DocsStorage.getDocs()[0];
        if (next && !mobile.matches) open(next.id);
        else { showView(); renderList(); }
    }

    /** Item ligado (área Vínculos ou bloco de mapa): documento abre aqui, nota na página dela */
    function openLinked(ref) {
        if (ref.kind === 'doc') {
            if (ref.id !== state.id) open(ref.id);
            return;
        }
        save();
        location.href = `../notes/?open=${encodeURIComponent(ref.id)}`;
    }

    /* ---------- Eventos ---------- */

    function bindEvents() {
        el.newBtn.addEventListener('click', create);
        TemplateMenu.attach(document.getElementById('docs-templates'), createFromTemplate);
        el.search.addEventListener('input', renderList);
        el.list.addEventListener('click', (e) => {
            const item = e.target.closest('.docs-item');
            if (!item) return;
            e.preventDefault();
            open(item.dataset.id);
        });
        el.back.addEventListener('click', backToList);
        el.remove.addEventListener('click', removeCurrent);
        document.getElementById('doc-history').addEventListener('click', () => {
            save();
            HistoryView.open({ kind: 'doc', id: state.id }, restoreVersion);
        });
        el.tocList.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-index]');
            if (btn) goToHeading(Number(btn.dataset.index));
        });
        document.getElementById('doc-download').addEventListener('click', (e) => {
            save();
            const doc = DocsStorage.getDocById(state.id);
            if (!doc) return;
            MdFiles.download(MdFiles.fileName(doc.title, new Set()), doc.content, 'text/markdown;charset=utf-8');
            Utils.pulse(e.currentTarget);
        });
        TrashView.bindButton(document.getElementById('docs-trash'));

        el.title.addEventListener('input', () => { fitTitle(); scheduleSave(); });
        el.title.addEventListener('keydown', (e) => {
            // Enter no título leva para o texto, como no Docs e no Notion
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (DocEditor.isReady()) DocEditor.focus('start');
            else state.focusText = true;
        });

        // Stage the focus: escrevendo, a biblioteca se apaga; o mouse nela a traz de volta
        el.doc.addEventListener('keydown', () => el.root.classList.add('is-writing'));
        el.root.querySelector('.docs-side').addEventListener('mousemove', () => el.root.classList.remove('is-writing'));

        // Outro aparelho mudou a lista; o documento aberto segue com o que está na tela
        window.addEventListener('documents-synced', () => {
            if (state.id && !DocsStorage.getDocById(state.id)) {
                DocEditor.destroy();
                state.id = null;
                state.dirty = false;
                Toast.show('Este documento foi apagado em outro aparelho', { type: 'info', duration: 3000 });
                showView();
            }
            renderList();
        });
        window.addEventListener('beforeunload', save);
        document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
        mobile.addEventListener('change', showView);
    }

    /** ?doc=<id> abre o documento; ?new=1 cria um. Sem nada, no computador abre o último editado */
    function openFromUrl() {
        const params = new URLSearchParams(location.search);
        if (params.has('new')) return create();
        if (params.has('doc')) return open(params.get('doc'));
        const last = DocsStorage.getDocs()[0];
        if (last && !mobile.matches) open(last.id);
    }

    function init() {
        state.links = LinkPanel.create(el.links, { open: openLinked });
        bindEvents();
        renderList();
        showView();
        openFromUrl();
    }

    return { init, create };
})();

document.addEventListener('DOMContentLoaded', () => DocsApp.init());
