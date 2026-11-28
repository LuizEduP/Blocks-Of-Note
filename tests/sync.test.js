/* ============================================
   sync.test.js — Testes de shared/sync.js
   merge(): as regras puras
   create(): o fluxo completo contra um Supabase falso em memória
   ============================================ */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- Ambiente de navegador mínimo ---

const localStorageMock = (() => {
    let store = {};
    return {
        getItem: (key) => store[key] ?? null,
        setItem: (key, value) => { store[key] = String(value); },
        removeItem: (key) => { delete store[key]; },
        clear: () => { store = {}; },
    };
})();
Object.defineProperty(global, 'localStorage', { value: localStorageMock });
global.window = { dispatchEvent: vi.fn(), addEventListener: vi.fn() };
global.Auth = { getUser: () => ({ sub: 'user-1' }) };
let fakeDb = null;
global.SupabaseClient = { isAvailable: () => true, getClient: () => fakeDb.client };
vi.spyOn(console, 'warn').mockImplementation(() => {});

function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}
loadModule('storage.js', 'Storage');
loadModule('sync.js', 'SyncEngine');

// --- Supabase falso: guarda linhas em memória e registra as chamadas ---

function fakeSupabase(rows, { failSelect = false } = {}) {
    const db = { rows: rows.map(r => ({ ...r })), calls: [] };
    db.client = {
        from: () => ({
            delete: () => ({
                in: async (_column, ids) => {
                    db.calls.push(['delete', [...ids]]);
                    db.rows = db.rows.filter(r => !ids.includes(r.id));
                    return { error: null };
                },
            }),
            select: () => ({
                eq: async () => (failSelect
                    ? { data: null, error: { message: 'sem rede' } }
                    : { data: db.rows.map(r => ({ ...r })), error: null }),
            }),
            upsert: async (records) => {
                db.calls.push(['upsert', records.map(r => r.id)]);
                records.forEach(rec => {
                    const i = db.rows.findIndex(r => r.id === rec.id);
                    if (i >= 0) db.rows[i] = rec; else db.rows.push(rec);
                });
                return { error: null };
            },
        }),
    };
    return db;
}

const KEY = 'test_notes';

function makeEngine() {
    return SyncEngine.create({
        table: 'notes',
        localKey: KEY,
        eventName: 'notes-synced',
        toRecord: (n, userId) => ({ id: n.id, user_id: userId, title: n.title, updated_at: n.updatedAt }),
        fromRecord: (r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }),
    });
}

const T1 = '2026-11-28T10:00:00.000Z';
const T2 = '2026-11-28T11:00:00.000Z';

// --- merge() ---

describe('SyncEngine.merge', () => {
    it('traz o que só existe no servidor e marca como sincronizado', () => {
        const { merged, toPush } = SyncEngine.merge([], [{ id: 'a', title: 'A', updatedAt: T1 }]);
        expect(merged).toEqual([{ id: 'a', title: 'A', updatedAt: T1, _synced: true }]);
        expect(toPush).toEqual([]);
    });

    it('a edição local mais nova vence e sobe', () => {
        const local = [{ id: 'a', title: 'Nova', updatedAt: T2, _synced: true }];
        const server = [{ id: 'a', title: 'Velha', updatedAt: T1 }];
        const { merged, toPush } = SyncEngine.merge(local, server);
        expect(merged[0].title).toBe('Nova');
        expect(toPush.map(i => i.id)).toEqual(['a']);
    });

    it('a edição do servidor mais nova vence e nada sobe', () => {
        const local = [{ id: 'a', title: 'Velha', updatedAt: T1, _synced: true }];
        const server = [{ id: 'a', title: 'Nova', updatedAt: T2 }];
        const { merged, toPush } = SyncEngine.merge(local, server);
        expect(merged[0].title).toBe('Nova');
        expect(toPush).toEqual([]);
    });

    it('item criado aqui e ainda não enviado fica e sobe', () => {
        const local = [{ id: 'b', title: 'Offline', updatedAt: T1 }];
        const { merged, toPush } = SyncEngine.merge(local, []);
        expect(merged.map(i => i.id)).toEqual(['b']);
        expect(toPush.map(i => i.id)).toEqual(['b']);
    });

    it('item já sincronizado que sumiu do servidor foi apagado em outro aparelho', () => {
        const local = [{ id: 'a', title: 'A', updatedAt: T1, _synced: true }];
        const { merged, toPush } = SyncEngine.merge(local, []);
        expect(merged).toEqual([]);
        expect(toPush).toEqual([]);
    });

    it('item apagado aqui não volta mesmo se o servidor ainda o tiver', () => {
        const { merged } = SyncEngine.merge([], [{ id: 'a', title: 'A', updatedAt: T1 }], ['a']);
        expect(merged).toEqual([]);
    });
});

// --- create(): fluxo completo ---

describe('SyncEngine.create', () => {
    beforeEach(() => {
        localStorage.clear();
        window.dispatchEvent.mockClear();
    });

    it('apagar uma nota apaga no servidor e ela não volta', async () => {
        fakeDb = fakeSupabase([{ id: 'a', user_id: 'user-1', title: 'A', updated_at: T1 }]);
        const engine = makeEngine();
        localStorage.setItem(KEY, JSON.stringify([{ id: 'a', title: 'A', updatedAt: T1, _synced: true }]));

        engine.writeLocal([]);
        engine.markDeleted('a');
        await engine.syncNow();

        expect(fakeDb.calls).toContainEqual(['delete', ['a']]);
        expect(fakeDb.rows).toEqual([]);
        expect(JSON.parse(localStorage.getItem(KEY))).toEqual([]);
        expect(JSON.parse(localStorage.getItem(`${KEY}_pending_deletes`))).toEqual([]);
    });

    it('não sobrescreve a edição mais nova feita em outro aparelho', async () => {
        fakeDb = fakeSupabase([{ id: 'a', user_id: 'user-1', title: 'Editada no celular', updated_at: T2 }]);
        const engine = makeEngine();
        localStorage.setItem(KEY, JSON.stringify([{ id: 'a', title: 'Versão antiga', updatedAt: T1, _synced: true }]));

        await engine.syncNow();

        expect(fakeDb.calls.filter(c => c[0] === 'upsert')).toEqual([]);
        expect(fakeDb.rows[0].title).toBe('Editada no celular');
        expect(JSON.parse(localStorage.getItem(KEY))[0].title).toBe('Editada no celular');
        expect(window.dispatchEvent).toHaveBeenCalled();
    });

    it('nota criada sem rede sobe na próxima sincronização', async () => {
        fakeDb = fakeSupabase([]);
        const engine = makeEngine();
        localStorage.setItem(KEY, JSON.stringify([{ id: 'b', title: 'Offline', updatedAt: T1 }]));

        await engine.syncNow();

        expect(fakeDb.rows.map(r => r.id)).toEqual(['b']);
        expect(JSON.parse(localStorage.getItem(KEY))[0]._synced).toBe(true);
    });

    it('se não conseguir ler o servidor, não mexe em nada local', async () => {
        fakeDb = fakeSupabase([], { failSelect: true });
        const engine = makeEngine();
        const local = [{ id: 'a', title: 'A', updatedAt: T1, _synced: true }];
        localStorage.setItem(KEY, JSON.stringify(local));

        await engine.syncNow();

        expect(JSON.parse(localStorage.getItem(KEY))).toEqual(local);
        expect(window.dispatchEvent).not.toHaveBeenCalled();
    });
});
