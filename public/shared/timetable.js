/* ============================================
   timetable.js — Grade de aulas
   Cada aula é uma matéria num dia da semana, com início, fim, local e,
   de preferência, a #tag da matéria (a mesma das notas, tarefas e provas).
   Uma linha por dia: "Física, seg e qua" vira duas aulas.
   Guardadas em commentarium_timetable e sincronizadas com a tabela timetable.
   As funções puras são testadas em tests/timetable.test.js
   ============================================ */

const Timetable = (() => {
    'use strict';

    const KEY = 'commentarium_timetable';
    const SUBJECT_MAX = 60;
    const PLACE_MAX = 60;
    const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
    const DAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

    const byStart = (a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start) || a.subject.localeCompare(b.subject);

    const sync = SyncEngine.create({
        table: 'timetable',
        localKey: KEY,
        eventName: 'timetable-changed',
        toRecord: (lesson, userId) => ({
            id: lesson.id,
            user_id: userId,
            subject: lesson.subject,
            tag: lesson.tag || '',
            weekday: lesson.weekday,
            start_time: lesson.start,
            end_time: lesson.end,
            place: lesson.place || '',
            created_at: lesson.createdAt,
            updated_at: lesson.updatedAt,
        }),
        fromRecord: (row) => ({
            id: row.id,
            subject: row.subject,
            tag: row.tag || '',
            weekday: row.weekday,
            start: row.start_time,
            end: row.end_time,
            place: row.place || '',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
        sort: byStart,
    });

    /* ---------- Puras ---------- */

    function minutes(time) {
        const [h, m] = time.split(':').map(Number);
        return h * 60 + m;
    }

    /**
     * Confere o formulário. `days` são os dias da semana (0 = domingo).
     * @returns {{ value: { subject, tag, days, start, end, place } } | { error: string }}
     */
    function validate({ subject, tag, days, start, end, place }) {
        const name = String(subject ?? '').trim();
        const where = String(place ?? '').trim();
        const from = String(start ?? '').trim();
        const to = String(end ?? '').trim();
        const weekdays = [...new Set(days || [])].map(Number).sort((a, b) => a - b);
        if (!name) return { error: 'Diga qual é a matéria' };
        if (name.length > SUBJECT_MAX) return { error: `A matéria pode ter até ${SUBJECT_MAX} caracteres` };
        if (!weekdays.length) return { error: 'Escolha pelo menos um dia' };
        if (weekdays.some(d => !Number.isInteger(d) || d < 0 || d > 6)) return { error: 'Dia da semana inválido' };
        if (!TIME_RE.test(from) || !TIME_RE.test(to)) return { error: 'Escolha a hora de início e de fim' };
        if (minutes(to) <= minutes(from)) return { error: 'A aula precisa terminar depois de começar' };
        if (where.length > PLACE_MAX) return { error: `O local pode ter até ${PLACE_MAX} caracteres` };
        const cleanTag = Exams.normalizeTag(tag);
        if (cleanTag === null) return { error: 'A tag usa letras, números, - e _, como #física' };
        return { value: { subject: name, tag: cleanTag, days: weekdays, start: from, end: to, place: where } };
    }

    /** Aulas de um dia da semana, pela hora */
    function onWeekday(lessons, weekday) {
        return lessons.filter(l => l.weekday === weekday).sort(byStart);
    }

    /**
     * A aula de agora e a próxima de hoje.
     * @param {Date} now
     * @returns {{ current: object|null, next: object|null }} com `left` (min até acabar) ou `in` (min até começar)
     */
    function status(lessons, now) {
        const nowMin = now.getHours() * 60 + now.getMinutes();
        const today = onWeekday(lessons, now.getDay());
        const current = today.find(l => minutes(l.start) <= nowMin && nowMin < minutes(l.end));
        const next = today.find(l => minutes(l.start) > nowMin);
        return {
            current: current ? { ...current, left: minutes(current.end) - nowMin } : null,
            next: next ? { ...next, in: minutes(next.start) - nowMin } : null,
        };
    }

    /** 5 → "5 min", 90 → "1 h 30" */
    function duration(mins) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        if (!h) return `${m} min`;
        return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
    }

    /** As #tags das matérias da grade, sem repetir */
    function tags(lessons) {
        return [...new Set(lessons.map(l => l.tag).filter(Boolean))].sort();
    }

    /* ---------- Gravadas ---------- */

    function getLessons() {
        return sync.readLocal();
    }

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    /** Uma aula por dia escolhido. @returns {{ lessons: object[] } | { error: string }} */
    function addLessons(fields) {
        const checked = validate(fields);
        if (checked.error) return checked;
        const { days, ...rest } = checked.value;
        const now = new Date().toISOString();
        const lessons = days.map(weekday => ({ id: newId(), ...rest, weekday, createdAt: now, updatedAt: now }));
        if (!sync.writeLocal([...getLessons(), ...lessons].sort(byStart))) return { error: 'O navegador não guardou a aula. Libere espaço e tente de novo' };
        sync.schedule();
        window.dispatchEvent(new Event('timetable-changed'));
        return { lessons };
    }

    function deleteLesson(id) {
        const lessons = getLessons();
        if (!lessons.some(l => l.id === id)) return;
        sync.writeLocal(lessons.filter(l => l.id !== id));
        sync.markDeleted(id);
        sync.schedule();
        window.dispatchEvent(new Event('timetable-changed'));
    }

    return {
        DAYS_SHORT,
        minutes,
        validate,
        onWeekday,
        status,
        duration,
        tags,
        getLessons,
        addLessons,
        deleteLesson,
        init: sync.start,
    };
})();
