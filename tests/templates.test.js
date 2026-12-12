/* ============================================
   templates.test.js — Modelos (shared/templates.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/templates.js'), 'utf-8');
eval(code.replace('const Templates =', 'globalThis.Templates ='));

describe('Templates de fábrica', () => {
    it('cada um tem nome, dica e dá título e texto; a reunião leva a data', () => {
        Templates.BUILT_IN.forEach(t => {
            const made = Templates.use(t, new Date(2026, 11, 12));
            expect(t.name && t.hint).toBeTruthy();
            expect(made.title).toBeTruthy();
            expect(made.content.trim()).toBeTruthy();
            // {{ }} viraria lacuna de cartão nas notas
            expect(made.content).not.toMatch(/\{\{/);
        });
        expect(Templates.use(Templates.BUILT_IN.find(t => t.id === 'reuniao'), new Date(2026, 11, 12)).title).toBe('Reunião 12/12/2026');
    });
});

describe('Templates da pessoa', () => {
    beforeEach(() => store.clear());

    it('valida nome e texto', () => {
        expect(Templates.validate({ name: ' ', content: 'x' }).error).toMatch(/nome/);
        expect(Templates.validate({ name: 'a'.repeat(61), content: 'x' }).error).toMatch(/60/);
        expect(Templates.validate({ name: 'Ata', content: '  ' }).error).toMatch(/texto/);
        expect(Templates.validate({ name: '  Ata   semanal ', content: 'x' })).toEqual({ value: { name: 'Ata semanal', content: 'x' } });
    });

    it('salva, usa com o nome como título, troca o de mesmo nome e apaga', () => {
        const { template } = Templates.save({ name: 'Ata', content: '## Pauta' });
        expect(Templates.use(template)).toEqual({ title: 'Ata', content: '## Pauta' });
        Templates.save({ name: 'ata', content: '## Nova pauta' });
        expect(Templates.getCustom().map(t => t.content)).toEqual(['## Nova pauta']);
        Templates.remove(Templates.getCustom()[0].id);
        expect(Templates.getCustom()).toEqual([]);
    });
});
