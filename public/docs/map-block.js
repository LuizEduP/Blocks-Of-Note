// ============================================
// docs/map-block.js — Bloco "Mapa das notas" dentro do documento
// No Markdown é a linha ![[mapa]]. Mostra todas as notas, documentos e
// ligações, com este documento aceso; clicar abre o item.
// O desenho fica em shared/graph-view.js
// ============================================

const MapBlock = (() => {
    'use strict';

    const ICONS = {
        map: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="8" r="3"/><circle cx="10" cy="18" r="3"/><path d="m8.5 7.5 6.6.9"/><path d="m7 9 2 6.2"/><path d="m16.2 10.4-4.4 5.4"/>',
        remove: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    };

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    /**
     * @param {{ current: () => string|null, open: (node) => void, remove: () => void }} actions
     *   current dá o id do documento aberto; open abre o item clicado
     * @returns {{ dom: HTMLElement, destroy: () => void }}
     */
    function view({ current, open, remove }) {
        const dom = document.createElement('div');
        dom.className = 'map-block';
        dom.contentEditable = 'false';
        dom.innerHTML = `
            <section class="map-block-card" aria-label="Mapa das notas">
                <header class="ws-block-head">
                    <span class="ws-block-icon">${icon('map')}</span>
                    <span class="ws-block-title">Mapa das notas</span>
                    <span class="ws-block-code map-block-summary"></span>
                    <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn ws-block-remove" aria-label="Tirar o mapa do documento" title="Tirar do documento">${icon('remove')}</button>
                </header>
                <div class="map-block-stage">
                    <svg class="map-svg" role="group" aria-label="Notas, documentos e ligações"></svg>
                    <p class="ws-block-empty map-block-empty" hidden>Nenhuma nota ou documento ainda. Use Vincular para ligar as coisas e vê-las aqui</p>
                </div>
            </section>`;
        const svg = dom.querySelector('.map-svg');
        const summary = dom.querySelector('.map-block-summary');
        const empty = dom.querySelector('.map-block-empty');
        let graph = { nodes: [], edges: [] };
        let frame = 0;

        function render() {
            cancelAnimationFrame(frame);
            // Espera o bloco ter tamanho na página (logo depois de entrar no editor ainda não tem)
            frame = requestAnimationFrame(() => {
                if (!dom.isConnected) return;
                graph = GraphView.fullGraph();
                summary.textContent = GraphView.summary(graph);
                empty.hidden = graph.nodes.length > 0;
                const id = current();
                GraphView.draw(svg, graph, id ? NoteGraph.nodeId({ kind: 'doc', id }) : undefined);
            });
        }

        GraphView.bind(svg, () => graph, open);
        dom.querySelector('.ws-block-remove').addEventListener('click', remove);
        const events = ['links-changed', 'notes-synced', 'documents-synced', 'resize'];
        events.forEach(name => window.addEventListener(name, render));
        render();

        return {
            dom,
            destroy() {
                cancelAnimationFrame(frame);
                events.forEach(name => window.removeEventListener(name, render));
            },
        };
    }

    return { view };
})();
