/* ============================================
   history.js — Histórico de versões de notas e documentos
   Guarda neste aparelho (IndexedDB) como o texto estava ao abrir e
   como ficou em cada vez que foi editado, para ver e restaurar depois.
   addVersion() é puro e testado em tests/history.test.js; o resto, no e2e
   ============================================ */

const VersionHistory = (() => {
    'use strict';

    const DB_NAME = 'commentarium-history';
    const STORE = 'versions';
    const MAX_VERSIONS = 30;

    /**
     * Junta a versão nova à lista (a mais nova primeiro).
     * - Igual à última: nada muda.
     * - Da mesma edição (mesmo `session`) que a última: troca a última, para
     *   cada vez que a pessoa abre e escreve virar uma versão só, não uma por tecla.
     * - Fica no máximo MAX_VERSIONS.
     * @param {Array<{ at, title, content, session }>} versions
     * @param {{ title: string, content: string }} snap
     * @param {string|null} session null = um retrato que nunca se junta a outro (ao abrir)
     * @returns {Array|null} a lista nova, ou null se nada mudou
     */
    function addVersion(versions, snap, session, now = new Date()) {
        const last = versions[0];
        if (last && last.title === snap.title && last.content === snap.content) return null;
        const version = { at: now.toISOString(), title: snap.title, content: snap.content, session };
        const rest = last && session && last.session === session ? versions.slice(1) : versions;
        return [version, ...rest].slice(0, MAX_VERSIONS);
    }

    let dbPromise = null;

    function openDb() {
        if (!dbPromise) {
            dbPromise = new Promise((resolve, reject) => {
                const request = indexedDB.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            // Falhou uma vez (aba privada, disco cheio): a próxima tentativa abre de novo
            dbPromise.catch(() => { dbPromise = null; });
        }
        return dbPromise;
    }

    async function run(mode, action) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const request = action(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(request?.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    }

    const keyOf = (ref) => `${ref.kind}:${ref.id}`;

    async function read(ref) {
        const record = await run('readonly', store => store.get(keyOf(ref)));
        return record?.versions || [];
    }

    // Uma gravação por vez: duas seguidas leriam a mesma lista e uma perderia a outra
    let queue = Promise.resolve();

    /** @returns {Promise<Array<{ at, title, content }>>} a mais nova primeiro, já com o que estava para gravar */
    async function list(ref) {
        await queue;
        return read(ref);
    }

    /**
     * Guarda como o texto está agora. Texto vazio não entra.
     * Erros vão para o console: o histórico é um extra, não pode travar quem está escrevendo.
     */
    function record(ref, snap, session = null) {
        if (!snap.title.trim() && !snap.content.trim()) return queue;
        queue = queue.then(async () => {
            const next = addVersion(await read(ref), snap, session);
            if (next) await run('readwrite', store => store.put({ key: keyOf(ref), versions: next }));
        }).catch(err => console.error('O histórico não gravou:', err));
        return queue;
    }

    /** Uma marca para cada vez que a pessoa abre e edita */
    function newSession() {
        return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    }

    return { MAX_VERSIONS, addVersion, list, record, newSession };
})();
