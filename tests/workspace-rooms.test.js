/* ============================================
   workspace-rooms.test.js — Salas do Workspace em disco e miniatura (workspace-rooms.js)
   ============================================ */

import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { CODE_RE, createRoomStore, emptyRoom, fromSaved, preview } from '../workspace-rooms.js';

const dirs = [];
function tempDir() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rooms-'));
    dirs.push(dir);
    return dir;
}

afterEach(() => {
    vi.useRealTimers();
    dirs.splice(0).forEach(dir => fs.rmSync(dir, { recursive: true, force: true }));
});

describe('CODE_RE', () => {
    it('aceita só códigos que podem virar nome de arquivo', () => {
        expect(CODE_RE.test('5YN2U4')).toBe(true);
        expect(CODE_RE.test('../etc')).toBe(false);
        expect(CODE_RE.test('abc123')).toBe(false);
        expect(CODE_RE.test('A')).toBe(false);
    });
});

describe('createRoomStore', () => {
    it('grava depois da última mudança e lê de volta, sem os clientes', () => {
        vi.useFakeTimers();
        const dir = tempDir();
        const store = createRoomStore({ dir, delay: 100 });
        const room = emptyRoom();
        room.clients.add({});
        room.doc.title = 'Mapa das fases';
        store.schedule('ABC234', room);
        room.blocks.push({ id: 'b1', type: 'text', x: 0, y: 0, width: 200, height: 100, content: 'Bastilha' });
        store.schedule('ABC234', room);
        expect(store.load('ABC234')).toBeNull(); // ainda não gravou

        vi.advanceTimersByTime(100);
        const loaded = store.load('ABC234');
        expect(loaded.doc.title).toBe('Mapa das fases');
        expect(loaded.blocks).toHaveLength(1);
        expect(loaded.clients.size).toBe(0);
    });

    it('flush grava o que espera; código inválido e arquivo estragado não carregam', () => {
        const dir = tempDir();
        const store = createRoomStore({ dir, delay: 60000 });
        store.schedule('ZZZ999', emptyRoom());
        store.flush();
        expect(store.load('ZZZ999')).not.toBeNull();

        expect(store.load('../x')).toBeNull();
        fs.writeFileSync(path.join(dir, 'BAD111.json'), '{ quebrado');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(store.load('BAD111')).toBeNull();
    });
});

describe('fromSaved', () => {
    it('o que não tem a forma certa vira sala vazia', () => {
        expect(fromSaved(null).blocks).toEqual([]);
        expect(fromSaved({ blocks: 'x', doc: { title: 5 } })).toMatchObject({ blocks: [], doc: { title: 'Sem título' } });
    });
});

describe('preview', () => {
    const room = () => fromSaved({
        doc: { title: 'Mapa' },
        blocks: [
            { id: 'a', type: 'shape', shape: 'decision', x: 0, y: 0, width: 160, height: 100, content: '<b>Convenção</b>' },
            { id: 'b', type: 'image', x: 300, y: 200, width: 200, height: 200, content: 'data:image/png;base64,AAAA' },
            { id: 'c', type: 'text', x: -50, y: 10, width: 100, height: 40, content: 'x'.repeat(100) },
        ],
        arrows: [{ id: 'r1', from: 'a', to: 'b' }, { id: 'r2', from: 'a', to: 'sumiu' }],
        strokes: [
            { color: '#f9bc60', size: 3, points: Array.from({ length: 200 }, (_, i) => ({ x: i, y: 600 })) },
            { color: 'url(javascript:alert(1))', size: 99, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] },
            { color: '#fff', points: [{ x: 1, y: 1 }] },
        ],
    });

    it('blocos com texto limpo, imagem sem o conteúdo e setas entre centros', () => {
        const p = preview(room());
        expect(p.title).toBe('Mapa');
        expect(p.blocks[0]).toMatchObject({ type: 'shape', shape: 'decision', text: 'Convenção' });
        expect(p.blocks[1].text).toBe('');
        expect(JSON.stringify(p)).not.toContain('base64');
        expect(p.blocks[2].text).toHaveLength(60);
        expect(p.arrows).toEqual([{ x1: 80, y1: 50, x2: 400, y2: 300 }]);
    });

    it('traços com poucos pontos e cor segura; os limites cobrem tudo', () => {
        const p = preview(room());
        expect(p.strokes).toHaveLength(2);
        expect(p.strokes[0].points.length).toBeLessThanOrEqual(61);
        expect(p.strokes[0].points.at(-1)).toEqual([199, 600]);
        expect(p.strokes[1]).toMatchObject({ color: null, size: 24 });
        expect(p.bounds).toEqual({ x: -50, y: 0, w: 550, h: 600 });
    });

    it('quadro vazio não tem limites', () => {
        expect(preview(emptyRoom()).bounds).toBeNull();
    });
});
