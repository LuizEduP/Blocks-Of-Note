/* ============================================
   links.js — Vínculos entre notas e documentos
   Um vínculo liga duas coisas, nos dois sentidos: ligar a nota A ao
   documento B faz B aparecer nos vínculos de A e A nos de B.
   Fica fora do texto (o [[título]] no texto continua valendo, à parte).
   Sincroniza com a tabela `links`. Funções puras em tests/links.test.js
   ============================================ */

const Links = (() => {
    'use strict';

    const KINDS = ['note', 'doc'];

    const sync = SyncEngine.create({
        table: 'links',
        localKey: 'commentarium_links',
        eventName: 'links-changed',
        toRecord: (link, userId) => ({
            id: link.id,
            user_id: userId,
            from_kind: link.from.kind,
            from_id: link.from.id,
            to_kind: link.to.kind,
            to_id: link.to.id,
            created_at: link.createdAt,
            updated_at: link.updatedAt,
        }),
        fromRecord: (row) => ({
            id: row.id,
            from: { kind: row.from_kind, id: row.from_id },
            to: { kind: row.to_kind, id: row.to_id },
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
    });

    /** "note:abc" — o mesmo item tem sempre a mesma chave */
    function key(ref) {
        return `${ref.kind}:${ref.id}`;
    }

    function same(a, b) {
        return a.kind === b.kind && String(a.id) === String(b.id);
    }

    function touches(link, ref) {
        return same(link.from, ref) || same(link.to, ref);
    }

    /** As outras pontas dos vínculos de `ref`, sem repetir, na ordem em que foram ligadas */
    function linkedTo(links, ref) {
        const seen = new Set();
        const found = [];
        links.forEach(link => {
            if (!touches(link, ref)) return;
            const other = same(link.from, ref) ? link.to : link.from;
            if (seen.has(key(other))) return;
            seen.add(key(other));
            found.push(other);
        });
        return found;
    }

    /** Dos alvos escolhidos, os que ainda não estão ligados a `from` (nem são ele mesmo) */
    function missing(links, from, targets) {
        const linked = new Set(linkedTo(links, from).map(key));
        const seen = new Set();
        return targets.filter(t => {
            const k = key(t);
            if (same(t, from) || linked.has(k) || seen.has(k)) return false;
            seen.add(k);
            return true;
        });
    }

    function check(ref) {
        if (!KINDS.includes(ref?.kind) || ref.id === undefined || ref.id === null || ref.id === '') {
            throw new TypeError(`Vínculo inválido: ${JSON.stringify(ref)}`);
        }
    }

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function getLinks() {
        return sync.readLocal();
    }

    function changed() {
        sync.schedule();
        window.dispatchEvent(new Event('links-changed'));
    }

    /**
     * Liga `from` a vários de uma vez.
     * @returns {number} quantos vínculos novos entraram
     */
    function add(from, targets) {
        check(from);
        targets.forEach(check);
        const links = getLinks();
        const fresh = missing(links, from, targets);
        if (!fresh.length) return 0;
        const now = new Date().toISOString();
        const created = fresh.map(to => ({ id: newId(), from: { kind: from.kind, id: String(from.id) }, to: { kind: to.kind, id: String(to.id) }, createdAt: now, updatedAt: now }));
        if (!sync.writeLocal([...links, ...created])) throw new Error('O navegador não guardou os vínculos');
        changed();
        return created.length;
    }

    /** Desfaz o vínculo entre `a` e `b`, seja qual for o sentido em que foi feito */
    function remove(a, b) {
        const links = getLinks();
        const gone = links.filter(l => touches(l, a) && touches(l, b));
        if (!gone.length) return;
        sync.writeLocal(links.filter(l => !gone.includes(l)));
        gone.forEach(l => sync.markDeleted(l.id));
        changed();
    }

    return { key, same, linkedTo, missing, getLinks, add, remove, init: sync.start };
})();
