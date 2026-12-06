// ============================================
// workspace-rooms.js — Salas do Workspace salvas em disco e a miniatura
// Antes o quadro ficava só na memória e sumia quando o servidor reiniciava.
// Agora cada sala vira data/rooms/<CÓDIGO>.json, gravado pouco depois da
// última mudança. A miniatura (preview) alimenta o bloco de workspace
// dentro dos Documentos. Testado em tests/workspace-rooms.test.js
// ============================================

import fs from 'fs';
import path from 'path';

/** Códigos que viram nome de arquivo: só letras maiúsculas e números */
export const CODE_RE = /^[A-Z0-9]{2,12}$/;

const MAX_TEXT = 60;
const MAX_POINTS = 60;
const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/;

export function emptyRoom() {
    return { clients: new Set(), doc: { title: 'Sem título' }, blocks: [], arrows: [], strokes: [], messages: [] };
}

/** O que vai para o disco (sem os clientes conectados) */
export function toSaved(room) {
    return { doc: room.doc, blocks: room.blocks, arrows: room.arrows, strokes: room.strokes, messages: room.messages };
}

/** Arquivo lido do disco → sala; o que não tiver a forma certa vira vazio */
export function fromSaved(data) {
    const room = emptyRoom();
    if (!data || typeof data !== 'object') return room;
    if (data.doc && typeof data.doc.title === 'string') room.doc.title = data.doc.title;
    for (const key of ['blocks', 'arrows', 'strokes', 'messages']) {
        if (Array.isArray(data[key])) room[key] = data[key];
    }
    return room;
}

function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : 0;
}

function plainText(value) {
    const text = String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}

/** Até MAX_POINTS pontos por traço: a miniatura não precisa de mais */
function thin(points) {
    const list = Array.isArray(points) ? points.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : [];
    const step = Math.max(1, Math.ceil(list.length / MAX_POINTS));
    const kept = list.filter((_, i) => i % step === 0);
    if (list.length && kept[kept.length - 1] !== list[list.length - 1]) kept.push(list[list.length - 1]);
    return kept.map(p => [Math.round(p.x), Math.round(p.y)]);
}

/**
 * Miniatura do quadro: posições, formas, textos curtos, setas e traços.
 * Imagens viram só o retângulo (o conteúdo delas é base64 e pesado).
 */
export function preview(room) {
    const blocks = room.blocks.map(b => ({
        id: String(b.id),
        type: ['text', 'image', 'shape'].includes(b.type) ? b.type : 'text',
        shape: b.type === 'shape' ? String(b.shape || 'process') : null,
        x: num(b.x), y: num(b.y), w: Math.max(1, num(b.width)), h: Math.max(1, num(b.height)),
        text: b.type === 'image' ? '' : plainText(b.content),
    }));
    const byId = new Map(blocks.map(b => [b.id, b]));
    const arrows = room.arrows
        .map(a => [byId.get(a.from), byId.get(a.to)])
        .filter(([from, to]) => from && to)
        .map(([from, to]) => ({ x1: from.x + from.w / 2, y1: from.y + from.h / 2, x2: to.x + to.w / 2, y2: to.y + to.h / 2 }));
    const strokes = room.strokes
        .map(s => ({ color: COLOR_RE.test(String(s?.color || '')) ? s.color : null, size: Math.min(Math.max(num(s?.size) || 3, 1), 24), points: thin(s?.points) }))
        .filter(s => s.points.length > 1);

    const xs = [];
    const ys = [];
    blocks.forEach(b => { xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); });
    strokes.forEach(s => s.points.forEach(([x, y]) => { xs.push(x); ys.push(y); }));
    const bounds = xs.length
        ? { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
        : null;

    return { title: room.doc.title, blocks, arrows, strokes, bounds };
}

/**
 * Grava cada sala em <dir>/<CÓDIGO>.json, `delay` ms depois da última mudança.
 * @param {{ dir: string, delay?: number }} options
 */
export function createRoomStore({ dir, delay = 1500 }) {
    const timers = new Map();
    fs.mkdirSync(dir, { recursive: true });

    function file(code) {
        if (!CODE_RE.test(code)) throw new Error(`Código de sala inválido: ${code}`);
        return path.join(dir, `${code}.json`);
    }

    /** @returns {object|null} a sala salva, ou null se não existe */
    function load(code) {
        if (!CODE_RE.test(code)) return null;
        let raw;
        try {
            raw = fs.readFileSync(file(code), 'utf-8');
        } catch (err) {
            if (err.code === 'ENOENT') return null;
            throw err;
        }
        try {
            return fromSaved(JSON.parse(raw));
        } catch (err) {
            console.error(`Sala ${code} com arquivo estragado; ficou de fora`, err);
            return null;
        }
    }

    function write(code, room) {
        timers.delete(code);
        try {
            fs.writeFileSync(file(code), JSON.stringify(toSaved(room)), 'utf-8');
        } catch (err) {
            console.error(`Sala ${code} não foi salva em disco`, err);
        }
    }

    /** Junta várias mudanças seguidas numa gravação só */
    function schedule(code, room) {
        clearTimeout(timers.get(code)?.timer);
        timers.set(code, { room, timer: setTimeout(() => write(code, room), delay) });
    }

    /** Grava agora o que está esperando (ao desligar o servidor) */
    function flush() {
        for (const [code, { room, timer }] of timers) {
            clearTimeout(timer);
            write(code, room);
        }
    }

    return { load, schedule, flush, write };
}
