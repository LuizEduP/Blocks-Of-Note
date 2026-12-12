/* ============================================
   note-graph.test.js — Mapa das notas (shared/note-graph.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}
loadModule('markdown.js', 'Markdown');
loadModule('note-graph.js', 'NoteGraph');

const note = (id, title, content = '') => ({ id, title, content });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

describe('NoteGraph.build', () => {
    it('cada [[link]] para uma nota que existe vira uma ligação, e o grau conta as duas pontas', () => {
        const { nodes, edges } = NoteGraph.build([
            note('a', 'Derivadas', 'ver [[Limites]] e [[regra da cadeia]]'),
            note('b', 'Limites'),
            note('c', 'Regra da Cadeia'),
        ]);
        expect(edges).toEqual([{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }]);
        expect(nodes.map(n => [n.id, n.degree])).toEqual([['a', 2], ['b', 1], ['c', 1]]);
    });

    it('ida e volta conta uma vez; link para si mesma, para nota que não existe e dentro de código ficam de fora', () => {
        const { edges } = NoteGraph.build([
            note('a', 'A', '[[B]] [[A]] [[Fantasma]] `[[C]]`'),
            note('b', 'B', '[[A]] [[a|texto]]'),
            note('c', 'C'),
        ]);
        expect(edges).toEqual([{ source: 'a', target: 'b' }]);
    });

    it('título repetido: o link vai para a primeira nota; nota sem título aparece como "Sem título"', () => {
        const { nodes, edges } = NoteGraph.build([
            note('x', 'Resumo'),
            note('y', 'Resumo'),
            note('z', '  ', '[[Resumo]]'),
        ]);
        expect(edges).toEqual([{ source: 'z', target: 'x' }]);
        expect(nodes[2].title).toBe('Sem título');
    });

    it('neighbors devolve as notas ligadas, nos dois sentidos', () => {
        const edges = [{ source: 'a', target: 'b' }, { source: 'c', target: 'a' }, { source: 'b', target: 'c' }];
        expect([...NoteGraph.neighbors(edges, 'a')].sort()).toEqual(['b', 'c']);
    });
});

describe('NoteGraph.build com documentos e vínculos', () => {
    it('documento vira ponto "doc:id"; vínculo liga nos dois sentidos, sem repetir o [[link]]', () => {
        const notes = [note('a', 'A', '[[B]]'), note('b', 'B')];
        const docs = [{ id: 'x', title: 'Plano' }];
        const links = [
            { from: { kind: 'note', id: 'a' }, to: { kind: 'doc', id: 'x' } },
            { from: { kind: 'note', id: 'b' }, to: { kind: 'note', id: 'a' } },
            { from: { kind: 'doc', id: 'x' }, to: { kind: 'note', id: 'sumiu' } },
        ];
        const { nodes, edges } = NoteGraph.build(notes, docs, links);
        expect(nodes.map(n => [n.id, n.kind, n.degree])).toEqual([['a', 'note', 2], ['b', 'note', 1], ['doc:x', 'doc', 1]]);
        expect(edges).toEqual([{ source: 'a', target: 'b' }, { source: 'a', target: 'doc:x' }]);
        expect(nodes[2].ref).toEqual({ kind: 'doc', id: 'x' });
    });

    it('nota antiga com id número também liga pelo vínculo (que guarda texto)', () => {
        const { edges } = NoteGraph.build([note(1, 'A'), note(2, 'B')], [], [{ from: { kind: 'note', id: '1' }, to: { kind: 'note', id: '2' } }]);
        expect(edges).toEqual([{ source: 1, target: 2 }]);
    });
});

describe('NoteGraph.layout', () => {
    // Uma estrela de 5 notas ligadas a "hub" e 4 notas soltas
    const notes = [
        note('hub', 'Hub', '[[N1]] [[N2]] [[N3]] [[N4]] [[N5]]'),
        ...[1, 2, 3, 4, 5].map(i => note(`n${i}`, `N${i}`)),
        ...[1, 2, 3, 4].map(i => note(`s${i}`, `Solta ${i}`)),
    ];
    const graph = NoteGraph.build(notes);
    const placed = NoteGraph.layout(graph);
    const at = id => placed.find(n => n.id === id);

    it('o mesmo grafo dá sempre o mesmo desenho, com números de verdade', () => {
        expect(NoteGraph.layout(graph)).toEqual(placed);
        placed.forEach(n => {
            expect(Number.isFinite(n.x)).toBe(true);
            expect(Number.isFinite(n.y)).toBe(true);
        });
    });

    it('notas ligadas ficam perto; as soltas ficam mais longe do centro que a nota mais ligada', () => {
        const linked = [1, 2, 3, 4, 5].map(i => distance(at('hub'), at(`n${i}`)));
        expect(Math.max(...linked)).toBeLessThan(NoteGraph.EDGE_LENGTH * 1.5);

        const center = { x: 0, y: 0 };
        [1, 2, 3, 4].forEach(i => expect(distance(at(`s${i}`), center)).toBeGreaterThan(distance(at('hub'), center)));
    });

    it('nenhuma nota fica em cima da outra', () => {
        for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
                expect(distance(placed[i], placed[j])).toBeGreaterThan(20);
            }
        }
    });

    it('sem notas, nada; uma nota só fica no centro', () => {
        expect(NoteGraph.layout({ nodes: [], edges: [] })).toEqual([]);
        const [only] = NoteGraph.layout(NoteGraph.build([note('a', 'A')]));
        expect(Math.hypot(only.x, only.y)).toBeLessThan(1);
    });
});
