/* ============================================
   daily-note.test.js — Nota do dia (shared/daily-note.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/daily-note.js'), 'utf-8');
eval(code.replace('const DailyNote =', 'globalThis.DailyNote ='));

const DAY = '2026-12-06'; // domingo
const task = (data) => ({ title: 'Tarefa', date: DAY, time: '', location: '', done: false, ...data });

describe('DailyNote.title', () => {
    it('é "Dia DD/MM/AAAA"', () => {
        expect(DailyNote.title(DAY)).toBe('Dia 06/12/2026');
    });
});

describe('DailyNote.template', () => {
    it('lista as tarefas de hoje por horário, as atrasadas e o foco', () => {
        const md = DailyNote.template(DAY, [
            task({ title: 'Entregar lista 3', noteId: 'n1', noteTitle: 'Física' }),
            task({ title: 'Prova de cálculo', time: '14:00', location: 'Sala 204' }),
            task({ title: 'Ler cap. 2', date: '2026-12-03' }),
            task({ title: 'Já feita', done: true }),
            task({ title: 'Semana que vem', date: '2026-12-13' }),
            task({ title: 'Sem data', date: '' }),
        ], 50);

        expect(md).toBe([
            '# Domingo, 06/12/2026',
            '',
            '## Para hoje',
            '- Prova de cálculo (14:00, Sala 204)',
            '- Entregar lista 3 ([[Física]])',
            '',
            '## Atrasadas',
            '- Ler cap. 2',
            '',
            'Foco até agora: 50 min',
            '',
            '## Anotações',
            '',
            '',
        ].join('\n'));
    });

    it('dia vazio diz que não há nada e não mostra foco zerado', () => {
        const md = DailyNote.template(DAY, [], 0);
        expect(md).toContain('- Nada marcado para hoje');
        expect(md).not.toContain('Atrasadas');
        expect(md).not.toContain('Foco');
    });
});
