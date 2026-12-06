/* ============================================
   week-report.js — Relatório da semana (Hub)
   Últimos 7 dias, contando hoje: minutos de foco no total e por matéria
   (a #tag da tarefa focada), cartões revisados e tarefas atrasadas.
   Função pura, testada em tests/week-report.test.js
   ============================================ */

const WeekReport = (() => {
    'use strict';

    const DAYS = 7;

    function addDays(key, days) {
        const [y, m, d] = key.split('-').map(Number);
        return Utils.toDateKey(new Date(y, m - 1, d + days));
    }

    /** Dia local de um instante ISO, ou null se não for data */
    function dayOf(iso) {
        const time = Date.parse(iso || '');
        return Number.isNaN(time) ? null : Utils.toDateKey(new Date(time));
    }

    /**
     * @param {object} data
     * @param {Array} data.sessions Sessões de foco { date, minutes, taskId, taskTitle }
     * @param {Array} data.reviews Agenda dos cartões { updatedAt } (updatedAt = última resposta)
     * @param {Array} data.tasks Todas as tarefas
     * @param {(session: object) => string[]} data.tagsOf #tags da tarefa de uma sessão
     * @param {string} data.today YYYY-MM-DD
     * @returns {{ from: string, to: string, focusMinutes: number, byTag: Array<{ tag: string, minutes: number }>, cardsReviewed: number, overdue: Array }}
     *          byTag: tag '' = foco sem matéria; da que teve mais foco para a que teve menos
     */
    function build({ sessions, reviews, tasks, tagsOf, today }) {
        const from = addDays(today, -(DAYS - 1));
        const inWeek = day => day !== null && day >= from && day <= today;

        const weekSessions = sessions.filter(s => inWeek(s.date));
        const minutesByTag = new Map();
        weekSessions.forEach(s => {
            // Uma sessão conta para uma matéria só (a primeira tag), para a soma bater com o total
            const tag = tagsOf(s)[0] || '';
            minutesByTag.set(tag, (minutesByTag.get(tag) || 0) + s.minutes);
        });

        return {
            from,
            to: today,
            focusMinutes: weekSessions.reduce((sum, s) => sum + s.minutes, 0),
            byTag: [...minutesByTag].map(([tag, minutes]) => ({ tag, minutes })).sort((a, b) => b.minutes - a.minutes),
            cardsReviewed: reviews.filter(r => inWeek(dayOf(r.updatedAt))).length,
            overdue: tasks.filter(t => !t.done && t.date && t.date < today).sort((a, b) => a.date.localeCompare(b.date)),
        };
    }

    return { DAYS, build };
})();
