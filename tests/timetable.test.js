/* ============================================
   timetable.test.js — Rotina da semana (shared/timetable.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}
loadModule('sync.js', 'SyncEngine');
loadModule('exams.js', 'Exams');
loadModule('timetable.js', 'Timetable');

// Login desligado: gravar só agenda a sincronização, que não faz nada
globalThis.SupabaseClient = { isAvailable: () => false };
globalThis.Auth = { getUser: () => null };
globalThis.window = new EventTarget();
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};

const form = (fields = {}) => ({ subject: 'Física', tag: '#Física', days: [3, 1, 1], start: '10:00', end: '11:40', place: ' Sala 3 ', ...fields });
const lesson = (id, weekday, start, end) => ({ id, subject: `Aula ${id}`, tag: '', weekday, start, end, place: '' });

describe('Timetable.validate', () => {
    it('limpa os campos, a tag e os dias repetidos', () => {
        expect(Timetable.validate(form())).toEqual({
            value: { subject: 'Física', tag: 'física', days: [1, 3], start: '10:00', end: '11:40', place: 'Sala 3' },
        });
    });

    it('recusa o que não serve, com a mensagem certa', () => {
        expect(Timetable.validate(form({ subject: ' ' })).error).toMatch(/o que é/);
        expect(Timetable.validate(form({ days: [] })).error).toMatch(/dia/);
        expect(Timetable.validate(form({ days: [7] })).error).toMatch(/inválido/);
        expect(Timetable.validate(form({ start: '25:00' })).error).toMatch(/hora/);
        expect(Timetable.validate(form({ end: '10:00' })).error).toMatch(/terminar depois/);
        expect(Timetable.validate(form({ tag: '#a b' })).error).toMatch(/tag/);
        expect(Timetable.validate(form({ place: 'x'.repeat(61) })).error).toMatch(/local/);
    });
});

describe('Timetable.onWeekday', () => {
    it('só as aulas do dia da semana, pela hora', () => {
        const lessons = [lesson('b', 1, '13:30', '15:10'), lesson('a', 1, '10:00', '11:40'), lesson('c', 2, '08:00', '09:00')];
        expect(Timetable.onWeekday(lessons, 1).map(l => l.id)).toEqual(['a', 'b']);
        expect(Timetable.onWeekday(lessons, 5)).toEqual([]);
    });
});

describe('Timetable gravadas', () => {
    beforeEach(() => store.clear());

    it('uma aula por dia escolhido; apagar tira só aquela', () => {
        const events = [];
        window.addEventListener('timetable-changed', () => events.push(1));
        const { lessons } = Timetable.addLessons(form());
        expect(lessons.map(l => l.weekday)).toEqual([1, 3]);
        expect(Timetable.getLessons()).toHaveLength(2);
        expect(Timetable.tags(Timetable.getLessons())).toEqual(['física']);

        Timetable.deleteLesson(lessons[0].id);
        expect(Timetable.getLessons().map(l => l.weekday)).toEqual([3]);
        expect(events).toHaveLength(2);
    });

    it('formulário inválido não grava nada', () => {
        expect(Timetable.addLessons(form({ days: [] })).error).toBeTruthy();
        expect(Timetable.getLessons()).toEqual([]);
    });
});
