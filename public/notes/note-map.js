// ============================================
// notes/note-map.js — Janela do mapa das notas
// As notas, os documentos e as ligações entre eles; clicar abre.
// O desenho fica em shared/graph-view.js; quem liga com quem em shared/note-graph.js
// ============================================

const NoteMap = (() => {
    'use strict';

    const el = {
        button: document.getElementById('btn-map'),
        modal: document.getElementById('map-modal'),
        sheet: document.getElementById('map-sheet'),
        stage: document.getElementById('map-stage'),
        svg: document.getElementById('map-svg'),
        summary: document.getElementById('map-summary'),
        hint: document.getElementById('map-hint'),
        close: document.getElementById('map-close'),
    };

    const state = {
        open: false,
        graph: null,
        returnFocus: null,
    };

    function render() {
        GraphView.draw(el.svg, state.graph);
    }

    function describe() {
        const { nodes, edges } = state.graph;
        el.summary.textContent = GraphView.summary(state.graph);
        el.hint.textContent = !nodes.length
            ? 'Nenhuma nota ainda. Crie notas e ligue umas às outras pelo botão Vincular'
            : !edges.length
                ? 'Nenhuma ligação ainda. Abra uma nota e use Vincular para ligar a outras notas e documentos'
                : 'Clique para abrir. Bolinha é nota, quadradinho é documento. O que não tem ligação fica na borda';
    }

    /** Nota abre aqui; documento abre na página de Documentos */
    function openNode(node) {
        close();
        if (node.kind === 'doc') location.href = `../docs/?doc=${encodeURIComponent(node.ref.id)}`;
        else NotesApp.openNote(node.id);
    }

    /** Expand the same element: a janela sai do botão Mapa */
    function expandFromButton() {
        const from = el.button.getBoundingClientRect();
        const to = el.sheet.getBoundingClientRect();
        el.sheet.style.setProperty('--dx', `${(from.left + from.width / 2) - (to.left + to.width / 2)}px`);
        el.sheet.style.setProperty('--dy', `${(from.top + from.height / 2) - (to.top + to.height / 2)}px`);
        el.sheet.style.setProperty('--s', Math.max(0.2, from.width / to.width).toFixed(3));
        el.sheet.classList.remove('is-expanding');
        el.svg.classList.remove('is-revealing');
        void el.sheet.offsetWidth;
        el.sheet.classList.add('is-expanding');
        el.svg.classList.add('is-revealing');
    }

    function open() {
        if (state.open) return;
        state.open = true;
        state.returnFocus = document.activeElement;
        state.graph = GraphView.fullGraph();
        el.modal.classList.add('modal-open');
        describe();
        render();
        expandFromButton();
        el.close.focus();
    }

    function close() {
        if (!state.open) return;
        state.open = false;
        el.modal.classList.remove('modal-open');
        const back = state.returnFocus;
        (back && back !== document.body && document.contains(back) ? back : el.button).focus();
    }

    /** Tab circula só dentro da janela */
    function trapFocus(e) {
        const focusable = [el.close, ...el.svg.querySelectorAll('.map-node')];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function handleKeys(e) {
        if (!state.open || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key === 'Tab') trapFocus(e);
    }

    function init() {
        el.button.addEventListener('click', open);
        el.close.addEventListener('click', close);
        el.modal.addEventListener('click', (e) => { if (e.target === el.modal) close(); });
        GraphView.bind(el.svg, () => state.graph, openNode);
        document.addEventListener('keydown', handleKeys);
        window.addEventListener('resize', () => { if (state.open) render(); });
    }

    return { init, open };
})();

document.addEventListener('DOMContentLoaded', () => NoteMap.init());
