/* ============================================
   note-graph.js — Mapa das notas
   Quem liga com quem pelos [[links]] e onde cada nota fica no desenho.
   Funções puras, testadas em tests/note-graph.test.js
   ============================================ */

const NoteGraph = (() => {
    'use strict';

    const EDGE_LENGTH = 90;      // distância que duas notas ligadas tentam manter
    const ITERATIONS = 240;
    // Puxa tudo para o centro: sem isso as notas soltas seriam empurradas para longe
    const GRAVITY = 3;
    const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

    /**
     * Notas viram pontos; cada [[link]] para uma nota que existe vira uma ligação.
     * Ida e volta entre as mesmas notas conta uma vez; link para si mesma e para nota que não existe ficam de fora.
     * Títulos repetidos: o link vai para a primeira nota com o título, como na página de Notas.
     * @returns {{ nodes: Array<{ id, title: string, degree: number }>, edges: Array<{ source, target }> }}
     */
    function build(notes) {
        const idByTitle = new Map();
        notes.forEach(n => {
            const title = Markdown.normTitle(n.title);
            if (title && !idByTitle.has(title)) idByTitle.set(title, n.id);
        });

        const degree = new Map(notes.map(n => [n.id, 0]));
        const seen = new Set();
        const edges = [];
        notes.forEach(n => {
            Markdown.wikiLinks(n.content).forEach(title => {
                const target = idByTitle.get(title);
                if (target === undefined || target === n.id) return;
                const pair = [String(n.id), String(target)].sort().join('\n');
                if (seen.has(pair)) return;
                seen.add(pair);
                edges.push({ source: n.id, target });
                degree.set(n.id, degree.get(n.id) + 1);
                degree.set(target, degree.get(target) + 1);
            });
        });

        return {
            nodes: notes.map(n => ({ id: n.id, title: (n.title || '').trim() || 'Sem título', degree: degree.get(n.id) })),
            edges,
        };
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

    return { EDGE_LENGTH, build, layout, neighbors };
})();
