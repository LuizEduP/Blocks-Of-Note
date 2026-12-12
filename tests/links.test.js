/* ============================================
   links.test.js — Vínculos entre notas e documentos (shared/links.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}

globalThis.SupabaseClient = { isAvailable: () => false };
globalThis.Auth = { getUser: () => null };
globalThis.window = new EventTarget();
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};
loadModule('sync.js', 'SyncEngine');
loadModule('links.js', 'Links');

const note = (id) => ({ kind: 'note', id });
const doc = (id) => ({ kind: 'doc', id });
const link = (from, to) => ({ id: `${from.id}-${to.id}`, from, to });

describe('Links: funções puras', () => {
    const links = [link(note('a'), doc('d')), link(note('b'), note('a')), link(note('a'), doc('d'))];

    it('linkedTo vale nos dois sentidos e não repete', () => {
        expect(Links.linkedTo(links, note('a'))).toEqual([doc('d'), note('b')]);
        expect(Links.linkedTo(links, doc('d'))).toEqual([note('a')]);
        expect(Links.linkedTo(links, note('z'))).toEqual([]);
    });

    it('nota e documento com o mesmo id são coisas diferentes', () => {
        expect(Links.linkedTo([link(note('1'), doc('1'))], note('1'))).toEqual([doc('1')]);
    });

    it('missing tira o próprio item, o que já está ligado e os repetidos', () => {
        expect(Links.missing(links, note('a'), [note('a'), doc('d'), note('c'), note('c'), doc('e')])).toEqual([note('c'), doc('e')]);
    });
});

describe('Links gravados', () => {
    beforeEach(() => store.clear());

    it('add liga vários de uma vez e avisa a página', () => {
        let events = 0;
        window.addEventListener('links-changed', () => events++);
        expect(Links.add(note('a'), [doc('d'), note('b'), note('a')])).toBe(2);
        expect(Links.add(doc('d'), [note('a')])).toBe(0);
        expect(Links.linkedTo(Links.getLinks(), note('a'))).toEqual([doc('d'), note('b')]);
        expect(events).toBe(1);
    });

    it('remove desfaz em qualquer sentido e põe na fila de apagar no servidor', () => {
        Links.add(note('a'), [doc('d')]);
        const [only] = Links.getLinks();
        Links.remove(doc('d'), note('a'));
        expect(Links.getLinks()).toEqual([]);
        expect(JSON.parse(store.get('commentarium_links_pending_deletes'))).toEqual([only.id]);
    });

    it('recusa tipo desconhecido ou sem id', () => {
        expect(() => Links.add(note('a'), [{ kind: 'task', id: '1' }])).toThrow(/inválido/);
        expect(() => Links.add({ kind: 'note', id: '' }, [doc('d')])).toThrow(/inválido/);
    });
});
