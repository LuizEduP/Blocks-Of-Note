/* ============================================
   focus.test.js — Timer de foco (shared/focus.js)
   ============================================ */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}
loadModule('sync.js', 'SyncEngine');
// Guarda as opções da sincronização para testar a conversão de e para a tabela
let syncOptions = null;
const realCreate = SyncEngine.create;
SyncEngine.create = (options) => { syncOptions = options; return realCreate(options); };
loadModule('focus.js', 'Focus');

// O que o módulo usa da página: armazenamento, data local, o evento de mudança e o login (desligado)
globalThis.SupabaseClient = { isAvailable: () => false };
globalThis.Auth = { getUser: () => null };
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

    it('sessões de mais de um ano saem daqui e do servidor', () => {
        const old = Date.now() - 400 * 86400000;
        store.set('commentarium_focus_sessions', JSON.stringify([
            { id: 'velha', date: '2025-10-31', minutes: 25, taskId: null, taskTitle: '', endedAt: old },
        ]));
        Focus.start({ minutes: 25 });
        vi.advanceTimersByTime(5 * MIN);
        Focus.stop();
        expect(Focus.getSessions().map(s => s.id)).not.toContain('velha');
        expect(Focus.getSessions()).toHaveLength(1);
        expect(JSON.parse(store.get('commentarium_focus_sessions_pending_deletes'))).toEqual(['velha']);
    });

    it('a sessão vira uma linha de focus_sessions e volta igual', () => {
        Focus.start({ minutes: 25, taskId: 't1', taskTitle: 'Prova' });
        vi.advanceTimersByTime(12 * MIN);
        Focus.stop();
        const [session] = Focus.getSessions();
        const endedAt = new Date(2026, 11, 5, 14, 12, 0).toISOString();

        expect(syncOptions.table).toBe('focus_sessions');
        const row = syncOptions.toRecord(session, 'u1');
        expect(row).toEqual({
            id: session.id, user_id: 'u1', date: '2026-12-05', minutes: 12,
            task_id: 't1', task_title: 'Prova', ended_at: endedAt, updated_at: endedAt,
        });
        expect(syncOptions.fromRecord(row)).toEqual(session);
    });

    it('o id do foco não se repete entre focos', () => {
        Focus.start({ minutes: 25 });
        const first = Focus.getRun().id;
        Focus.stop();
        Focus.start({ minutes: 25 });
        expect(Focus.getRun().id).not.toBe(first);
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
