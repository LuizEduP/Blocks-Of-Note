/* ============================================
   daily-note.js — Nota do dia
   Uma nota por dia, "Dia 06/12/2026", que já nasce com as tarefas de hoje,
   as atrasadas e o foco até agora. Abrir de novo no mesmo dia volta para ela.
   Precisa de Markdown, NotesStorage, TasksStorage, NoteTasks e Focus.
   template() e title() são puras e testadas em tests/daily-note.test.js
   ============================================ */

const DailyNote = (() => {
    'use strict';

    const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

    /** "2026-12-06" → "Dia 06/12/2026". É pelo título que a nota do dia é achada de novo */
    function title(dateKey) {
        const [y, m, d] = dateKey.split('-');
        return `Dia ${d}/${m}/${y}`;
    }

    /** "- Prova (14:00, Sala 204)"; a tarefa escrita numa nota leva o link para ela */
    function taskLine(task) {
        const details = [task.time, task.location, task.noteId ? `[[${task.noteTitle}]]` : ''].filter(Boolean);
        return `- ${task.title || 'Sem título'}${details.length ? ` (${details.join(', ')})` : ''}`;
    }

    function byTime(a, b) {
        return (a.time || '99:99').localeCompare(b.time || '99:99');
    }

    /**
     * Texto da nota do dia.
     * @param {string} dateKey YYYY-MM-DD
     * @param {Array} tasks Todas as tarefas (as concluídas ficam de fora)
     * @param {number} focusMinutes Minutos de foco já feitos no dia
     */
    function template(dateKey, tasks, focusMinutes) {
        const [y, m, d] = dateKey.split('-').map(Number);
        const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
        const pending = tasks.filter(t => !t.done && t.date);
        const today = pending.filter(t => t.date === dateKey).sort(byTime);
        const late = pending.filter(t => t.date < dateKey).sort((a, b) => a.date.localeCompare(b.date));

        const parts = [`# ${weekday}, ${title(dateKey).slice(4)}`, '', '## Para hoje'];
        parts.push(...(today.length ? today.map(taskLine) : ['- Nada marcado para hoje']));
        if (late.length) parts.push('', '## Atrasadas', ...late.map(taskLine));
        if (focusMinutes > 0) parts.push('', `Foco até agora: ${focusMinutes} min`);
        parts.push('', '## Anotações', '', '');
        return parts.join('\n');
    }

    /** A nota do dia: a que já existe ou uma nova. @returns {string} id da nota */
    function ensure(dateKey) {
        const wanted = Markdown.normTitle(title(dateKey));
        const existing = NotesStorage.getNotes().find(n => Markdown.normTitle(n.title) === wanted);
        if (existing) return existing.id;

        const tasks = [...TasksStorage.getTasks(), ...NoteTasks.all()];
        const minutes = Focus.minutesOn(Focus.getSessions(), dateKey);
        const note = NotesStorage.createNote();
        NotesStorage.updateNote(note.id, { title: title(dateKey), content: template(dateKey, tasks, minutes) });
        return note.id;
    }

    return { title, template, ensure };
})();
