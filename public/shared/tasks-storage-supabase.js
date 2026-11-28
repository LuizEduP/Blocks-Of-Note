/* ============================================
   tasks-storage-supabase.js — Tarefas no localStorage + Supabase
   A sincronização (merge item a item, exclusões) fica em sync.js
   ============================================ */

const TasksStorage = (() => {
    const sync = SyncEngine.create({
        table: 'tasks',
        localKey: 'my_3d_tasks',
        eventName: 'tasks-synced',
        toRecord: (task, userId) => ({
            id: task.id,
            user_id: userId,
            title: task.title || '',
            urgency: task.urgency || 'medium',
            date: task.date || null,
            time: task.time || null,
            location: task.location || '',
            description: task.description || '',
            done: task.done || false,
            created_at: task.createdAt || new Date().toISOString(),
            updated_at: task.updatedAt || new Date().toISOString(),
        }),
        fromRecord: (row) => ({
            id: row.id,
            title: row.title || '',
            urgency: row.urgency || 'medium',
            date: row.date || '',
            // O Postgres devolve HH:MM:SS; a página usa HH:MM
            time: row.time ? String(row.time).slice(0, 5) : '',
            location: row.location || '',
            description: row.description || '',
            done: row.done || false,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
    });

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function getTasks() {
        return sync.readLocal();
    }

    function saveTasks(tasks) {
        return sync.writeLocal(tasks);
    }

    function createTask(data = {}) {
        const tasks = getTasks();
        const now = new Date().toISOString();
        const task = {
            id: newId(),
            title: data.title || '',
            date: data.date || '',
            time: data.time || '',
            location: data.location || '',
            description: data.description || '',
            urgency: data.urgency || 'medium',
            done: data.done || false,
            createdAt: now,
            updatedAt: now,
        };
        tasks.push(task);
        saveTasks(tasks);
        sync.schedule();
        return task;
    }

    function updateTask(id, data) {
        const tasks = getTasks();
        const idx = tasks.findIndex(t => t.id === id);
        if (idx === -1) return false;
        tasks[idx] = { ...tasks[idx], ...data, updatedAt: new Date().toISOString() };
        saveTasks(tasks);
        sync.schedule();
        return true;
    }

    function deleteTaskById(id) {
        const tasks = getTasks();
        if (!tasks.some(t => t.id === id)) return;
        saveTasks(tasks.filter(t => t.id !== id));
        sync.markDeleted(id);
        sync.schedule();
    }

    function getTaskById(id) {
        return getTasks().find(t => t.id === id) || null;
    }

    return {
        getTasks,
        saveTasks,
        createTask,
        updateTask,
        deleteTaskById,
        getTaskById,
        syncNow: sync.syncNow,
        init: sync.start,
    };
})();
