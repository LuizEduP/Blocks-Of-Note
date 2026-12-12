/* ============================================
   history.test.js — Histórico de versões (shared/history.js)
   O IndexedDB fica com o e2e
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/history.js'), 'utf-8');
eval(code.replace('const VersionHistory =', 'globalThis.VersionHistory ='));

const { addVersion, MAX_VERSIONS } = VersionHistory;
const at = (min) => new Date(2026, 11, 12, 10, min);

describe('VersionHistory.addVersion', () => {
    it('a mais nova fica primeiro; igual à última não entra', () => {
        const one = addVersion([], { title: 'A', content: '1' }, null, at(0));
        expect(one).toEqual([{ at: at(0).toISOString(), title: 'A', content: '1', session: null }]);
        expect(addVersion(one, { title: 'A', content: '1' }, 's1', at(5))).toBeNull();
        const two = addVersion(one, { title: 'A', content: '12' }, 's1', at(5));
        expect(two.map(v => v.content)).toEqual(['12', '1']);
    });

    it('as gravações da mesma edição viram uma versão só; outra edição abre outra', () => {
        let list = addVersion([], { title: 'A', content: 'abrir' }, null, at(0));
        list = addVersion(list, { title: 'A', content: 'abrir e' }, 's1', at(1));
        list = addVersion(list, { title: 'A', content: 'abrir e escrever' }, 's1', at(2));
        expect(list.map(v => v.content)).toEqual(['abrir e escrever', 'abrir']);
        list = addVersion(list, { title: 'A', content: 'outro dia' }, 's2', at(30));
        expect(list.map(v => v.content)).toEqual(['outro dia', 'abrir e escrever', 'abrir']);
        // O retrato ao abrir (null) nunca se junta ao anterior
        list = addVersion(list, { title: 'B', content: 'outro dia' }, null, at(40));
        expect(list).toHaveLength(4);
    });

    it(`guarda no máximo ${MAX_VERSIONS}`, () => {
        let list = [];
        for (let i = 0; i < MAX_VERSIONS + 5; i++) list = addVersion(list, { title: 'A', content: String(i) }, null, at(i));
        expect(list).toHaveLength(MAX_VERSIONS);
        expect(list[0].content).toBe(String(MAX_VERSIONS + 4));
    });
});
