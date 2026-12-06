/* ============================================
   pdf-store.test.js — Conferência do PDF antes de guardar (shared/pdf-store.js)
   Guardar, ler e apagar no IndexedDB são testados no e2e (e2e/pdf-pane.spec.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/pdf-store.js'), 'utf-8');
eval(code.replace('const PdfStore =', 'globalThis.PdfStore ='));

const bytes = (text) => new TextEncoder().encode(text);

describe('PdfStore.check', () => {
    it('aceita um arquivo que começa com %PDF-', () => {
        expect(PdfStore.check({ size: 1200 }, bytes('%PDF-1.7'))).toEqual({ ok: true });
    });

    it('recusa o que não é PDF, mesmo com nome .pdf', () => {
        expect(PdfStore.check({ size: 1200 }, bytes('PK\u0003\u0004')).error).toBe('Esse arquivo não é um PDF');
        expect(PdfStore.check({ size: 3 }, bytes('%PD')).error).toBe('Esse arquivo não é um PDF');
    });

    it('recusa arquivo vazio e arquivo grande demais', () => {
        expect(PdfStore.check({ size: 0 }, bytes('')).error).toBe('O arquivo está vazio');
        expect(PdfStore.check({ size: PdfStore.MAX_BYTES + 1 }, bytes('%PDF-')).error).toBe('O PDF passa de 50 MB');
    });
});
