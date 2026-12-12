/* ============================================
   task-board.test.js — Quadro das Tarefas (shared/task-board.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/task-board.js'), 'utf-8');
eval(code.replace('const TaskBoard =', 'globalThis.TaskBoard ='));

describe('TaskBoard.columns', () => {
    it('separa as pendentes por urgência; concluídas ficam de fora; urgência estranha vai para a média', () => {
        const board = TaskBoard.columns([
            { id: 1, urgency: 'extra' },
            { id: 2, urgency: 'low', done: true },
            { id: 3, urgency: '???' },
            { id: 4, urgency: 'medium' },
        ]);
        expect(board.extra.map(t => t.id)).toEqual([1]);
        expect(board.low).toEqual([]);
        expect(board.medium.map(t => t.id).sort()).toEqual([3, 4]);
        expect(board.high).toEqual([]);
    });

    it('dentro da coluna: data mais perto primeiro, sem data no fim (as mais novas antes)', () => {
        const board = TaskBoard.columns([
            { id: 'a', urgency: 'high', createdAt: '2026-12-01' },
            { id: 'b', urgency: 'high', date: '2026-12-20' },
            { id: 'c', urgency: 'high', date: '2026-12-13' },
            { id: 'd', urgency: 'high', createdAt: '2026-12-05' },
        ]);
        expect(board.high.map(t => t.id)).toEqual(['c', 'b', 'd', 'a']);
    });
});

describe('TaskBoard.canMove', () => {
    it('só tarefa da página, pendente, para outra coluna que existe', () => {
        expect(TaskBoard.canMove({ urgency: 'low' }, 'high')).toBe(true);
        expect(TaskBoard.canMove({ urgency: 'low' }, 'low')).toBe(false);
        expect(TaskBoard.canMove({ urgency: 'low', noteId: 'n1' }, 'high')).toBe(false);
        expect(TaskBoard.canMove({ urgency: 'low', done: true }, 'high')).toBe(false);
        expect(TaskBoard.canMove({ urgency: 'low' }, 'urgente')).toBe(false);
        expect(TaskBoard.canMove(null, 'high')).toBe(false);
    });
});
