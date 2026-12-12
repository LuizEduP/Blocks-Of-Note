/* ============================================
   agenda.test.js — Datas da agenda (shared/agenda.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/agenda.js'), 'utf-8');
eval(code.replace('const Agenda =', 'globalThis.Agenda ='));

const base = { title: 'Lista 4', date: '2026-12-10', time: '14:00', location: '', description: '', urgency: 'medium' };

describe('Agenda.cleanTask', () => {
    it('limpa espaços e devolve os campos', () => {
        expect(Agenda.cleanTask({ ...base, title: '  Lista 4 ', location: ' Sala 204 ', time: '14:00:00' }).value)
            .toEqual({ ...base, location: 'Sala 204' });
    });

    it('sem data e sem hora vale', () => {
        expect(Agenda.cleanTask({ ...base, date: '', time: '' }).value).toMatchObject({ date: '', time: '' });
    });

    it('recusa título vazio, data que não existe, hora errada, hora sem data e urgência estranha', () => {
        expect(Agenda.cleanTask({ ...base, title: '  ' }).error).toMatch(/título/);
        expect(Agenda.cleanTask({ ...base, date: '2026-02-31' }).error).toBe('Essa data não existe');
        expect(Agenda.cleanTask({ ...base, time: '25:00' }).error).toBe('Hora inválida');
        expect(Agenda.cleanTask({ ...base, date: '' }).error).toMatch(/data/);
        expect(Agenda.cleanTask({ ...base, urgency: 'urgentíssima' }).error).toBe('Urgência inválida');
        expect(Agenda.cleanTask({ ...base, title: 'x'.repeat(201) }).error).toMatch(/200/);
        expect(Agenda.cleanTask({ ...base, description: 'x'.repeat(1001) }).error).toMatch(/1000/);
    });
});

describe('Agenda: semana', () => {
    it('a semana começa no domingo e atravessa o mês', () => {
        expect(Agenda.weekStart('2026-12-02')).toBe('2026-11-29');
        expect(Agenda.weekStart('2026-12-06')).toBe('2026-12-06');
        expect(Agenda.weekDays('2026-11-29')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    });

    it('nomes da semana e do dia', () => {
        expect(Agenda.weekLabel('2026-12-06')).toBe('6 a 12 dez');
        expect(Agenda.weekLabel('2026-11-29')).toBe('29 nov a 5 dez');
        expect(Agenda.dayLabel('2026-12-07')).toBe('segunda, 7 dez');
    });

    it('atalhos de remarcar contam a partir de hoje', () => {
        expect(Agenda.quickDates('2026-12-30').map(q => q.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-06', '']);
    });

    it('byDay põe tarefas e provas no dia, com hora antes e pela hora', () => {
        const tasks = [
            { id: 'a', title: 'Zeta', date: '2026-12-07', time: '' },
            { id: 'b', title: 'Aula', date: '2026-12-07', time: '10:00' },
            { id: 'c', title: 'Alfa', date: '2026-12-07', time: '' },
            { id: 'd', title: 'Outro dia', date: '2026-12-08', time: '' },
        ];
        const exams = [{ id: 'p', title: 'P2', date: '2026-12-08' }];
        const [mon, tue] = Agenda.byDay(tasks, exams, ['2026-12-07', '2026-12-08']);
        expect(mon.tasks.map(t => t.id)).toEqual(['b', 'c', 'a']);
        expect(mon.exams).toEqual([]);
        expect(tue).toMatchObject({ date: '2026-12-08', exams: [{ id: 'p' }], lessons: [] });
    });

    it('byDay põe as aulas da grade pelo dia da semana, pela hora', () => {
        const lessons = [
            { id: 'q', weekday: 1, start: '13:30' },
            { id: 'f', weekday: 1, start: '10:00' },
            { id: 't', weekday: 2, start: '08:00' },
        ];
        // 7/12/2026 é segunda e 14/12 também
        const [mon, tue, nextMon] = Agenda.byDay([], [], ['2026-12-07', '2026-12-08', '2026-12-14'], lessons);
        expect(mon.lessons.map(l => l.id)).toEqual(['f', 'q']);
        expect(tue.lessons.map(l => l.id)).toEqual(['t']);
        expect(nextMon.lessons).toHaveLength(2);
    });

    it('timeline junta aulas e tarefas pela hora; aula antes na mesma hora; sem hora no fim', () => {
        const tasks = [
            { id: 'z', title: 'Zeta', time: '' },
            { id: 'l', title: 'Lista', time: '16:00:00' },
            { id: 'r', title: 'Revisar', time: '10:00' },
            { id: 'a', title: 'Alfa', time: '' },
        ];
        const lessons = [{ id: 'q', start: '13:30' }, { id: 'f', start: '10:00' }];
        const line = Agenda.timeline(tasks, lessons);
        expect(line.map(e => e.item.id)).toEqual(['f', 'r', 'q', 'l', 'a', 'z']);
        expect(line.map(e => e.kind)).toEqual(['lesson', 'task', 'lesson', 'task', 'task', 'task']);
        expect(line[3].time).toBe('16:00');
        expect(line[4].time).toBe('');
    });

    it('overdue: só pendentes com data antes de hoje, a mais antiga primeiro', () => {
        const tasks = [
            { id: 'a', date: '2026-12-05', done: false },
            { id: 'b', date: '2026-12-01', done: false },
            { id: 'c', date: '2026-12-01', done: true },
            { id: 'd', date: '', done: false },
            { id: 'e', date: '2026-12-06', done: false },
        ];
        expect(Agenda.overdue(tasks, '2026-12-06').map(t => t.id)).toEqual(['b', 'a']);
    });
});
