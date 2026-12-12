/* ============================================
   md-files.test.js — Exportar e importar .md (shared/md-files.js)
   ============================================ */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/md-files.js'), 'utf-8');
eval(code.replace('const MdFiles =', 'globalThis.MdFiles ='));

describe('MdFiles.fileName e exportFiles', () => {
    it('tira o que o sistema não aceita e não repete nomes', () => {
        const used = new Set();
        expect(MdFiles.fileName('Reunião: 12/12 "cliente"?', used)).toBe('Reunião 12 12 cliente.md');
        expect(MdFiles.fileName('reunião 12 12 cliente', used)).toBe('reunião 12 12 cliente (2).md');
        expect(MdFiles.fileName('   ', used)).toBe('Sem título.md');
        expect(MdFiles.fileName('Fim com ponto...', used)).toBe('Fim com ponto.md');
    });

    it('notas em Notas/ e documentos em Documentos/, com o texto como está', () => {
        const files = MdFiles.exportFiles([{ title: 'Ideias', content: '# Oi\n[[Plano]]' }], [{ title: 'Plano', content: 'texto' }]);
        expect(files).toEqual([
            { name: 'Notas/Ideias.md', text: '# Oi\n[[Plano]]' },
            { name: 'Documentos/Plano.md', text: 'texto' },
        ]);
    });
});

describe('MdFiles.fromFile', () => {
    it('o nome do arquivo vira o título; tira BOM e \\r\\n', () => {
        expect(MdFiles.fromFile('pasta/Receita de bolo.md', '﻿# Bolo\r\nfarinha', 50000)).toEqual({ title: 'Receita de bolo', content: '# Bolo\nfarinha' });
        expect(MdFiles.fromFile('lista.TXT', 'pão', 50000)).toEqual({ title: 'lista', content: 'pão' });
    });

    it('recusa outro tipo de arquivo e texto grande demais', () => {
        expect(MdFiles.fromFile('foto.png', '', 50000).error).toMatch(/só arquivos/);
        expect(MdFiles.fromFile('a.md', 'x'.repeat(11), 10).error).toMatch(/passa de 10/);
    });
});

describe('MdFiles.zip', () => {
    it('crc32 bate com o valor conhecido', () => {
        expect(MdFiles.crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
    });

    it('monta um .zip que dá para ler de volta: cabeçalhos, nomes em UTF-8 e o texto', () => {
        const bytes = MdFiles.zip([{ name: 'Notas/Ação.md', text: 'olá' }, { name: 'b.md', text: '' }], new Date(2026, 11, 12, 10, 30));
        const view = new DataView(bytes.buffer);
        expect(view.getUint32(0, true)).toBe(0x04034b50);
        const nameLen = view.getUint16(26, true);
        const dataLen = view.getUint32(18, true);
        const dec = new TextDecoder();
        expect(dec.decode(bytes.slice(30, 30 + nameLen))).toBe('Notas/Ação.md');
        expect(dec.decode(bytes.slice(30 + nameLen, 30 + nameLen + dataLen))).toBe('olá');
        // Fim do arquivo: 2 itens e o diretório central logo depois dos dados
        const end = bytes.length - 22;
        expect(view.getUint32(end, true)).toBe(0x06054b50);
        expect(view.getUint16(end + 10, true)).toBe(2);
        const centralAt = view.getUint32(end + 16, true);
        expect(view.getUint32(centralAt, true)).toBe(0x02014b50);
    });
});
