// ============================================
// notes/note-map.js — Janela do mapa das notas
// Desenha as notas e os [[links]] entre elas; clicar numa nota abre a nota.
// Quem liga com quem e onde cada uma fica: shared/note-graph.js
// ============================================

const NoteMap = (() => {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const PADDING = 48;        // espaço na borda para os nomes não cortarem
    const MAX_SCALE = 1.6;     // poucas notas não viram bolas gigantes
    const LABEL_MAX = 28;
    // Com muitas notas, só as mais ligadas mostram o nome; as outras mostram ao passar o mouse
    const LABEL_ALL_UP_TO = 40;
    const LABEL_EDGE = 90;     // perto da borda o nome cresce para dentro, em vez de cortar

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

    function plural(n, one, many) {
        return `${n} ${n === 1 ? one : many}`;
    }

    function shortTitle(title) {
        return title.length > LABEL_MAX ? `${title.slice(0, LABEL_MAX - 1)}…` : title;
    }

    function svgEl(name, attrs) {
        const node = document.createElementNS(SVG_NS, name);
        Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
        return node;
    }

    /** Leva as posições do desenho para o tamanho da janela, com a nota mais distante encostando na margem */
    function fitToStage(nodes, width, height) {
        const xs = nodes.map(n => n.x);
        const ys = nodes.map(n => n.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const scale = Math.min(
            MAX_SCALE,
            (width - PADDING * 2) / Math.max(maxX - minX, 1),
            (height - PADDING * 2) / Math.max(maxY - minY, 1),
        );
        const midX = (minX + maxX) / 2;
        const midY = (minY + maxY) / 2;
        return nodes.map(n => ({ ...n, x: width / 2 + (n.x - midX) * scale, y: height / 2 + (n.y - midY) * scale }));
    }

    function radiusOf(node) {
        return 5 + 2.5 * Math.sqrt(node.degree);
    }

    function drawEdge(edge, byId) {
        const a = byId.get(edge.source);
        const b = byId.get(edge.target);
        const line = svgEl('line', { class: 'map-edge', x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        line.dataset.a = String(edge.source);
        line.dataset.b = String(edge.target);
        return line;
    }

    /** Nome centrado embaixo da nota; perto das bordas, alinhado para dentro */
    function labelAnchor(x, width) {
        if (x < LABEL_EDGE) return { anchor: 'start', dx: -8 };
        if (x > width - LABEL_EDGE) return { anchor: 'end', dx: 8 };
        return { anchor: 'middle', dx: 0 };
    }

    function drawNode(node, showLabel, width) {
        const r = radiusOf(node);
        const group = svgEl('g', {
            class: `map-node${node.degree ? '' : ' is-orphan'}${showLabel ? ' has-label' : ''}`,
            transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`,
            tabindex: 0,
            role: 'button',
            'aria-label': `Abrir "${node.title}", ${plural(node.degree, 'ligação', 'ligações')}`,
        });
        group.dataset.id = String(node.id);
        // Lei de Fitts: a área de clique é maior que a bolinha
        group.append(
            svgEl('circle', { class: 'map-hit', r: r + 8 }),
            svgEl('circle', { class: 'map-dot', r }),
        );
        const { anchor, dx } = labelAnchor(node.x, width);
        const label = svgEl('text', { class: 'map-label', x: dx, y: r + 14, 'text-anchor': anchor });
        label.textContent = shortTitle(node.title);
        const tooltip = svgEl('title', {});
        tooltip.textContent = node.title;
        group.append(label, tooltip);
        return group;
    }

    function render() {
        const { nodes, edges } = state.graph;
        const width = el.stage.clientWidth;
        const height = el.stage.clientHeight;
        el.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        el.svg.replaceChildren();
        if (!nodes.length) return;

        const placed = fitToStage(NoteGraph.layout(state.graph), width, height);
        const byId = new Map(placed.map(n => [n.id, n]));
        const labelAll = placed.length <= LABEL_ALL_UP_TO;
        const edgeLayer = svgEl('g', { class: 'map-edges' });
        edgeLayer.append(...edges.map(e => drawEdge(e, byId)));
        // Nós mais ligados por último: ficam por cima
        const ordered = [...placed].sort((a, b) => a.degree - b.degree);
        el.svg.append(edgeLayer, ...ordered.map(n => drawNode(n, labelAll || n.degree >= 2, width)));
    }

    function describe() {
        const { nodes, edges } = state.graph;
        el.summary.textContent = `${plural(nodes.length, 'nota', 'notas')} · ${plural(edges.length, 'ligação', 'ligações')}`;
        el.hint.textContent = !nodes.length
            ? 'Nenhuma nota ainda. Crie notas e ligue umas às outras escrevendo [[título]]'
            : !edges.length
                ? 'Nenhuma ligação ainda. Escreva [[título de outra nota]] numa nota para ligar as duas'
                : 'Clique numa nota para abrir. As notas sem ligação ficam na borda';
    }

    /** Stage the focus: a nota apontada e as ligadas a ela ficam acesas; o resto apaga */
    function stage(id) {
        const lit = NoteGraph.neighbors(state.graph.edges, id);
        lit.add(id);
        const litIds = new Set([...lit].map(String));
        el.svg.classList.add('is-staging');
        el.svg.querySelectorAll('.map-node').forEach(n => n.classList.toggle('is-lit', litIds.has(n.dataset.id)));
        el.svg.querySelectorAll('.map-edge').forEach(line => {
            line.classList.toggle('is-lit', line.dataset.a === String(id) || line.dataset.b === String(id));
        });
    }

    function unstage() {
        el.svg.classList.remove('is-staging');
    }

    function nodeIdOf(target) {
        const node = target.closest?.('.map-node');
        if (!node) return null;
        // O id da nota volta ao tipo original pelo grafo (pode ser número)
        return state.graph.nodes.find(n => String(n.id) === node.dataset.id)?.id ?? null;
    }

    function openNote(id) {
        close();
        NotesApp.openNote(id);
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
        state.graph = NoteGraph.build(NotesStorage.getNotes());
        el.modal.classList.add('modal-open');
        describe();
        render();
        expandFromButton();
        el.close.focus();
    }

    function close() {
        if (!state.open) return;
        state.open = false;
        unstage();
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
        if (e.key === 'Tab') { trapFocus(e); return; }
        const id = nodeIdOf(document.activeElement);
        if (id !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openNote(id); }
    }

    function init() {
        el.button.addEventListener('click', open);
        el.close.addEventListener('click', close);
        el.modal.addEventListener('click', (e) => { if (e.target === el.modal) close(); });
        el.svg.addEventListener('click', (e) => {
            const id = nodeIdOf(e.target);
            if (id !== null) openNote(id);
        });
        el.svg.addEventListener('pointerover', (e) => {
            const id = nodeIdOf(e.target);
            if (id !== null) stage(id);
            else unstage();
        });
        el.svg.addEventListener('pointerleave', unstage);
        el.svg.addEventListener('focusin', (e) => {
            const id = nodeIdOf(e.target);
            if (id !== null) stage(id);
        });
        el.svg.addEventListener('focusout', unstage);
        document.addEventListener('keydown', handleKeys);
        window.addEventListener('resize', () => { if (state.open) render(); });
    }

    return { init, open };
})();

document.addEventListener('DOMContentLoaded', () => NoteMap.init());
