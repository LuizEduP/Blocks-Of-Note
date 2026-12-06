/* ============================================
   week-report.test.js — Relatório da semana (shared/week-report.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/week-report.js'), 'utf-8');
eval(code.replace('const WeekReport =', 'globalThis.WeekReport ='));

globalThis.Utils = {
    toDateKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
};

const TODAY = '2026-12-06';
const tagsByTitle = { 'Lista #calculo': ['calculo'], 'Resumo #historia': ['historia'] };
const tagsOf = s => tagsByTitle[s.taskTitle] || [];
const at = (y, m, d) => new Date(y, m - 1, d, 12).toISOString();

describe('WeekReport.build', () => {
    const report = WeekReport.build({
        today: TODAY,
        tagsOf,
        sessions: [
            { date: '2026-12-06', minutes: 50, taskTitle: 'Lista #calculo' },
            { date: '2026-11-30', minutes: 25, taskTitle: 'Lista #calculo' },
            { date: '2026-12-03', minutes: 25, taskTitle: 'Resumo #historia' },
            { date: '2026-12-04', minutes: 10, taskTitle: 'Arrumar a mesa' },
            { date: '2026-11-29', minutes: 90, taskTitle: 'Lista #calculo' }, // fora: 8 dias atrás
        ],
        reviews: [
            { id: 'a', updatedAt: at(2026, 12, 5) },
            { id: 'b', updatedAt: at(2026, 11, 30) },
            { id: 'c', updatedAt: at(2026, 11, 20) },
            { id: 'd' },
        ],
        tasks: [
            { title: 'Entregar relatório', date: '2026-12-02', done: false },
            { title: 'Ler cap. 1', date: '2026-11-28', done: false },
            { title: 'Feita', date: '2026-12-01', done: true },
            { title: 'Hoje', date: '2026-12-06', done: false },
            { title: 'Sem data', date: '', done: false },
        ],
    });

    it('a semana são os 7 dias até hoje', () => {
        expect([report.from, report.to]).toEqual(['2026-11-30', '2026-12-06']);
    });

    it('soma o foco da semana e separa por matéria, da maior para a menor', () => {
        expect(report.focusMinutes).toBe(110);
        expect(report.byTag).toEqual([
            { tag: 'calculo', minutes: 75 },
            { tag: 'historia', minutes: 25 },
            { tag: '', minutes: 10 },
        ]);
    });

    it('conta os cartões respondidos na semana', () => {
        expect(report.cardsReviewed).toBe(2);
    });

    it('atrasadas: pendentes com data antes de hoje, a mais antiga primeiro', () => {
        expect(report.overdue.map(t => t.title)).toEqual(['Ler cap. 1', 'Entregar relatório']);
    });
});
