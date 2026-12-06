/* ============================================
   note-tasks.test.js — Tarefas escritas nas notas (shared/note-tasks.js)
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
loadModule('markdown.js', 'Markdown');
loadModule('note-tasks.js', 'NoteTasks');

globalThis.Utils = {
    toDateKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
};
globalThis.window = new EventTarget();
const toasts = [];
globalThis.Toast = { show: (msg) => toasts.push(msg) };
let notes = [];
globalThis.NotesStorage = {
    getNotes: () => notes,
    getNoteById: (id) => notes.find(n => n.id === id) || null,
    updateNote: (id, data) => { notes = notes.map(n => (n.id === id ? { ...n, ...data } : n)); return true; },
};

// Domingo, 06/12/2026, ao meio-dia no fuso local
const SUNDAY = '2026-12-06';
const note = (content, extra = {}) => ({ id: 'n1', title: 'Cálculo', content, createdAt: '2026-12-01T12:00:00', updatedAt: new Date(2026, 11, 6, 12).toISOString(), ...extra });

describe('NoteTasks.parseDateToken', () => {
    it('hoje e amanhã, com ou sem acento', () => {
        expect(NoteTasks.parseDateToken('hoje', SUNDAY)).toBe('2026-12-06');
        expect(NoteTasks.parseDateToken('amanhã', SUNDAY)).toBe('2026-12-07');
        expect(NoteTasks.parseDateToken('Amanha', SUNDAY)).toBe('2026-12-07');
    });

    it('dia da semana é o próximo, contando o próprio dia', () => {
        expect(NoteTasks.parseDateToken('sexta', SUNDAY)).toBe('2026-12-11');
        expect(NoteTasks.parseDateToken('segunda-feira', SUNDAY)).toBe('2026-12-07');
        expect(NoteTasks.parseDateToken('sábado', SUNDAY)).toBe('2026-12-12');
        expect(NoteTasks.parseDateToken('domingo', SUNDAY)).toBe('2026-12-06');
    });

    it('DD/MM sem ano é a data mais perto, até na virada do ano', () => {
        expect(NoteTasks.parseDateToken('10/12', SUNDAY)).toBe('2026-12-10');
        expect(NoteTasks.parseDateToken('5/1', SUNDAY)).toBe('2027-01-05');
        expect(NoteTasks.parseDateToken('01/12', SUNDAY)).toBe('2026-12-01');
    });

    it('DD/MM/AAAA e DD/MM/AA', () => {
        expect(NoteTasks.parseDateToken('03/03/2027', SUNDAY)).toBe('2027-03-03');
        expect(NoteTasks.parseDateToken('03/03/27', SUNDAY)).toBe('2027-03-03');
    });

    it('não é data: nome, dia que não existe, número solto', () => {
        expect(NoteTasks.parseDateToken('joao', SUNDAY)).toBeNull();
        expect(NoteTasks.parseDateToken('31/02', SUNDAY)).toBeNull();
        expect(NoteTasks.parseDateToken('2026', SUNDAY)).toBeNull();
    });
});

describe('NoteTasks.fromNotes', () => {
    it('só as checkboxes com @data viram tarefa, com o título sem a data', () => {
        const tasks = NoteTasks.fromNotes([note('# Semana\n- [ ] Entregar lista 3 @sexta\n- [ ] comprar pão\n- [x] Ler [[Derivadas|o resumo]] @hoje\nTexto @amanhã')], SUNDAY);
        expect(tasks.map(t => [t.title, t.date, t.done, t.index])).toEqual([
            ['Entregar lista 3', '2026-12-11', false, 0],
            ['Ler o resumo', '2026-12-06', true, 2],
        ]);
        expect(tasks[0]).toMatchObject({ id: 'note:n1:0', noteId: 'n1', noteTitle: 'Cálculo', urgency: '' });
    });

    it('ignora e-mail, @nome e código', () => {
        const md = '- [ ] falar com @joao\n- [ ] mandar para a@b.com\n```\n- [ ] dentro @hoje\n```';
        expect(NoteTasks.fromNotes([note(md)], SUNDAY)).toEqual([]);
    });

    it('a data conta a partir da última edição da nota, não de hoje', () => {
        const old = note('- [ ] revisar @amanhã', { updatedAt: new Date(2026, 11, 1, 12).toISOString() });
        expect(NoteTasks.fromNotes([old], SUNDAY)[0].date).toBe('2026-12-02');
    });
});

describe('NoteTasks.fixDates', () => {
    it('troca as datas relativas das checkboxes por DD/MM e mantém o resto', () => {
        const md = '- [ ] lista @amanhã, sem falta\n- [ ] prova @sexta-feira\n- [ ] já fixa @20/12\nTexto @hoje fora de checkbox';
        expect(NoteTasks.fixDates(md, SUNDAY)).toBe('- [ ] lista @07/12, sem falta\n- [ ] prova @11/12\n- [ ] já fixa @20/12\nTexto @hoje fora de checkbox');
    });

    it('não mexe em código', () => {
        const md = '```\n- [ ] @hoje\n```';
        expect(NoteTasks.fixDates(md, SUNDAY)).toBe(md);
    });
});

describe('NoteTasks.setDone', () => {
    beforeEach(() => { toasts.length = 0; });

    it('marca a checkbox certa na nota e avisa a página', () => {
        notes = [note('- [ ] a @hoje\n- [ ] b @amanhã')];
        let events = 0;
        window.addEventListener('notes-synced', () => events++, { once: true });
        const [, task] = NoteTasks.fromNotes(notes, SUNDAY);

        expect(NoteTasks.setDone(task, true)).toBe(true);
        // As datas relativas ficam fixas, contadas do dia em que a nota foi editada
        expect(notes[0].content).toBe('- [ ] a @06/12\n- [x] b @07/12');
        expect(events).toBe(1);
    });

    it('recusa com aviso quando a linha mudou na nota', () => {
        notes = [note('- [ ] a @hoje')];
        const [task] = NoteTasks.fromNotes(notes, SUNDAY);
        notes = [note('- [ ] outra coisa @hoje')];

        expect(NoteTasks.setDone(task, true)).toBe(false);
        expect(notes[0].content).toBe('- [ ] outra coisa @hoje');
        expect(toasts).toHaveLength(1);
    });
});

describe('Markdown.taskLines', () => {
    it('conta as checkboxes como o toggleTask, marcando as que estão em código', () => {
        const md = '- [ ] a\ntexto\n```\n- [x] b\n```\n1. [X] c';
        expect(Markdown.taskLines(md)).toEqual([
            { index: 0, line: 0, done: false, text: 'a', inCode: false },
            { index: 1, line: 3, done: true, text: 'b', inCode: true },
            { index: 2, line: 5, done: true, text: 'c', inCode: false },
        ]);
        expect(Markdown.toggleTask(md, 2)).toContain('1. [ ] c');
    });
});
