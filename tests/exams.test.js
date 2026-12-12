/* ============================================
   exams.test.js — Prazos (shared/exams.js)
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

// Login desligado: gravar só agenda a sincronização, que não faz nada
globalThis.SupabaseClient = { isAvailable: () => false };
globalThis.Auth = { getUser: () => null };
globalThis.window = new EventTarget();
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};

const TODAY = '2026-12-06';
const exam = (id, date, tag = '') => ({ id, title: `Prova ${id}`, date, tag });

describe('Exams.validate', () => {
    it('limpa o nome e a tag', () => {
        expect(Exams.validate({ title: '  Prova 2 de Cálculo ', date: '2026-12-11', tag: ' #Cálculo ' }))
            .toEqual({ value: { title: 'Prova 2 de Cálculo', date: '2026-12-11', tag: 'cálculo' } });
    });

    it('a tag é opcional', () => {
        expect(Exams.validate({ title: 'ENEM', date: '2026-12-11', tag: '' }).value.tag).toBe('');
    });

    it('recusa sem nome, sem data, data que não existe e tag com espaço', () => {
        expect(Exams.validate({ title: ' ', date: '2026-12-11' }).error).toMatch(/nome/);
        expect(Exams.validate({ title: 'P1', date: '' }).error).toMatch(/data/);
        expect(Exams.validate({ title: 'P1', date: '2026-02-31' }).error).toMatch(/data/);
        expect(Exams.validate({ title: 'P1', date: '2026-12-11', tag: 'duas palavras' }).error).toMatch(/tag/);
        expect(Exams.validate({ title: 'x'.repeat(81), date: '2026-12-11' }).error).toMatch(/80/);
    });
});

describe('Exams: contagem e semana da prova', () => {
    const exams = [
        exam('a', '2026-12-20', 'historia'),
        exam('b', '2026-12-11', 'calculo'),
        exam('c', '2026-12-01', 'fisica'),
        exam('d', '2026-12-13', 'quimica'),
        exam('e', '2026-12-07', ''),
    ];

    it('upcoming: de hoje em diante, a mais próxima primeiro, com os dias que faltam', () => {
        expect(Exams.upcoming(exams, TODAY).map(e => [e.id, e.days])).toEqual([['e', 1], ['b', 5], ['d', 7], ['a', 14]]);
    });

    it('activeTags: só as provas com tag nos próximos 7 dias', () => {
        expect([...Exams.activeTags(exams, TODAY)].sort()).toEqual(['calculo', 'quimica']);
    });

    it('examForTags: a prova da semana mais próxima entre as tags', () => {
        expect(Exams.examForTags(['quimica', 'calculo'], exams, TODAY).id).toBe('b');
        expect(Exams.examForTags(['historia'], exams, TODAY)).toBeNull();
    });

    it('daysBetween atravessa a virada do ano', () => {
        expect(Exams.daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    });

    it('countdown', () => {
        expect([0, 1, 5].map(Exams.countdown)).toEqual(['hoje', 'amanhã', 'em 5 dias']);
    });
});

describe('Exams: gravar', () => {
    beforeEach(() => store.clear());

    it('addExam grava em ordem de data e avisa a página; deleteExam apaga e entra na fila do servidor', () => {
        let events = 0;
        window.addEventListener('exams-changed', () => events++);

        expect(Exams.addExam({ title: 'P2', date: '2026-12-20', tag: '#fisica' }).exam).toMatchObject({ title: 'P2', tag: 'fisica' });
        const { exam: first } = Exams.addExam({ title: 'P1', date: '2026-12-10', tag: '' });
        expect(Exams.getExams().map(e => e.title)).toEqual(['P1', 'P2']);

        Exams.deleteExam(first.id);
        expect(Exams.getExams().map(e => e.title)).toEqual(['P2']);
        expect(Storage.safeGet('commentarium_exams_pending_deletes', [])).toEqual([first.id]);
        expect(events).toBe(3);
    });

    it('addExam com erro não grava nada', () => {
        expect(Exams.addExam({ title: '', date: '2026-12-10' }).error).toBeTruthy();
        expect(Exams.getExams()).toEqual([]);
    });
});
