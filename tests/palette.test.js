/* ============================================
   palette.test.js — Busca da paleta (shared/palette.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/palette.js'), 'utf-8');
eval(code.replace('const Palette =', 'globalThis.Palette ='));

const notes = [
    { id: 'n1', title: 'Cálculo', content: '# Derivadas\nRegra da cadeia e [[Física]]', updatedAt: '2026-12-01T10:00:00Z' },
    { id: 'n2', title: 'Resumo de história', content: 'Revolução francesa e cálculo de datas', updatedAt: '2026-12-02T10:00:00Z' },
    { id: 'n3', title: 'Lista de compras', content: 'pão e café', updatedAt: '2026-11-20T10:00:00Z' },
];
const tasks = [
    { id: 't1', title: 'Prova de cálculo', date: '2026-12-05', time: '14:00', location: 'Sala 204', done: false },
    { id: 't2', title: 'Ler capítulo 3', date: '2026-12-04', done: false },
    { id: 't3', title: 'Entregar trabalho', date: '2026-11-30', done: true },
];

const labels = (group) => group.items.map(i => i.label);

describe('Palette.score', () => {
    it('ignora acentos e maiúsculas', () => {
        expect(Palette.score('calculo', 'Cálculo')).toBe(4);
    });

    it('prefere começo, depois começo de palavra, depois trecho', () => {
        const start = Palette.score('cal', 'Cálculo');
        const word = Palette.score('cal', 'Prova de cálculo');
        const inside = Palette.score('alc', 'Cálculo');
        expect(start).toBeGreaterThan(word);
        expect(word).toBeGreaterThan(inside);
    });

    it('tolera letra esquecida quando as letras estão na ordem', () => {
        expect(Palette.score('clclo', 'Cálculo')).toBeGreaterThan(0);
    });

    it('não casa quando falta o termo', () => {
        expect(Palette.score('física', 'Cálculo')).toBe(0);
        expect(Palette.score('', 'Cálculo')).toBe(0);
    });
});

describe('Palette.search', () => {
    it('sem termo mostra ações, notas recentes, próximas tarefas e páginas', () => {
        const groups = Palette.search('', { notes, tasks });
        expect(groups.map(g => g.title)).toEqual(['Ações', 'Notas recentes', 'Próximas tarefas', 'Páginas']);
        expect(labels(groups[1])).toEqual(['Resumo de história', 'Cálculo', 'Lista de compras']);
        // Concluída fica de fora e a mais próxima vem primeiro
        expect(labels(groups[2])).toEqual(['Ler capítulo 3', 'Prova de cálculo']);
    });

    it('acha a nota pelo título antes da que só cita o termo no texto', () => {
        const groups = Palette.search('calculo', { notes, tasks });
        const notesGroup = groups.find(g => g.title === 'Notas');
        expect(labels(notesGroup)).toEqual(['Cálculo', 'Resumo de história']);
    });

    it('acha tarefas pelo título e pelo local', () => {
        const byTitle = Palette.search('prova', { notes, tasks }).find(g => g.title === 'Tarefas');
        expect(labels(byTitle)).toEqual(['Prova de cálculo']);
        const byPlace = Palette.search('sala 204', { notes, tasks }).find(g => g.title === 'Tarefas');
        expect(labels(byPlace)).toEqual(['Prova de cálculo']);
    });

    it('acha páginas e ações pelo nome', () => {
        const groups = Palette.search('hub', { notes, tasks });
        expect(groups[0].title).toBe('Páginas');
        expect(groups[0].items[0].path).toBe('/hub/');

        const action = Palette.search('nova tarefa', { notes, tasks })[0];
        expect(action.items[0]).toMatchObject({ kind: 'action', path: '/tasks/?new=1' });
    });

    it('o grupo com o melhor resultado vem primeiro', () => {
        const groups = Palette.search('lista de compras', { notes, tasks });
        expect(groups[0].title).toBe('Notas');
        expect(groups[0].items[0].path).toBe('/notes/?open=n3');
    });

    it('mostra um trecho do texto em volta do termo, sem a marcação', () => {
        const note = Palette.search('cadeia', { notes, tasks }).find(g => g.title === 'Notas').items[0];
        expect(note.detail).toContain('Regra da cadeia');
        expect(note.detail).not.toContain('#');
        expect(note.detail).not.toContain('[[');
    });

    it('sem nada parecido não devolve grupos', () => {
        expect(Palette.search('xyzzy', { notes, tasks })).toEqual([]);
    });
});
