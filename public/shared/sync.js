/* ============================================
   sync.js — Sincronização localStorage ↔ Supabase, item a item
   Usado por notes-storage-supabase.js e tasks-storage-supabase.js

   Antes: cada aparelho mandava a lista inteira com updated_at = agora,
   então o último a sincronizar apagava as edições dos outros, e o que
   era apagado aqui voltava na próxima leitura do servidor.

   Agora:
   - cada item vence pelo próprio updatedAt (a edição mais recente fica)
   - o que é apagado entra numa fila e é apagado também no servidor
   - item local marcado como já sincronizado (_synced) que sumiu do
     servidor foi apagado em outro aparelho, então sai daqui também
   ============================================ */

const SyncEngine = (() => {
    'use strict';

    function time(value) {
        const t = Date.parse(value || '');
        return Number.isNaN(t) ? 0 : t;
    }

    /**
     * Junta a lista local com a do servidor (as duas no formato local).
     * @param {Array} local Itens do localStorage
     * @param {Array} server Itens vindos do servidor
     * @param {Array} pendingDeletes Ids apagados aqui que o servidor ainda tem
     * @returns {{ merged: Array, toPush: Array }} Lista final e o que precisa subir
     */
    function merge(local, server, pendingDeletes = []) {
        const deleted = new Set(pendingDeletes);
        const localById = new Map(local.map(item => [item.id, item]));
        const serverIds = new Set(server.map(item => item.id));
        const merged = [];
        const toPush = [];

        for (const remote of server) {
            if (deleted.has(remote.id)) continue;
            const mine = localById.get(remote.id);
            if (mine && time(mine.updatedAt) > time(remote.updatedAt)) {
                merged.push({ ...mine, _synced: true });
                toPush.push(mine);
            } else {
                merged.push({ ...remote, _synced: true });
            }
        }

        for (const mine of local) {
            if (serverIds.has(mine.id) || deleted.has(mine.id)) continue;
            if (mine._synced) continue; // estava no servidor e sumiu: apagado em outro aparelho
            // Cópia: depois do envio o item ganha _synced sem mexer na lista original
            merged.push({ ...mine });
            toPush.push(mine);
        }

        return { merged, toPush };
    }

    /**
     * Cria a sincronização de uma tabela.
     * @param {object} options
     * @param {string} options.table Tabela no Supabase
     * @param {string} options.localKey Chave no localStorage
     * @param {string} options.eventName Evento disparado em window quando os dados mudam
     * @param {(item: object, userId: string) => object} options.toRecord Item local → linha da tabela
     * @param {(row: object) => object} options.fromRecord Linha da tabela → item local
     * @param {(a: object, b: object) => number} [options.sort] Ordem da lista depois de juntar
     */
    function create({ table, localKey, eventName, toRecord, fromRecord, sort }) {
        const pendingKey = `${localKey}_pending_deletes`;
        let version = 0;
        let running = false;
        let runAgain = false;
        let timer = null;

        function userId() {
            return Auth.getUser()?.sub || null;
        }

        function readLocal() {
            return Storage.safeGet(localKey, []);
        }

        function writeLocal(items) {
            version++;
            return Storage.safeSet(localKey, items);
        }

        function markDeleted(id) {
            const pending = Storage.safeGet(pendingKey, []);
            if (!pending.includes(id)) {
                pending.push(id);
                Storage.safeSet(pendingKey, pending);
            }
        }

        /** O item voltou (lixeira): não apaga mais no servidor */
        function unmarkDeleted(id) {
            const pending = Storage.safeGet(pendingKey, []);
            if (pending.includes(id)) Storage.safeSet(pendingKey, pending.filter(p => p !== id));
        }

        async function pushDeletes(sb) {
            const pending = Storage.safeGet(pendingKey, []);
            if (pending.length === 0) return [];
            const { error } = await sb.from(table).delete().in('id', pending);
            if (error) {
                console.warn(`[sync:${table}] não consegui apagar no servidor, tento de novo depois`, error);
                return pending;
            }
            // Só tira da fila o que foi enviado (algo pode ter sido apagado no meio)
            const left = Storage.safeGet(pendingKey, []).filter(id => !pending.includes(id));
            Storage.safeSet(pendingKey, left);
            return left;
        }

        async function run() {
            const sb = SupabaseClient.getClient();
            const uid = userId();
            if (!sb || !uid) return;

            const startVersion = version;
            const pending = await pushDeletes(sb);

            const { data, error } = await sb.from(table).select('*').eq('user_id', uid);
            if (error || !Array.isArray(data)) {
                console.warn(`[sync:${table}] não consegui ler o servidor`, error);
                return;
            }

            const before = readLocal();
            const { merged, toPush } = merge(before, data.map(fromRecord), pending);

            if (toPush.length > 0) {
                const { error: pushError } = await sb.from(table)
                    .upsert(toPush.map(item => toRecord(item, uid)), { onConflict: 'id' });
                if (pushError) {
                    console.warn(`[sync:${table}] não consegui enviar, tento de novo depois`, pushError);
                } else {
                    const pushed = new Set(toPush.map(item => item.id));
                    merged.forEach(item => { if (pushed.has(item.id)) item._synced = true; });
                }
            }

            // Alguém editou enquanto a rede respondia: não sobrescreve, sincroniza de novo
            if (version !== startVersion) {
                schedule();
                return;
            }

            if (sort) merged.sort(sort);
            if (JSON.stringify(merged) !== JSON.stringify(before)) {
                writeLocal(merged);
                window.dispatchEvent(new Event(eventName));
            }
        }

        /** Sincroniza agora (uma execução por vez; pedidos no meio viram mais uma rodada) */
        async function syncNow() {
            if (!SupabaseClient.isAvailable() || !userId()) return;
            if (running) { runAgain = true; return; }
            running = true;
            try {
                await run();
            } catch (e) {
                console.warn(`[sync:${table}] falhou`, e);
            } finally {
                running = false;
                if (runAgain) { runAgain = false; schedule(); }
            }
        }

        /** Junta várias edições seguidas numa sincronização só */
        function schedule(delay = 800) {
            clearTimeout(timer);
            timer = setTimeout(syncNow, delay);
        }

        function start() {
            schedule(1000);
            setInterval(syncNow, 30000);
            window.addEventListener('online', () => schedule());
        }

        return { readLocal, writeLocal, markDeleted, unmarkDeleted, schedule, syncNow, start };
    }

    return { merge, create };
})();
