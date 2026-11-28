/* ============================================
   utils.test.js — Testes de shared/utils.js
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/utils.js'), 'utf-8');
eval(code.replace('const Utils =', 'globalThis.Utils ='));

describe('Utils.toDateKey', () => {
    it('deve formatar a data local como YYYY-MM-DD', () => {
        expect(Utils.toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    });

    it('deve manter o dia local tarde da noite (toISOString viraria o dia em UTC-3)', () => {
        expect(Utils.toDateKey(new Date(2026, 10, 28, 22, 30))).toBe('2026-11-28');
    });

    it('deve manter o dia local logo após a meia-noite', () => {
        expect(Utils.toDateKey(new Date(2026, 10, 28, 0, 5))).toBe('2026-11-28');
    });
});
