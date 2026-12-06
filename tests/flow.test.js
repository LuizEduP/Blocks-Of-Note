/* ============================================
   flow.test.js — Geometria do fluxograma (public/workspace/flow.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/workspace/flow.js'), 'utf-8');
eval(code.replace('const Flow =', 'globalThis.Flow ='));

const box = (x, y, width, height, shape) => ({ x, y, width, height, shape });

describe('Flow.arrowLine', () => {
    it('liga as bordas de dois retângulos lado a lado, com folga antes da ponta', () => {
        const line = Flow.arrowLine(box(0, 0, 100, 60, 'process'), box(200, 0, 100, 60, 'process'));
        expect(line).toEqual({ x1: 100, y1: 30, x2: 197, y2: 30 });
    });

    it('para no vértice do losango, não na caixa em volta dele', () => {
        // Seta na diagonal: no losango a borda fica mais perto do centro que o canto da caixa
        const from = box(0, 0, 100, 100, 'process');
        const to = box(200, 200, 100, 100, 'decision');
        const line = Flow.arrowLine(from, to);
        // Centro do losango em (250, 250); na diagonal a borda está a 25px em x e y
        expect(line.x2).toBeCloseTo(250 - 25 - 3 / Math.SQRT2, 5);
        expect(line.y2).toBeCloseTo(250 - 25 - 3 / Math.SQRT2, 5);
    });

    it('para na borda do círculo do conector', () => {
        const from = box(0, 0, 80, 80, 'connector');
        const to = box(0, 200, 80, 80, 'connector');
        const line = Flow.arrowLine(from, to);
        expect(line).toEqual({ x1: 40, y1: 80, x2: 40, y2: 197 });
    });

    it('segue o cursor enquanto a seta é arrastada', () => {
        const line = Flow.arrowLine(box(0, 0, 100, 60), { x: 300, y: 30 });
        expect(line).toEqual({ x1: 100, y1: 30, x2: 300, y2: 30 });
    });

    it('devolve null quando os blocos se sobrepõem', () => {
        expect(Flow.arrowLine(box(0, 0, 100, 60), box(40, 0, 100, 60))).toBeNull();
        expect(Flow.arrowLine(box(0, 0, 100, 60), box(0, 0, 100, 60))).toBeNull();
    });
});

describe('Flow.shapePath', () => {
    it('desenha o losango pelos quatro pontos médios', () => {
        expect(Flow.shapePath('decision', 160, 100)).toBe('M80,1 L159,50 L80,99 L1,50 Z');
    });

    it('inclina o paralelogramo sem passar da borda', () => {
        expect(Flow.shapePath('io', 160, 80)).toBe('M25,1 L159,1 L135,79 L1,79 Z');
    });

    it('usa retângulo para forma desconhecida', () => {
        expect(Flow.shapePath(undefined, 100, 60)).toBe(Flow.shapePath('process', 100, 60));
    });
});

describe('Flow.SHAPES', () => {
    it('tem tamanhos iniciais que encaixam na grade de 20px', () => {
        for (const shape of Object.values(Flow.SHAPES)) {
            expect(shape.width % 20).toBe(0);
            expect(shape.height % 20).toBe(0);
        }
    });
});
