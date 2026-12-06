/* ============================================
   ics.test.js — Tarefas para o calendário (shared/ics.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/ics.js'), 'utf-8');
eval(code.replace('const Ics =', 'globalThis.Ics ='));

const now = new Date('2026-12-06T15:30:00.000Z');
const task = (data) => ({ id: 't1', title: 'Prova de cálculo', date: '2026-12-10', time: '', location: '', description: '', urgency: 'medium', done: false, ...data });

/** Linhas do arquivo já desdobradas (as continuações voltam para a linha de cima) */
const lines = (text) => text.replace(/\r\n /g, '').split('\r\n').filter(Boolean);

describe('Ics.fromTasks', () => {
    it('monta um calendário com um evento por tarefa, em CRLF', () => {
        const { text, count } = Ics.fromTasks([task()], now);
        expect(count).toBe(1);
        expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
        expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
        expect(text.replace(/\r\n/g, '')).not.toContain('\n');
        expect(lines(text)).toEqual(expect.arrayContaining([
            'BEGIN:VEVENT',
            'UID:t1@commentarium',
            'DTSTAMP:20261206T153000Z',
            'SUMMARY:Prova de cálculo',
            'PRIORITY:5',
            'END:VEVENT',
        ]));
    });

    it('com hora vira evento de 1 hora; sem hora, dia inteiro', () => {
        const timed = lines(Ics.fromTasks([task({ time: '14:30' })], now).text);
        expect(timed).toContain('DTSTART:20261210T143000');
        expect(timed).toContain('DURATION:PT1H');

        const allDay = lines(Ics.fromTasks([task({ date: '2026-12-31' })], now).text);
        expect(allDay).toContain('DTSTART;VALUE=DATE:20261231');
        expect(allDay).toContain('DTEND;VALUE=DATE:20270101');
    });

    it('deixa de fora as concluídas e as sem data', () => {
        const { text, count } = Ics.fromTasks([
            task({ id: 'a' }),
            task({ id: 'b', done: true }),
            task({ id: 'c', date: '' }),
            task({ id: 'd', date: 'amanhã' }),
        ], now);
        expect(count).toBe(1);
        expect(text).toContain('UID:a@commentarium');
        expect(text).not.toContain('UID:b@');
    });

    it('escapa vírgula, ponto e vírgula, barra e quebra de linha', () => {
        const ev = lines(Ics.fromTasks([task({ title: 'Ler cap. 1, 2; e 3', location: 'Sala 2\\B', description: 'linha 1\nlinha 2' })], now).text);
        expect(ev).toContain('SUMMARY:Ler cap. 1\\, 2\\; e 3');
        expect(ev).toContain('LOCATION:Sala 2\\\\B');
        expect(ev).toContain('DESCRIPTION:linha 1\\nlinha 2');
    });

    it('um título com quebra de linha não cria campos novos no arquivo', () => {
        const ev = lines(Ics.fromTasks([task({ title: 'x\nEND:VCALENDAR' })], now).text);
        expect(ev.filter(l => l === 'END:VCALENDAR')).toHaveLength(1);
    });

    it('urgência vira PRIORITY (extra é a mais alta)', () => {
        expect(lines(Ics.fromTasks([task({ urgency: 'extra' })], now).text)).toContain('PRIORITY:1');
        expect(lines(Ics.fromTasks([task({ urgency: 'low' })], now).text)).toContain('PRIORITY:9');
    });
});

describe('Ics.fold', () => {
    it('quebra linhas com mais de 75 bytes, contando os acentos em bytes', () => {
        const folded = Ics.fold('SUMMARY:' + 'ã'.repeat(60));
        const parts = folded.split('\r\n');
        expect(parts.length).toBeGreaterThan(1);
        parts.forEach(p => expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75));
        expect(parts.slice(1).every(p => p.startsWith(' '))).toBe(true);
        expect(folded.replace(/\r\n /g, '')).toBe('SUMMARY:' + 'ã'.repeat(60));
    });

    it('linha curta fica como está', () => {
        expect(Ics.fold('VERSION:2.0')).toBe('VERSION:2.0');
    });
});
