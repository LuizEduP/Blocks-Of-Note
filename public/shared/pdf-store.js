/* ============================================
   pdf-store.js — O PDF de cada nota, guardado neste aparelho
   Um PDF por nota no IndexedDB (cabe muito mais que o localStorage).
   Não vai para o servidor: em outro aparelho a nota abre sem o PDF.
   check() é puro e testado em tests/pdf-store.test.js; o resto, no e2e
   ============================================ */

const PdfStore = (() => {
    'use strict';

    const DB_NAME = 'commentarium-pdfs';
    const STORE = 'pdfs';
    const MAX_BYTES = 50 * 1024 * 1024;
    // Todo PDF começa com "%PDF-"; a extensão e o tipo do arquivo podem mentir
    const MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];

    /**
     * Confere o arquivo antes de guardar.
     * @param {{ size: number }} file
     * @param {Uint8Array} header Os primeiros bytes do arquivo
     * @returns {{ error: string } | { ok: true }}
     */
    function check(file, header) {
        if (!file.size) return { error: 'O arquivo está vazio' };
        if (file.size > MAX_BYTES) return { error: `O PDF passa de ${MAX_BYTES / 1024 / 1024} MB` };
        if (!MAGIC.every((byte, i) => header[i] === byte)) return { error: 'Esse arquivo não é um PDF' };
        return { ok: true };
    }

    let dbPromise = null;

    function openDb() {
        if (!dbPromise) {
            dbPromise = new Promise((resolve, reject) => {
                const request = indexedDB.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'noteId' });
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            // Falhou uma vez (aba privada, disco cheio): a próxima tentativa abre de novo
            dbPromise.catch(() => { dbPromise = null; });
        }
        return dbPromise;
    }

    /** Roda `action(store)` numa transação e devolve o resultado do pedido */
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

    /**
     * Guarda o PDF da nota (troca o que havia).
     * @param {string} noteId
     * @param {File} file
     * @returns {Promise<{ record: object } | { error: string }>}
     */
    async function save(noteId, file) {
        const header = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer());
        const result = check(file, header);
        if (result.error) return result;
        const record = { noteId, name: file.name || 'documento.pdf', size: file.size, blob: file, page: 1, addedAt: new Date().toISOString() };
        await run('readwrite', store => store.put(record));
        return { record };
    }

    /** @returns {Promise<object | null>} { noteId, name, size, blob, page, addedAt } */
    async function get(noteId) {
        return (await run('readonly', store => store.get(noteId))) || null;
    }

    /** Lembra a página em que parou */
    async function setPage(noteId, page) {
        const record = await get(noteId);
        if (record) await run('readwrite', store => store.put({ ...record, page }));
    }

    async function remove(noteId) {
        await run('readwrite', store => store.delete(noteId));
    }

    return { MAX_BYTES, check, save, get, setPage, remove };
})();
