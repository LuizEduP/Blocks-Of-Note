/* ============================================
   trash.js — Lixeira
   Nota ou documento apagado vem para cá e fica 30 dias, com "Restaurar".
   Fica só neste aparelho (localStorage): o servidor já apagou o item,
   e restaurar devolve o item como novo, que sobe de novo na sincronização.
   As regras puras (fresh, daysLeft) estão em tests/trash.test.js
   ============================================ */

const Trash = (() => {
    'use strict';

    const KEY = 'commentarium_trash';
    const KEEP_DAYS = 30;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const KINDS = ['note', 'doc'];

    /** Só o que foi apagado há menos de 30 dias */
    function fresh(entries, now) {
        return entries.filter(e => now - Date.parse(e.deletedAt) < KEEP_DAYS * DAY_MS);
    }

    /** Dias até sumir de vez (1 no último dia) */
    function daysLeft(entry, now) {
        return Math.max(1, Math.ceil((Date.parse(entry.deletedAt) + KEEP_DAYS * DAY_MS - now) / DAY_MS));
    }

    function changed() {
        window.dispatchEvent(new Event('trash-changed'));
    }

    /** Mais recente primeiro; o que passou de 30 dias sai aqui */
    function list() {
        const all = Storage.safeGet(KEY, []);
        const kept = fresh(all, Date.now());
        if (kept.length !== all.length) Storage.safeSet(KEY, kept);
        return kept;
    }

    function put(kind, item) {
        if (!KINDS.includes(kind)) throw new TypeError(`Tipo de item inválido na lixeira: ${kind}`);
        const { _synced, ...clean } = item;
        const rest = list().filter(e => !(e.kind === kind && e.item.id === item.id));
        Storage.safeSet(KEY, [{ kind, item: clean, deletedAt: new Date().toISOString() }, ...rest]);
        changed();
    }

    /** Tira da lixeira e devolve o item (para restaurar), ou null */
    function take(kind, id) {
        const all = list();
        const entry = all.find(e => e.kind === kind && e.item.id === id);
        if (!entry) return null;
        Storage.safeSet(KEY, all.filter(e => e !== entry));
        changed();
        return entry.item;
    }

    function clear() {
        Storage.safeSet(KEY, []);
        changed();
    }

    return { KEEP_DAYS, fresh, daysLeft, list, put, take, clear };
})();
