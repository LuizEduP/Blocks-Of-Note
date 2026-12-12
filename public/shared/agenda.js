/* ============================================
   agenda.js — Datas da agenda (Tarefas e Hub)
   Confere os campos de uma tarefa editada, monta a semana e separa
   tarefas, provas e aulas por dia. Funções puras, testadas em tests/agenda.test.js
   ============================================ */

const Agenda = (() => {
    'use strict';

    const TITLE_MAX = 200;
    const LOCATION_MAX = 200;
    const DESCRIPTION_MAX = 1000;
    const URGENCIES = ['low', 'medium', 'high', 'extra'];
    const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
    const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

    function parseKey(key) {
        const [y, m, d] = key.split('-').map(Number);
        return new Date(y, m - 1, d);
    }

    function toKey(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    /** "2026-02-31" não existe: a data montada tem de voltar igual */
    function isDateKey(key) {
        return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && toKey(parseKey(key)) === key;
    }

    function addDays(key, days) {
        const date = parseKey(key);
        date.setDate(date.getDate() + days);
        return toKey(date);
    }

    /**
     * Confere a tarefa editada. Hora sem data não faz sentido na agenda.
     * @returns {{ value: { title, date, time, location, description, urgency } } | { error: string }}
     */
    function cleanTask(fields) {
        const title = String(fields.title ?? '').trim();
        const date = String(fields.date ?? '').trim();
        const time = String(fields.time ?? '').trim().slice(0, 5);
        const location = String(fields.location ?? '').trim();
        const description = String(fields.description ?? '').trim();
        const urgency = fields.urgency;

        if (!title) return { error: 'A tarefa precisa de um título' };
        if (title.length > TITLE_MAX) return { error: `O título passa de ${TITLE_MAX} caracteres` };
        if (date && !isDateKey(date)) return { error: 'Essa data não existe' };
        if (time && !TIME_RE.test(time)) return { error: 'Hora inválida' };
        if (time && !date) return { error: 'Escolha a data para pôr um horário' };
        if (location.length > LOCATION_MAX) return { error: `O local passa de ${LOCATION_MAX} caracteres` };
        if (description.length > DESCRIPTION_MAX) return { error: `A descrição passa de ${DESCRIPTION_MAX} caracteres` };
        if (!URGENCIES.includes(urgency)) return { error: 'Urgência inválida' };
        return { value: { title, date, time, location, description, urgency } };
    }

    /** Atalhos de remarcar, a partir de hoje */
    function quickDates(today) {
        return [
            { label: 'Hoje', date: today },
            { label: 'Amanhã', date: addDays(today, 1) },
            { label: 'Daqui a 1 semana', date: addDays(today, 7) },
            { label: 'Sem data', date: '' },
        ];
    }

    /** Domingo da semana do dia, como no calendário do Hub */
    function weekStart(key) {
        return addDays(key, -parseKey(key).getDay());
    }

    function weekDays(startKey) {
        return Array.from({ length: 7 }, (_, i) => addDays(startKey, i));
    }

    /** "6 a 12 dez", "29 nov a 5 dez" */
    function weekLabel(startKey) {
        const start = parseKey(startKey);
        const end = parseKey(addDays(startKey, 6));
        const startText = start.getMonth() === end.getMonth() ? `${start.getDate()}` : `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}`;
        return `${startText} a ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]}`;
    }

    /** "segunda, 7 dez" */
    function dayLabel(key) {
        const date = parseKey(key);
        return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
    }

    /** Com hora primeiro, pela hora; depois as sem hora, pelo título */
    function byTime(a, b) {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return (a.title || '').localeCompare(b.title || '');
    }

    /**
     * O que cai em cada dia. As aulas (grade, shared/timetable.js) valem pelo dia da semana.
     * @returns {Array<{ date: string, tasks: Array, exams: Array, lessons: Array }>} na ordem de `days`
     */
    function byDay(tasks, exams, days, lessons = []) {
        return days.map(date => ({
            date,
            tasks: tasks.filter(t => t.date === date).sort(byTime),
            exams: exams.filter(e => e.date === date),
            lessons: lessons.filter(l => l.weekday === parseKey(date).getDay()).sort((a, b) => a.start.localeCompare(b.start)),
        }));
    }

    /**
     * A linha do tempo de um dia (Hub): aulas e tarefas juntas pela hora.
     * As tarefas sem hora vêm no fim, na ordem do título.
     * @returns {Array<{ kind: 'lesson' | 'task', time: string, item: object }>}
     */
    function timeline(tasks, lessons) {
        const timed = [
            ...lessons.map(l => ({ kind: 'lesson', time: l.start, item: l })),
            ...tasks.filter(t => t.time).map(t => ({ kind: 'task', time: t.time.slice(0, 5), item: t })),
        ].sort((a, b) => a.time.localeCompare(b.time) || (a.kind === 'lesson' ? -1 : 1));
        const untimed = tasks.filter(t => !t.time).sort(byTime).map(t => ({ kind: 'task', time: '', item: t }));
        return [...timed, ...untimed];
    }

    /** Pendentes com data antes de hoje, a mais antiga primeiro */
    function overdue(tasks, today) {
        return tasks.filter(t => !t.done && t.date && t.date < today).sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b));
    }

    return { isDateKey, addDays, cleanTask, quickDates, weekStart, weekDays, weekLabel, dayLabel, byDay, timeline, overdue };
})();
