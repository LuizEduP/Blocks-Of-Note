/* ============================================
   ics.js — Tarefas num arquivo de calendário (.ics, RFC 5545)
   O arquivo abre no Google Agenda, Outlook e no calendário do celular.
   Função pura, testada em tests/ics.test.js
   ============================================ */

const Ics = (() => {
    'use strict';

    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
    const TIME_RE = /^\d{2}:\d{2}$/;
    // PRIORITY do iCalendar: 1 é a mais alta, 9 a mais baixa
    const PRIORITY = { extra: 1, high: 3, medium: 5, low: 9 };
    const encoder = new TextEncoder();

    /** \ ; , e quebra de linha escapados (RFC 5545, 3.3.11) */
    function escapeText(text) {
        return String(text || '')
            .replace(/\\/g, '\\\\')
            .replace(/;/g, '\\;')
            .replace(/,/g, '\\,')
            .replace(/\r?\n/g, '\\n');
    }

    /** Linhas de até 75 bytes; a continuação começa com um espaço (RFC 5545, 3.1) */
    function fold(line) {
        const parts = [];
        let current = '';
        let bytes = 0;
        for (const ch of line) {
            const size = encoder.encode(ch).length;
            const limit = parts.length ? 74 : 75; // o espaço da continuação conta
            if (bytes + size > limit) {
                parts.push(current);
                current = '';
                bytes = 0;
            }
            current += ch;
            bytes += size;
        }
        parts.push(current);
        return parts.join('\r\n ');
    }

    /** "2026-12-31" → "20270101" (o fim de um evento de dia inteiro é o dia seguinte) */
    function nextDay(dateKey) {
        const [y, m, d] = dateKey.split('-').map(Number);
        const next = new Date(y, m - 1, d + 1);
        return `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`;
    }

    function eventLines(task, stamp) {
        const day = task.date.replace(/-/g, '');
        // Hora sem fuso ("flutuante"): o calendário usa o fuso de quem abre, como a página
        const when = TIME_RE.test(task.time || '')
            ? [`DTSTART:${day}T${task.time.replace(':', '')}00`, 'DURATION:PT1H']
            : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${nextDay(task.date)}`];
        return [
            'BEGIN:VEVENT',
            // UID estável: importar de novo atualiza o evento em vez de duplicar (onde o app permite)
            `UID:${String(task.id).replace(/[^\w-]/g, '')}@commentarium`,
            `DTSTAMP:${stamp}`,
            ...when,
            `SUMMARY:${escapeText(task.title || 'Sem título')}`,
            ...(task.location ? [`LOCATION:${escapeText(task.location)}`] : []),
            ...(task.description ? [`DESCRIPTION:${escapeText(task.description)}`] : []),
            ...(PRIORITY[task.urgency] ? [`PRIORITY:${PRIORITY[task.urgency]}`] : []),
            'END:VEVENT',
        ];
    }

    /**
     * Calendário com as tarefas pendentes que têm data.
     * Com hora vira evento de 1 hora; sem hora, evento do dia inteiro.
     * @returns {{ text: string, count: number }} count = quantas tarefas entraram
     */
    function fromTasks(tasks, now = new Date()) {
        const events = tasks.filter(t => !t.done && DATE_RE.test(t.date || ''));
        const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
        const lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Commentarium//Tarefas//PT-BR',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:Commentarium',
            ...events.flatMap(t => eventLines(t, stamp)),
            'END:VCALENDAR',
        ];
        return { text: lines.map(fold).join('\r\n') + '\r\n', count: events.length };
    }

    return { escapeText, fold, fromTasks };
})();
