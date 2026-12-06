/* ============================================
   focus-rooms.test.js — Salas do Focar junto (focus-rooms.js, do servidor)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import { createFocusRooms, cleanStatus, cleanName } from '../focus-rooms.js';

const MIN = 60000;

describe('cleanStatus e cleanName', () => {
    it('aceita focando e pausado com tarefa e tempo; o resto vira parado', () => {
        expect(cleanStatus({ state: 'running', taskTitle: ' Lista 4 ', remainingMs: 25 * MIN }))
            .toEqual({ state: 'running', taskTitle: 'Lista 4', remainingMs: 25 * MIN });
        expect(cleanStatus({ state: 'dormindo', taskTitle: 'x', remainingMs: 5 })).toEqual({ state: 'idle', taskTitle: '', remainingMs: 0 });
        expect(cleanStatus(null)).toEqual({ state: 'idle', taskTitle: '', remainingMs: 0 });
    });

    it('corta o que passa do limite e recusa tempo que não é número', () => {
        const status = cleanStatus({ state: 'paused', taskTitle: 'x'.repeat(200), remainingMs: 999 * MIN });
        expect(status.taskTitle).toHaveLength(80);
        expect(status.remainingMs).toBe(180 * MIN);
        expect(cleanStatus({ state: 'running', remainingMs: 'muito' }).remainingMs).toBe(0);
        expect(cleanStatus({ state: 'running', remainingMs: -5 }).remainingMs).toBe(0);
    });

    it('nome vazio vira Anônimo e nome longo é cortado', () => {
        expect(cleanName('  ')).toBe('Anônimo');
        expect(cleanName(undefined)).toBe('Anônimo');
        expect(cleanName('a'.repeat(50))).toHaveLength(30);
    });
});

describe('createFocusRooms', () => {
    let clock;
    let codes;
    let rooms;

    beforeEach(() => {
        clock = 1_000_000;
        codes = ['ABC234', 'ABC234', 'XYZ789'];
        rooms = createFocusRooms({ generateCode: () => codes.shift(), now: () => clock });
    });

    it('criar abre a sala com a pessoa dentro; código repetido é trocado', () => {
        const first = rooms.create('ana', 'Ana', { state: 'idle' });
        const second = rooms.create('bia', 'Bia', { state: 'idle' });
        expect(first.code).toBe('ABC234');
        expect(second.code).toBe('XYZ789');
        expect(first.members).toEqual([{ id: 'ana', name: 'Ana', state: 'idle', taskTitle: '', remainingMs: 0 }]);
    });

    it('quem entra depois vê o tempo que falta pelo relógio do servidor; pausado fica parado', () => {
        const { code } = rooms.create('ana', 'Ana', { state: 'running', taskTitle: 'Cálculo', remainingMs: 25 * MIN });
        clock += 5 * MIN;
        const { members } = rooms.join(code.toLowerCase(), 'bia', 'Bia', { state: 'paused', taskTitle: 'História', remainingMs: 10 * MIN });
        expect(members.map(m => [m.name, m.state, m.remainingMs])).toEqual([
            ['Ana', 'running', 20 * MIN],
            ['Bia', 'paused', 10 * MIN],
        ]);

        clock += 30 * MIN;
        expect(rooms.members(code)[0].remainingMs).toBe(0);
        expect(rooms.members(code)[1].remainingMs).toBe(10 * MIN);
    });

    it('entrar: código inválido, sala que não existe e sala cheia dão erro', () => {
        expect(rooms.join('abc', 'x', 'X').error).toMatch(/Código inválido/);
        expect(rooms.join('IOIOIO', 'x', 'X').error).toMatch(/Código inválido/);
        expect(rooms.join('ZZZ999', 'x', 'X').error).toBe('Sala não encontrada');

        const { code } = rooms.create('p0', 'P0');
        for (let i = 1; i < 12; i++) expect(rooms.join(code, `p${i}`, `P${i}`).error).toBeUndefined();
        expect(rooms.join(code, 'p12', 'P12').error).toMatch(/cheia/);
        // Quem já está pode entrar de novo (recarregou a página)
        expect(rooms.join(code, 'p3', 'P3').error).toBeUndefined();
    });

    it('update muda o que a pessoa está fazendo; quem não está na sala não muda nada', () => {
        const { code } = rooms.create('ana', 'Ana');
        expect(rooms.update(code, 'ana', { state: 'running', taskTitle: 'Física', remainingMs: 50 * MIN })).toBe(true);
        expect(rooms.members(code)[0]).toMatchObject({ state: 'running', taskTitle: 'Física', remainingMs: 50 * MIN });
        expect(rooms.update(code, 'estranho', { state: 'running', remainingMs: MIN })).toBe(false);
        expect(rooms.update('ZZZ999', 'ana', { state: 'idle' })).toBe(false);
    });

    it('a sala some quando a última pessoa sai', () => {
        const { code } = rooms.create('ana', 'Ana');
        rooms.join(code, 'bia', 'Bia');
        rooms.leave(code, 'ana');
        expect(rooms.members(code).map(m => m.name)).toEqual(['Bia']);
        rooms.leave(code, 'bia');
        expect(rooms.has(code)).toBe(false);
        expect(rooms.join(code, 'ana', 'Ana').error).toBe('Sala não encontrada');
    });
});
