/* ============================================
   exams.js — Provas (modo prova)
   Cada prova tem nome, data e, de preferência, a #tag da matéria.
   Na semana da prova (até WINDOW_DAYS dias antes), os cartões das notas
   com a tag entram na revisão todo dia e as tarefas com a tag sobem.
   Guardadas em commentarium_exams e sincronizadas com a tabela exams.
   As funções puras são testadas em tests/exams.test.js
   ============================================ */

const Exams = (() => {
    'use strict';

    const KEY = 'commentarium_exams';
    const WINDOW_DAYS = 7;
    const TITLE_MAX = 80;
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    // A mesma forma das #tags das notas (markdown.js): pelo menos uma letra
    const TAG_RE = /^[\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*$/u;

    const byDate = (a, b) => a.date.localeCompare(b.date);

    const sync = SyncEngine.create({
        table: 'exams',
        localKey: KEY,
        eventName: 'exams-changed',
        toRecord: (exam, userId) => ({
            id: exam.id,
            user_id: userId,
            title: exam.title,
            date: exam.date,
            tag: exam.tag || '',
            created_at: exam.createdAt,
            updated_at: exam.updatedAt,
        }),
        fromRecord: (row) => ({
            id: row.id,
            title: row.title,
            date: row.date,
            tag: row.tag || '',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        }),
        sort: byDate,
    });

    /* ---------- Puras ---------- */

    /** Dias inteiros de `from` até `to` (YYYY-MM-DD), sem tropeçar no horário de verão */
    function daysBetween(from, to) {
        const [y1, m1, d1] = from.split('-').map(Number);
        const [y2, m2, d2] = to.split('-').map(Number);
        return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    }

    function validDateKey(key) {
        if (!DATE_RE.test(key || '')) return false;
        const [y, m, d] = key.split('-').map(Number);
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
    }

    /** "#Cálculo " → "cálculo". Vazio fica vazio; @returns {string|null} null se não serve como tag */
    function normalizeTag(raw) {
        const tag = String(raw || '').trim().replace(/^#/, '').toLowerCase();
        if (!tag) return '';
        return TAG_RE.test(tag) ? tag : null;
    }

    /** Confere o que veio do formulário. @returns {{ value: object } | { error: string }} */
    function validate({ title, date, tag }) {
        const name = String(title || '').trim();
        if (!name) return { error: 'Dê um nome para o prazo' };
        if (name.length > TITLE_MAX) return { error: `O nome pode ter até ${TITLE_MAX} caracteres` };
        if (!validDateKey(date)) return { error: 'Escolha a data do prazo' };
        const cleanTag = normalizeTag(tag);
        if (cleanTag === null) return { error: 'A tag usa letras, números, - e _, como #cálculo' };
        return { value: { title: name, date, tag: cleanTag } };
    }

    /** Provas de hoje em diante, a mais próxima primeiro, com `days` = dias que faltam */
    function upcoming(exams, today) {
        return exams
            .filter(e => e.date >= today)
            .map(e => ({ ...e, days: daysBetween(today, e.date) }))
            .sort(byDate);
    }

    /** Provas com tag na semana que vem (contando hoje): é a matéria delas que vem primeiro */
    function inWindow(exams, today) {
        return upcoming(exams, today).filter(e => e.tag && e.days <= WINDOW_DAYS);
    }

    function activeTags(exams, today) {
        return new Set(inWindow(exams, today).map(e => e.tag));
    }

    /** A prova da semana mais próxima entre as tags dadas, ou null */
    function examForTags(tags, exams, today) {
        return inWindow(exams, today).find(e => tags.includes(e.tag)) || null;
    }

    /** 0 → "hoje", 1 → "amanhã", 5 → "em 5 dias" */
    function countdown(days) {
        if (days === 0) return 'hoje';
        if (days === 1) return 'amanhã';
        return `em ${days} dias`;
    }

    /* ---------- Gravadas ---------- */

    function getExams() {
        return sync.readLocal();
    }

    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    /** @returns {{ exam: object } | { error: string }} */
    function addExam(fields) {
        const checked = validate(fields);
        if (checked.error) return checked;
        const now = new Date().toISOString();
        const exam = { id: newId(), ...checked.value, createdAt: now, updatedAt: now };
        sync.writeLocal([...getExams(), exam].sort(byDate));
        sync.schedule();
        window.dispatchEvent(new Event('exams-changed'));
        return { exam };
    }

    function deleteExam(id) {
        const exams = getExams();
        if (!exams.some(e => e.id === id)) return;
        sync.writeLocal(exams.filter(e => e.id !== id));
        sync.markDeleted(id);
        sync.schedule();
        window.dispatchEvent(new Event('exams-changed'));
    }

    return {
        WINDOW_DAYS,
        daysBetween,
        normalizeTag,
        validate,
        upcoming,
        activeTags,
        examForTags,
        countdown,
        getExams,
        addExam,
        deleteExam,
        init: sync.start,
    };
})();
