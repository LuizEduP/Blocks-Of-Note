// ============================================
// focus-rooms.js — Salas do "Focar junto" (Hub)
// Cada pessoa foca na própria tarefa e grava a própria sessão; a sala só
// mostra a todos quem está lá, em que tarefa e quanto falta.
// Nada vai para disco: a sala some quando a última pessoa sai.
// O servidor (server.js) liga isto ao WebSocket. Testado em tests/focus-rooms.test.js
// ============================================

// Mesmo alfabeto do generateCode do server.js (sem I, O, 0 e 1, que se confundem)
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const NAME_MAX = 30;
const TASK_MAX = 80;
const MAX_MEMBERS = 12;
const MAX_REMAINING_MS = 180 * 60000; // o foco mais longo que o timer aceita
const STATES = new Set(['idle', 'running', 'paused']);

export function cleanName(name) {
    return String(name ?? '').trim().slice(0, NAME_MAX) || 'Anônimo';
}

/**
 * O que a pessoa conta de si: parado, focando ou pausado, em que tarefa e quanto falta.
 * Vem do navegador, então tudo é conferido; o que não fizer sentido vira "parado".
 */
export function cleanStatus(status) {
    const state = STATES.has(status?.state) ? status.state : 'idle';
    if (state === 'idle') return { state, taskTitle: '', remainingMs: 0 };
    const remaining = Number(status.remainingMs);
    return {
        state,
        taskTitle: String(status.taskTitle ?? '').trim().slice(0, TASK_MAX),
        remainingMs: Number.isFinite(remaining) ? Math.min(Math.max(Math.round(remaining), 0), MAX_REMAINING_MS) : 0,
    };
}

/**
 * @param {object} options
 * @param {() => string} options.generateCode Código novo de 6 letras
 * @param {() => number} [options.now] Relógio (trocado nos testes)
 */
export function createFocusRooms({ generateCode, now = Date.now }) {
    // código → Map(id da pessoa → { id, name, state, taskTitle, endsAt, remainingMs })
    const rooms = new Map();

    /** Guarda o fim do foco pelo relógio do servidor: assim quem chega depois vê o tempo certo */
    function applyStatus(member, status) {
        const clean = cleanStatus(status);
        member.state = clean.state;
        member.taskTitle = clean.taskTitle;
        member.remainingMs = clean.remainingMs;
        member.endsAt = clean.state === 'running' ? now() + clean.remainingMs : null;
    }

    function addMember(room, id, name, status) {
        const member = { id, name: cleanName(name) };
        applyStatus(member, status);
        room.set(id, member);
    }

    /** Quem está na sala, na ordem em que entrou, com o tempo que falta agora */
    function members(code) {
        const room = rooms.get(code);
        if (!room) return [];
        const at = now();
        return [...room.values()].map(m => ({
            id: m.id,
            name: m.name,
            state: m.state,
            taskTitle: m.taskTitle,
            remainingMs: m.state === 'running' ? Math.max(0, m.endsAt - at) : m.remainingMs,
        }));
    }

    function create(memberId, name, status) {
        let code;
        do { code = generateCode(); } while (rooms.has(code));
        const room = new Map();
        rooms.set(code, room);
        addMember(room, memberId, name, status);
        return { code, members: members(code) };
    }

    /** @returns {{ code: string, members: Array } | { error: string }} */
    function join(rawCode, memberId, name, status) {
        const code = String(rawCode ?? '').trim().toUpperCase();
        if (!CODE_RE.test(code)) return { error: 'Código inválido: são 6 letras e números' };
        const room = rooms.get(code);
        if (!room) return { error: 'Sala não encontrada' };
        if (!room.has(memberId) && room.size >= MAX_MEMBERS) return { error: `A sala está cheia (até ${MAX_MEMBERS} pessoas)` };
        addMember(room, memberId, name, status);
        return { code, members: members(code) };
    }

    /** @returns {boolean} false se a pessoa não está na sala */
    function update(code, memberId, status) {
        const member = rooms.get(code)?.get(memberId);
        if (!member) return false;
        applyStatus(member, status);
        return true;
    }

    /** Tira a pessoa; a sala vazia deixa de existir */
    function leave(code, memberId) {
        const room = rooms.get(code);
        if (!room) return;
        room.delete(memberId);
        if (room.size === 0) rooms.delete(code);
    }

    return { create, join, update, leave, members, has: code => rooms.has(code) };
}
