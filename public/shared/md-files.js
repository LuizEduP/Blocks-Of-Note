/* ============================================
   md-files.js — Notas e documentos em arquivos .md
   Exportar: um .zip com uma pasta Notas/ e uma Documentos/, um .md por item
   (abre no Obsidian, no VS Code ou em qualquer editor).
   Importar: cada .md vira uma nota, com o nome do arquivo como título.
   O .zip é montado aqui mesmo (sem compressão), sem biblioteca de fora.
   Funções puras, testadas em tests/md-files.test.js
   ============================================ */

const MdFiles = (() => {
    'use strict';

    const NAME_MAX = 80;
    const IMPORT_MAX_BYTES = 1024 * 1024;   // 1 MB por arquivo: bem mais que o limite de uma nota
    const MD_RE = /\.(md|markdown|txt)$/i;

    /** Nome de arquivo seguro no Windows, Mac e Linux, sem repetir os já usados */
    function fileName(title, used) {
        const base = (String(title || '').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || 'Sem título').slice(0, NAME_MAX);
        let name = `${base}.md`;
        for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).md`;
        used.add(name.toLowerCase());
        return name;
    }

    /** Arquivos do .zip: as notas em Notas/ e os documentos em Documentos/ */
    function exportFiles(notes, docs) {
        const used = new Set();
        return [
            ...notes.map(n => ({ name: `Notas/${fileName(n.title, used)}`, text: n.content || '' })),
            ...docs.map(d => ({ name: `Documentos/${fileName(d.title, used)}`, text: d.content || '' })),
        ];
    }

    /**
     * Um arquivo importado vira { title, content }, ou { error } se não serve.
     * O título é o nome do arquivo sem a extensão, como no Obsidian.
     */
    function fromFile(name, text, contentMax) {
        if (!MD_RE.test(name)) return { error: `${name}: só arquivos .md, .markdown ou .txt` };
        const content = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
        if (content.length > contentMax) return { error: `${name}: passa de ${contentMax.toLocaleString('pt-BR')} caracteres` };
        const title = name.replace(/^.*[\\/]/, '').replace(MD_RE, '').trim().slice(0, 200);
        return { title, content };
    }

    /* ---------- .zip sem compressão (método "store") ---------- */

    const CRC_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
            table[n] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    /** Data e hora no formato do MS-DOS, que o .zip usa */
    function dosTime(date) {
        return {
            time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
            date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
        };
    }

    /**
     * Monta o .zip.
     * @param {Array<{ name: string, text: string }>} files
     * @returns {Uint8Array}
     */
    function zip(files, now = new Date()) {
        const enc = new TextEncoder();
        const { time, date } = dosTime(now);
        const locals = [];
        const centrals = [];
        let offset = 0;

        files.forEach(file => {
            const name = enc.encode(file.name);
            const data = enc.encode(file.text);
            const crc = crc32(data);

            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);          // versão
            local.setUint16(6, 0x0800, true);      // nomes em UTF-8
            local.setUint16(8, 0, true);           // sem compressão
            local.setUint16(10, time, true);
            local.setUint16(12, date, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, data.length, true);
            local.setUint32(22, data.length, true);
            local.setUint16(26, name.length, true);
            locals.push(new Uint8Array(local.buffer), name, data);

            const central = new DataView(new ArrayBuffer(46));
            central.setUint32(0, 0x02014b50, true);
            central.setUint16(4, 20, true);
            central.setUint16(6, 20, true);
            central.setUint16(8, 0x0800, true);
            central.setUint16(10, 0, true);
            central.setUint16(12, time, true);
            central.setUint16(14, date, true);
            central.setUint32(16, crc, true);
            central.setUint32(20, data.length, true);
            central.setUint32(24, data.length, true);
            central.setUint16(28, name.length, true);
            central.setUint32(42, offset, true);
            centrals.push(new Uint8Array(central.buffer), name);

            offset += 30 + name.length + data.length;
        });

        const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, files.length, true);
        end.setUint16(10, files.length, true);
        end.setUint32(12, centralSize, true);
        end.setUint32(16, offset, true);

        const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
        const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
        let at = 0;
        parts.forEach(p => { out.set(p, at); at += p.length; });
        return out;
    }

    /** Baixa bytes ou texto como arquivo */
    function download(name, data, type) {
        const url = URL.createObjectURL(new Blob([data], { type }));
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return { IMPORT_MAX_BYTES, fileName, exportFiles, fromFile, crc32, zip, download };
})();
