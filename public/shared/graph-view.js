/* ============================================
   graph-view.js — Desenho do mapa (SVG)
   Usado pela janela do mapa nas Notas (notes/note-map.js) e pelo
   bloco de mapa nos Documentos (docs/map-block.js).
   Quem liga com quem e as posições: shared/note-graph.js
   ============================================ */

const GraphView = (() => {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const PADDING = 48;        // espaço na borda para os nomes não cortarem
    const MAX_SCALE = 1.6;     // poucos itens não viram bolas gigantes
    const LABEL_MAX = 28;
    // Com muitos itens, só os mais ligados mostram o nome; os outros mostram ao passar o mouse
    const LABEL_ALL_UP_TO = 40;
    const LABEL_EDGE = 90;     // perto da borda o nome cresce para dentro, em vez de cortar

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

    /** Leva as posições do desenho para o tamanho da área, com o item mais distante encostando na margem */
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

    /** Nome centrado embaixo do ponto; perto das bordas, alinhado para dentro */
    function labelAnchor(x, width) {
        if (x < LABEL_EDGE) return { anchor: 'start', dx: -8 };
        if (x > width - LABEL_EDGE) return { anchor: 'end', dx: 8 };
        return { anchor: 'middle', dx: 0 };
    }

    /** Nota é bolinha; documento é quadradinho */
    function drawNode(node, showLabel, width, current) {
        const r = radiusOf(node);
        const isCurrent = current && String(node.id) === String(current);
        const group = svgEl('g', {
            class: `map-node${node.degree ? '' : ' is-orphan'}${showLabel || isCurrent ? ' has-label' : ''}${node.kind === 'doc' ? ' is-doc' : ''}${isCurrent ? ' is-current' : ''}`,
            transform: `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`,
            tabindex: 0,
            role: 'button',
            'aria-label': `Abrir ${node.kind === 'doc' ? 'o documento' : 'a nota'} "${node.title}", ${plural(node.degree, 'ligação', 'ligações')}`,
        });
        group.dataset.id = String(node.id);
        // Lei de Fitts: a área de clique é maior que o ponto
        group.append(
            svgEl('circle', { class: 'map-hit', r: r + 8 }),
            node.kind === 'doc'
                ? svgEl('rect', { class: 'map-dot', x: -r, y: -r, width: r * 2, height: r * 2, rx: 2.5 })
                : svgEl('circle', { class: 'map-dot', r }),
        );
        const { anchor, dx } = labelAnchor(node.x, width);
        const label = svgEl('text', { class: 'map-label', x: dx, y: r + 14, 'text-anchor': anchor });
        label.textContent = shortTitle(node.title);
        const tooltip = svgEl('title', {});
        tooltip.textContent = node.title;
        group.append(label, tooltip);
        return group;
    }

    /**
     * Desenha o grafo no svg, no tamanho que ele tem na tela.
     * @param {string|number} [current] id do ponto que é a página aberta (fica com o nome aceso)
     */
    function draw(svg, graph, current) {
        const width = svg.clientWidth || svg.parentElement.clientWidth;
        const height = svg.clientHeight || svg.parentElement.clientHeight;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.replaceChildren();
        if (!graph.nodes.length) return;

        const placed = fitToStage(NoteGraph.layout(graph), width, height);
        const byId = new Map(placed.map(n => [n.id, n]));
        const labelAll = placed.length <= LABEL_ALL_UP_TO;
        const edgeLayer = svgEl('g', { class: 'map-edges' });
        edgeLayer.append(...graph.edges.map(e => drawEdge(e, byId)));
        // Mais ligados por último: ficam por cima
        const ordered = [...placed].sort((a, b) => a.degree - b.degree);
        svg.append(edgeLayer, ...ordered.map(n => drawNode(n, labelAll || n.degree >= 2, width, current)));
    }

    /** "4 notas · 1 documento · 3 ligações" */
    function summary(graph) {
        const notes = graph.nodes.filter(n => n.kind !== 'doc').length;
        const docs = graph.nodes.length - notes;
        return [plural(notes, 'nota', 'notas'), docs ? plural(docs, 'documento', 'documentos') : '', plural(graph.edges.length, 'ligação', 'ligações')]
            .filter(Boolean).join(' · ');
    }

    /** Stage the focus: o ponto apontado e os ligados a ele ficam acesos; o resto apaga */
    function stage(svg, graph, id) {
        const lit = NoteGraph.neighbors(graph.edges, id);
        lit.add(id);
        const litIds = new Set([...lit].map(String));
        svg.classList.add('is-staging');
        svg.querySelectorAll('.map-node').forEach(n => n.classList.toggle('is-lit', litIds.has(n.dataset.id)));
        svg.querySelectorAll('.map-edge').forEach(line => {
            line.classList.toggle('is-lit', line.dataset.a === String(id) || line.dataset.b === String(id));
        });
    }

    function unstage(svg) {
        svg.classList.remove('is-staging');
    }

    /** O ponto do grafo debaixo do alvo (com o id no tipo original, que pode ser número), ou null */
    function nodeAt(graph, target) {
        const el = target.closest?.('.map-node');
        if (!el) return null;
        return graph.nodes.find(n => String(n.id) === el.dataset.id) || null;
    }

    /** Liga apontar (acende os vizinhos), clicar e Enter num svg de mapa */
    function bind(svg, getGraph, open) {
        svg.addEventListener('click', (e) => {
            const node = nodeAt(getGraph(), e.target);
            if (node) open(node);
        });
        svg.addEventListener('keydown', (e) => {
            const node = nodeAt(getGraph(), e.target);
            if (node && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(node); }
        });
        svg.addEventListener('pointerover', (e) => {
            const node = nodeAt(getGraph(), e.target);
            if (node) stage(svg, getGraph(), node.id);
            else unstage(svg);
        });
        svg.addEventListener('pointerleave', () => unstage(svg));
        svg.addEventListener('focusin', (e) => {
            const node = nodeAt(getGraph(), e.target);
            if (node) stage(svg, getGraph(), node.id);
        });
        svg.addEventListener('focusout', () => unstage(svg));
    }

    /** Todas as notas, documentos e vínculos que a página conhece */
    function fullGraph() {
        return NoteGraph.build(
            NotesStorage.getNotes(),
            typeof DocsStorage !== 'undefined' ? DocsStorage.getDocs() : [],
            typeof Links !== 'undefined' ? Links.getLinks() : [],
        );
    }

    return { draw, summary, bind, fullGraph };
})();
