/* ============================================
   note-graph.js — Mapa das notas
   Quem liga com quem (pelos [[links]] e pelos vínculos) e onde cada item fica no desenho.
   Funções puras, testadas em tests/note-graph.test.js
   ============================================ */

const NoteGraph = (() => {
    'use strict';

    const EDGE_LENGTH = 90;      // distância que duas notas ligadas tentam manter
    const ITERATIONS = 240;
    // Puxa tudo para o centro: sem isso as notas soltas seriam empurradas para longe
    const GRAVITY = 3;
    const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

    /** Id do ponto no mapa: a nota fica com o próprio id; o documento ganha "doc:" na frente */
    function nodeId(ref) {
        return ref.kind === 'doc' ? `doc:${ref.id}` : ref.id;
    }

    /**
     * Notas e documentos viram pontos; cada [[link]] para uma nota que existe e cada vínculo
     * (shared/links.js) entre itens que existem vira uma ligação.
     * Ida e volta entre os mesmos itens conta uma vez; ligação consigo mesmo e com o que não existe ficam de fora.
     * Títulos repetidos: o [[link]] vai para a primeira nota com o título, como na página de Notas.
     * @returns {{ nodes: Array<{ id, kind: 'note'|'doc', ref, title: string, degree: number }>, edges: Array<{ source, target }> }}
     */
    function build(notes, docs = [], links = []) {
        const idByTitle = new Map();
        notes.forEach(n => {
            const title = Markdown.normTitle(n.title);
            if (title && !idByTitle.has(title)) idByTitle.set(title, n.id);
        });

        const nodes = [
            ...notes.map(n => ({ id: n.id, kind: 'note', ref: { kind: 'note', id: n.id }, title: (n.title || '').trim() || 'Sem título', degree: 0 })),
            ...docs.map(d => ({ id: nodeId({ kind: 'doc', id: d.id }), kind: 'doc', ref: { kind: 'doc', id: d.id }, title: (d.title || '').trim() || 'Sem título', degree: 0 })),
        ];
        const byId = new Map(nodes.map(n => [String(n.id), n]));
        const seen = new Set();
        const edges = [];
        const connect = (source, target) => {
            if (!byId.has(String(source)) || !byId.has(String(target)) || String(source) === String(target)) return;
            const pair = [String(source), String(target)].sort().join('\n');
            if (seen.has(pair)) return;
            seen.add(pair);
            edges.push({ source, target });
            byId.get(String(source)).degree++;
            byId.get(String(target)).degree++;
        };

        notes.forEach(n => {
            Markdown.wikiLinks(n.content).forEach(title => {
                const target = idByTitle.get(title);
                if (target !== undefined) connect(n.id, target);
            });
        });
        // O id do vínculo é texto; o do ponto pode ser número (notas antigas)
        const pointOf = ref => byId.get(String(nodeId(ref)));
        links.forEach(l => {
            const a = pointOf(l.from);
            const b = pointOf(l.to);
            if (a && b) connect(a.id, b.id);
        });

        return { nodes, edges };
    }

    /**
     * Posições pelo método de forças (Fruchterman–Reingold): todas as notas se empurram,
     * as ligadas se puxam e a gravidade segura o conjunto no centro.
     * Começa sempre do mesmo lugar (espiral), então o mesmo grafo dá o mesmo desenho.
     * @returns {Array<{ id, title, degree, x: number, y: number }>} os nós com x e y, centrados em 0
     */
    function layout({ nodes, edges }, iterations = ITERATIONS) {
        const k = EDGE_LENGTH;
        const pos = nodes.map((_, i) => {
            const radius = k * 0.56 * Math.sqrt(i + 0.5);
            return { x: radius * Math.cos(i * GOLDEN_ANGLE), y: radius * Math.sin(i * GOLDEN_ANGLE) };
        });
        const indexOf = new Map(nodes.map((n, i) => [n.id, i]));
        const links = edges.map(e => [indexOf.get(e.source), indexOf.get(e.target)]);
        const startTemperature = k;

        for (let step = 0; step < iterations; step++) {
            const disp = pos.map(() => ({ x: 0, y: 0 }));

            for (let i = 0; i < pos.length; i++) {
                for (let j = i + 1; j < pos.length; j++) {
                    const dx = pos[i].x - pos[j].x;
                    const dy = pos[i].y - pos[j].y;
                    const force = (k * k) / Math.max(dx * dx + dy * dy, 0.01);
                    disp[i].x += dx * force; disp[i].y += dy * force;
                    disp[j].x -= dx * force; disp[j].y -= dy * force;
                }
            }
            links.forEach(([a, b]) => {
                const dx = pos[a].x - pos[b].x;
                const dy = pos[a].y - pos[b].y;
                const force = Math.hypot(dx, dy) / k;
                disp[a].x -= dx * force; disp[a].y -= dy * force;
                disp[b].x += dx * force; disp[b].y += dy * force;
            });

            // Esfria aos poucos: no começo as notas andam muito, no fim só se ajeitam
            const temperature = Math.max(1, startTemperature * (1 - step / iterations));
            pos.forEach((p, i) => {
                const fx = disp[i].x - p.x * GRAVITY;
                const fy = disp[i].y - p.y * GRAVITY;
                const length = Math.hypot(fx, fy);
                if (length === 0) return;
                const move = Math.min(length, temperature);
                p.x += (fx / length) * move;
                p.y += (fy / length) * move;
            });
        }

        return nodes.map((n, i) => ({ ...n, x: Math.round(pos[i].x * 10) / 10, y: Math.round(pos[i].y * 10) / 10 }));
    }

    /** Ids das notas ligadas a `id` */
    function neighbors(edges, id) {
        const found = new Set();
        edges.forEach(e => {
            if (e.source === id) found.add(e.target);
            if (e.target === id) found.add(e.source);
        });
        return found;
    }

    return { EDGE_LENGTH, nodeId, build, layout, neighbors };
})();
