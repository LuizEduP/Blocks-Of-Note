/* ============================================
   notes-storage-supabase.js — Notas no localStorage + Supabase
   A sincronização (merge item a item, exclusões) fica em sync.js
   ============================================ */

const NotesStorage = (() => {
    const sync = SyncEngine.create({
        table: 'notes',
        localKey: 'my_3d_notes',
        eventName: 'notes-synced',
        toRecord: (note, userId) => ({
            id: note.id,
            user_id: userId,
            title: note.title || '',
            content: note.content || '',
            created_at: note.createdAt || new Date().toISOString(),
            updated_at: note.updatedAt || new Date().toISOString(),
        }),
        fromRecord: (row) => ({
            id: row.id,
            title: row.title || '',
            content: row.content || '',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
        // Mais nova primeiro, como a página mostra
        sort: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''),
    });

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function getNotes() {
        return sync.readLocal();
    }

    function saveNotes(notes) {
        return sync.writeLocal(notes);
    }

    function createNote() {
        const notes = getNotes();
        const now = new Date().toISOString();
        const note = { id: newId(), title: '', content: '', createdAt: now, updatedAt: now };
        notes.unshift(note);
        saveNotes(notes);
        sync.schedule();
        return note;
    }

    function updateNote(id, data) {
        const notes = getNotes();
        const idx = notes.findIndex(n => n.id === id);
        if (idx === -1) return false;
        notes[idx] = { ...notes[idx], ...data, updatedAt: new Date().toISOString() };
        saveNotes(notes);
        sync.schedule();
        return true;
    }

    /** Vai para a lixeira; `trash: false` é para a nota vazia que some ao fechar */
    function deleteNoteById(id, { trash = true } = {}) {
        const notes = getNotes();
        const note = notes.find(n => n.id === id);
        if (!note) return;
        if (trash) Trash.put('note', note);
        saveNotes(notes.filter(n => n.id !== id));
        sync.markDeleted(id);
        sync.schedule();
    }

    /** Volta da lixeira como item novo: a data de agora faz ela vencer na sincronização */
    function restoreNote(note) {
        const now = new Date().toISOString();
        saveNotes([{ ...note, updatedAt: now }, ...getNotes().filter(n => n.id !== note.id)]);
        sync.unmarkDeleted(note.id);
        sync.schedule();
        window.dispatchEvent(new Event('notes-synced'));
    }

    function getNoteById(id) {
        return getNotes().find(n => n.id === id) || null;
    }

    return {
        getNotes,
        saveNotes,
        createNote,
        updateNote,
        deleteNoteById,
        restoreNote,
        getNoteById,
        syncNow: sync.syncNow,
        init: sync.start,
    };
})();
