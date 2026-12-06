/* ============================================
   focus.test.js — Timer de foco (shared/focus.js)
   ============================================ */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/focus.js'), 'utf-8');
eval(code.replace('const Focus =', 'globalThis.Focus ='));

// O que o módulo usa da página: armazenamento, data local e o evento de mudança
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
    safeRemove: (key) => { store.delete(key); },
};
globalThis.Utils = {
    toDateKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
};
globalThis.window = new EventTarget();

const MIN = 60000;
const run = (extra = {}) => ({ id: 'f1', startedAt: 0, minutes: 25, taskId: null, taskTitle: '', pausedAt: null, pausedMs: 0, ...extra });

describe('Focus: tempo', () => {
    it('conta o tempo desde o início e o que falta', () => {
        expect(Focus.elapsedMs(run(), 10 * MIN)).toBe(10 * MIN);
        expect(Focus.remainingMs(run(), 10 * MIN)).toBe(15 * MIN);
    });

    it('desconta as pausas e congela enquanto está pausado', () => {
        const paused = run({ pausedAt: 10 * MIN, pausedMs: 2 * MIN });
        expect(Focus.elapsedMs(paused, 30 * MIN)).toBe(8 * MIN);
        expect(Focus.remainingMs(paused, 99 * MIN)).toBe(17 * MIN);
    });

    it('não passa de zero depois do fim', () => {
        expect(Focus.remainingMs(run(), 40 * MIN)).toBe(0);
    });

    it('formatClock mostra minutos e segundos, arredondando para cima', () => {
        expect(Focus.formatClock(25 * MIN)).toBe('25:00');
        expect(Focus.formatClock(61000)).toBe('01:01');
        expect(Focus.formatClock(400)).toBe('00:01');
        expect(Focus.formatClock(0)).toBe('00:00');
    });

    it('minutesOn soma o dia e, com taskId, só a tarefa', () => {
        const sessions = [
            { date: '2026-12-05', minutes: 25, taskId: 't1' },
            { date: '2026-12-05', minutes: 50, taskId: null },
            { date: '2026-12-04', minutes: 25, taskId: 't1' },
        ];
        expect(Focus.minutesOn(sessions, '2026-12-05')).toBe(75);
        expect(Focus.minutesOn(sessions, '2026-12-05', 't1')).toBe(25);
        expect(Focus.minutesOn(sessions, '2026-12-03')).toBe(0);
    });
});

describe('Focus: começar, pausar e encerrar', () => {
    beforeEach(() => {
        store.clear();
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 5, 14, 0, 0));
    });
    afterEach(() => vi.useRealTimers());

    it('só deixa um foco por vez', () => {
        expect(Focus.start({ minutes: 25, taskId: 't1', taskTitle: 'Prova' })).toBe(true);
        expect(Focus.start({ minutes: 50 })).toBe(false);
        expect(Focus.getRun()).toMatchObject({ minutes: 25, taskId: 't1', taskTitle: 'Prova', pausedAt: null });
    });

    it('recusa duração fora do intervalo', () => {
        expect(() => Focus.start({ minutes: 0 })).toThrow(RangeError);
        expect(() => Focus.start({ minutes: 2.5 })).toThrow(RangeError);
    });

    it('pausa e retomada não contam como tempo focado', () => {
        Focus.start({ minutes: 25 });
        vi.advanceTimersByTime(5 * MIN);
        Focus.pause();
        vi.advanceTimersByTime(10 * MIN);
        Focus.resume();
        vi.advanceTimersByTime(3 * MIN);
        expect(Focus.elapsedMs(Focus.getRun(), Date.now())).toBe(8 * MIN);
    });

    it('encerrar grava os minutos focados no dia em que começou', () => {
        Focus.start({ minutes: 25, taskId: 't1', taskTitle: 'Prova' });
        vi.advanceTimersByTime(12 * MIN + 20000);
        expect(Focus.stop()).toBe(12);
        expect(Focus.getRun()).toBeNull();
        expect(Focus.getSessions()).toEqual([
            expect.objectContaining({ date: '2026-12-05', minutes: 12, taskId: 't1', taskTitle: 'Prova' }),
        ]);
    });

    it('encerrar antes de 1 minuto não grava sessão', () => {
        Focus.start({ minutes: 25 });
        vi.advanceTimersByTime(40000);
        expect(Focus.stop()).toBe(0);
        expect(Focus.getSessions()).toEqual([]);
    });

    it('avisa a página a cada mudança', () => {
        const seen = vi.fn();
        window.addEventListener('focus-changed', seen);
        Focus.start({ minutes: 25 });
        Focus.pause();
        Focus.resume();
        Focus.stop();
        window.removeEventListener('focus-changed', seen);
        expect(seen).toHaveBeenCalledTimes(4);
    });
});
