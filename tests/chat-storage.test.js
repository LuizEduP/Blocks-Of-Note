/* ============================================
   chat-storage.test.js — Imagens do chat (shared/chat-storage-supabase.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.resolve(__dirname, '../public/shared/chat-storage-supabase.js'), 'utf-8');
eval(code.replace('const ChatStorage =', 'globalThis.ChatStorage ='));

const ME = '11111111-1111-4111-8111-111111111111';
const FRIEND = '22222222-2222-4222-8222-222222222222';
const FILE_ID = '33333333-3333-4333-8333-333333333333';

// Supabase falso: guarda o que a página mandou para o Storage e para a tabela
let calls;
let insertError;
function fakeSupabase() {
    return {
        storage: {
            from: (bucket) => ({
                upload: async (p, file, opts) => { calls.upload.push({ bucket, path: p, opts }); return { error: null }; },
                remove: async (paths) => { calls.remove.push({ bucket, paths }); return { error: null }; },
                createSignedUrl: async (p) => { calls.signed.push(p); return { data: { signedUrl: 'https://cdn/' + p }, error: null }; },
            }),
        },
        from: () => ({
            insert: (row) => {
                calls.insert.push(row);
                return { select: () => ({ single: async () => (insertError ? { data: null, error: insertError } : { data: { id: 'm1', ...row }, error: null }) }) };
            },
        }),
    };
}

beforeEach(() => {
    calls = { upload: [], remove: [], insert: [], signed: [] };
    insertError = null;
    const sb = fakeSupabase();
    globalThis.SupabaseClient = { getClient: () => sb };
    globalThis.Auth = { getUser: () => ({ sub: ME, name: 'Eu' }) };
    globalThis.Friends = { getFriends: () => [] };
    globalThis.crypto.randomUUID = () => FILE_ID;
});

const image = (type = 'image/png', size = 1000) => ({ type, size });

describe('imagePath', () => {
    it('lê o caminho de uma mensagem de imagem', () => {
        const p = `${ME}/${FRIEND}/${FILE_ID}.png`;
        expect(ChatStorage.imagePath('image:' + p)).toBe(p);
    });

    it('texto comum e imagens antigas (data URL) não são caminho', () => {
        expect(ChatStorage.imagePath('oi, tudo bem?')).toBeNull();
        expect(ChatStorage.imagePath('data:image;data:image/png;base64,AAAA')).toBeNull();
        expect(ChatStorage.imagePath(null)).toBeNull();
    });

    it('recusa caminho fora do formato (outra pasta, outra extensão)', () => {
        expect(ChatStorage.imagePath('image:../segredo.png')).toBeNull();
        expect(ChatStorage.imagePath(`image:${ME}/${FILE_ID}.png`)).toBeNull();
        expect(ChatStorage.imagePath(`image:${ME}/${FRIEND}/${FILE_ID}.svg`)).toBeNull();
    });
});

describe('sendImage', () => {
    it('sobe para a pasta de quem envia/quem recebe e manda só o caminho na mensagem', async () => {
        const msg = await ChatStorage.sendImage(FRIEND, 'Ana', image('image/jpeg'));

        const expected = `${ME}/${FRIEND}/${FILE_ID}.jpg`;
        expect(calls.upload).toEqual([{ bucket: 'chat-images', path: expected, opts: { contentType: 'image/jpeg', upsert: false } }]);
        expect(calls.insert[0].content).toBe('image:' + expected);
        expect(calls.insert[0].content.length).toBeLessThan(2000);
        expect(ChatStorage.imagePath(msg.content)).toBe(expected);
    });

    it('recusa tipo que não é imagem aceita, antes de subir', async () => {
        await expect(ChatStorage.sendImage(FRIEND, 'Ana', image('image/svg+xml'))).rejects.toThrow('PNG, JPG, WebP ou GIF');
        expect(calls.upload).toHaveLength(0);
    });

    it('recusa imagem acima de 2 MB, antes de subir', async () => {
        await expect(ChatStorage.sendImage(FRIEND, 'Ana', image('image/png', 2 * 1024 * 1024 + 1))).rejects.toThrow('máx 2MB');
        expect(calls.upload).toHaveLength(0);
    });

    it('apaga a imagem do bucket se a mensagem não sair', async () => {
        insertError = new Error('falhou');
        await expect(ChatStorage.sendImage(FRIEND, 'Ana', image())).rejects.toThrow('falhou');
        expect(calls.remove).toEqual([{ bucket: 'chat-images', paths: [`${ME}/${FRIEND}/${FILE_ID}.png`] }]);
    });

    it('sem login não sobe nada', async () => {
        globalThis.Auth = { getUser: () => null };
        await expect(ChatStorage.sendImage(FRIEND, 'Ana', image())).rejects.toThrow('Faça login');
        expect(calls.upload).toHaveLength(0);
    });
});
