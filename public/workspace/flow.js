/* ============================================
   flow.js — Geometria do fluxograma do Workspace
   Contorno das formas e onde cada seta começa e termina
   (funções puras, testadas em tests/flow.test.js)
   ============================================ */

const Flow = (() => {
    'use strict';

    // Formas clássicas de fluxograma. O tamanho inicial é múltiplo da grade de 20px
    const SHAPES = {
        process:   { label: 'Processo',         width: 160, height: 80 },
        terminal:  { label: 'Início ou fim',    width: 160, height: 60 },
        decision:  { label: 'Decisão',          width: 160, height: 100 },
        io:        { label: 'Entrada ou saída', width: 160, height: 80 },
        connector: { label: 'Conector',         width: 80,  height: 80 },
    };

    const INSET = 1;      // o traço do contorno não pode ser cortado pela borda do SVG
    const ARROW_GAP = 3;  // folga entre a ponta da seta e o contorno
    const HEAD_SIZE = 10;

    /** Quanto o paralelogramo (entrada/saída) inclina, em px */
    function skew(width) {
        return Math.min(24, width * 0.15);
    }

    function roundRect(w, h, r) {
        const i = INSET;
        return 'M' + (i + r) + ',' + i +
            ' H' + (w - i - r) + ' A' + r + ',' + r + ' 0 0 1 ' + (w - i) + ',' + (i + r) +
            ' V' + (h - i - r) + ' A' + r + ',' + r + ' 0 0 1 ' + (w - i - r) + ',' + (h - i) +
            ' H' + (i + r) + ' A' + r + ',' + r + ' 0 0 1 ' + i + ',' + (h - i - r) +
            ' V' + (i + r) + ' A' + r + ',' + r + ' 0 0 1 ' + (i + r) + ',' + i + ' Z';
    }

    /**
     * Contorno da forma em pixels, para um <svg viewBox="0 0 w h">.
     * Desenhar no tamanho real (em vez de esticar um viewBox fixo) mantém os cantos redondos.
     */
    function shapePath(shape, w, h) {
        const i = INSET;
        switch (shape) {
            case 'terminal':
                return roundRect(w, h, Math.min(w, h) / 2 - i);
            case 'decision':
                return 'M' + w / 2 + ',' + i + ' L' + (w - i) + ',' + h / 2 +
                    ' L' + w / 2 + ',' + (h - i) + ' L' + i + ',' + h / 2 + ' Z';
            case 'io': {
                const s = skew(w);
                return 'M' + (i + s) + ',' + i + ' L' + (w - i) + ',' + i +
                    ' L' + (w - i - s) + ',' + (h - i) + ' L' + i + ',' + (h - i) + ' Z';
            }
            case 'connector': {
                const rx = w / 2 - i;
                const ry = h / 2 - i;
                return 'M' + i + ',' + h / 2 +
                    ' A' + rx + ',' + ry + ' 0 1 0 ' + (w - i) + ',' + h / 2 +
                    ' A' + rx + ',' + ry + ' 0 1 0 ' + i + ',' + h / 2 + ' Z';
            }
            default: // process
                return roundRect(w, h, Math.min(6, w / 2, h / 2));
        }
    }

    /**
     * Distância do centro até o contorno, andando na direção (ux, uy) de comprimento 1.
     * Blocos de texto e imagem (sem shape) contam como retângulo.
     */
    function edgeDistance(box, ux, uy) {
        const a = box.width / 2;
        const b = box.height / 2;
        const ax = Math.abs(ux);
        const ay = Math.abs(uy);
        switch (box.shape) {
            case 'decision':
                return 1 / (ax / a + ay / b);
            case 'connector':
                return 1 / Math.sqrt((ux / a) * (ux / a) + (uy / b) * (uy / b));
            case 'io':
                // Na altura do centro, a lateral inclinada fica meio skew para dentro
                return 1 / Math.max(ax / (a - skew(box.width) / 2), ay / b);
            default:
                return 1 / Math.max(ax / a, ay / b);
        }
    }

    function center(box) {
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }

    /**
     * Linha da seta entre dois blocos: sai da borda de `from` e para antes da borda de `to`.
     * `to` pode ser só um ponto ({x, y}), enquanto a pessoa ainda arrasta a seta.
     * Devolve null quando não há espaço para a seta (blocos encostados ou sobrepostos).
     */
    function arrowLine(from, to) {
        const start = center(from);
        const end = to.width ? center(to) : { x: to.x, y: to.y };
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy);
        if (length === 0) return null;
        const ux = dx / length;
        const uy = dy / length;

        const startOffset = edgeDistance(from, ux, uy);
        const endOffset = to.width ? edgeDistance(to, -ux, -uy) + ARROW_GAP : 0;
        if (startOffset + endOffset >= length) return null;

        return {
            x1: start.x + ux * startOffset,
            y1: start.y + uy * startOffset,
            x2: end.x - ux * endOffset,
            y2: end.y - uy * endOffset,
        };
    }

    /** Triângulo da ponta da seta, apontando para (x2, y2) */
    function arrowHead(line) {
        const angle = Math.atan2(line.y2 - line.y1, line.x2 - line.x1);
        const spread = Math.PI / 7;
        const lx = line.x2 - HEAD_SIZE * Math.cos(angle - spread);
        const ly = line.y2 - HEAD_SIZE * Math.sin(angle - spread);
        const rx = line.x2 - HEAD_SIZE * Math.cos(angle + spread);
        const ry = line.y2 - HEAD_SIZE * Math.sin(angle + spread);
        return 'M' + line.x2 + ',' + line.y2 + ' L' + lx + ',' + ly + ' L' + rx + ',' + ry + ' Z';
    }

    return { SHAPES, shapePath, arrowLine, arrowHead };
})();
