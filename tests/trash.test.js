/* ============================================
   trash.test.js — Lixeira (shared/trash.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/trash.js'), 'utf-8');

globalThis.window = new EventTarget();
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};
eval(code.replace('const Trash =', 'globalThis.Trash ='));

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-12T12:00:00Z');
const at = (daysAgo) => new Date(NOW - daysAgo * DAY).toISOString();

describe('Trash.fresh e daysLeft', () => {
    it('some depois de 30 dias', () => {
        const entries = [{ deletedAt: at(1) }, { deletedAt: at(29.9) }, { deletedAt: at(30) }];
        expect(Trash.fresh(entries, NOW)).toHaveLength(2);
    });

    it('conta os dias que faltam, no mínimo 1', () => {
        expect(Trash.daysLeft({ deletedAt: at(0) }, NOW)).toBe(30);
        expect(Trash.daysLeft({ deletedAt: at(10.5) }, NOW)).toBe(20);
        expect(Trash.daysLeft({ deletedAt: at(29.99) }, NOW)).toBe(1);
    });
});

describe('Trash gravada', () => {
    beforeEach(() => store.clear());

    it('põe sem a marca de sincronizado, mais recente primeiro, sem repetir', () => {
        Trash.put('note', { id: 'a', title: 'A', _synced: true });
        Trash.put('doc', { id: 'b', title: 'B' });
        Trash.put('note', { id: 'a', title: 'A de novo' });
        expect(Trash.list().map(e => [e.kind, e.item])).toEqual([
            ['note', { id: 'a', title: 'A de novo' }],
            ['doc', { id: 'b', title: 'B' }],
        ]);
    });

    it('take devolve o item e tira da lista; clear esvazia', () => {
        Trash.put('note', { id: 'a', title: 'A' });
        Trash.put('doc', { id: 'a', title: 'Doc com o mesmo id' });
        expect(Trash.take('doc', 'a')).toEqual({ id: 'a', title: 'Doc com o mesmo id' });
        expect(Trash.take('doc', 'a')).toBeNull();
        expect(Trash.list()).toHaveLength(1);
        Trash.clear();
        expect(Trash.list()).toEqual([]);
    });

    it('recusa tipo desconhecido', () => {
        expect(() => Trash.put('task', { id: 'x' })).toThrow(/inválido/);
    });
});
