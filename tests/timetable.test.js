/* ============================================
   timetable.test.js — Grade de aulas (shared/timetable.js)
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
        expect(Timetable.validate(form({ subject: ' ' })).error).toMatch(/matéria/);
        expect(Timetable.validate(form({ days: [] })).error).toMatch(/dia/);
        expect(Timetable.validate(form({ days: [7] })).error).toMatch(/inválido/);
        expect(Timetable.validate(form({ start: '25:00' })).error).toMatch(/hora/);
        expect(Timetable.validate(form({ end: '10:00' })).error).toMatch(/terminar depois/);
        expect(Timetable.validate(form({ tag: '#a b' })).error).toMatch(/tag/);
        expect(Timetable.validate(form({ place: 'x'.repeat(61) })).error).toMatch(/local/);
    });
});

describe('Timetable.status', () => {
    // Segunda-feira, 7/12/2026
    const lessons = [lesson('b', 1, '13:30', '15:10'), lesson('a', 1, '10:00', '11:40'), lesson('c', 2, '08:00', '09:00')];

    it('na aula: a de agora com quanto falta e a próxima com quanto demora', () => {
        const { current, next } = Timetable.status(lessons, new Date(2026, 11, 7, 10, 30));
        expect(current).toMatchObject({ id: 'a', left: 70 });
        expect(next).toMatchObject({ id: 'b', in: 180 });
    });

    it('o fim da aula já não é a aula; depois da última não há próxima', () => {
        expect(Timetable.status(lessons, new Date(2026, 11, 7, 11, 40)).current).toBeNull();
        expect(Timetable.status(lessons, new Date(2026, 11, 7, 16, 0))).toEqual({ current: null, next: null });
    });

    it('só conta as aulas do dia da semana', () => {
        expect(Timetable.onWeekday(lessons, 1).map(l => l.id)).toEqual(['a', 'b']);
        expect(Timetable.status(lessons, new Date(2026, 11, 8, 7, 0)).next).toMatchObject({ id: 'c' });
    });
});

describe('Timetable.duration', () => {
    it('minutos e horas em português', () => {
        expect(Timetable.duration(5)).toBe('5 min');
        expect(Timetable.duration(60)).toBe('1 h');
        expect(Timetable.duration(95)).toBe('1 h 35');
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
