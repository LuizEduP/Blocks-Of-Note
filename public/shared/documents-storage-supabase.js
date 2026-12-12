/* ============================================
   documents-storage-supabase.js — Documentos no localStorage + Supabase
   Conteúdo em Markdown. A sincronização fica em sync.js (tabela documents)
   ============================================ */

const DocsStorage = (() => {
    const sync = SyncEngine.create({
        table: 'documents',
        localKey: 'commentarium_documents',
        eventName: 'documents-synced',
        toRecord: (doc, userId) => ({
            id: doc.id,
            user_id: userId,
            title: doc.title || '',
            content: doc.content || '',
            created_at: doc.createdAt || new Date().toISOString(),
            updated_at: doc.updatedAt || new Date().toISOString(),
        }),
        fromRecord: (row) => ({
            id: row.id,
            title: row.title || '',
            content: row.content || '',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
        sort: Documents.byUpdated,
    });

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    /** Editado por último primeiro */
    function getDocs() {
        return sync.readLocal().sort(Documents.byUpdated);
    }

    function getDocById(id) {
        return getDocs().find(d => d.id === id) || null;
    }

    function createDoc() {
        const docs = getDocs();
        const now = new Date().toISOString();
        const doc = { id: newId(), title: '', content: '', createdAt: now, updatedAt: now };
        docs.unshift(doc);
        sync.writeLocal(docs);
        sync.schedule();
        return doc;
    }

    /** @returns {boolean} false se o documento não existe ou o navegador não guardou */
    function updateDoc(id, data) {
        const docs = getDocs();
        const idx = docs.findIndex(d => d.id === id);
        if (idx === -1) return false;
        docs[idx] = { ...docs[idx], ...data, updatedAt: new Date().toISOString() };
        docs.sort(Documents.byUpdated);
        if (!sync.writeLocal(docs)) return false;
        sync.schedule();
        return true;
    }

    /** Vai para a lixeira; `trash: false` é para o documento vazio que some ao fechar */
    function deleteDocById(id, { trash = true } = {}) {
        const docs = getDocs();
        const doc = docs.find(d => d.id === id);
        if (!doc) return;
        if (trash) Trash.put('doc', doc);
        sync.writeLocal(docs.filter(d => d.id !== id));
        sync.markDeleted(id);
        sync.schedule();
    }

    /** Volta da lixeira como item novo: a data de agora faz ele vencer na sincronização */
    function restoreDoc(doc) {
        const now = new Date().toISOString();
        sync.writeLocal([{ ...doc, updatedAt: now }, ...getDocs().filter(d => d.id !== doc.id)].sort(Documents.byUpdated));
        sync.unmarkDeleted(doc.id);
        sync.schedule();
        window.dispatchEvent(new Event('documents-synced'));
    }

    return { getDocs, getDocById, createDoc, updateDoc, deleteDocById, restoreDoc, init: sync.start };
})();
