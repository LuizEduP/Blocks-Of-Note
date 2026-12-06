/* ============================================
   review.test.js — Revisão espaçada (shared/review.js)
   ============================================ */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadModule(file, globalName) {
    const code = fs.readFileSync(path.resolve(__dirname, '../public/shared', file), 'utf-8');
    eval(code.replace(`const ${globalName} =`, `globalThis.${globalName} =`));
}
loadModule('sync.js', 'SyncEngine');
// Guarda as opções da sincronização para testar a conversão de e para a tabela
let syncOptions = null;
const realCreate = SyncEngine.create;
SyncEngine.create = (options) => { syncOptions = options; return realCreate(options); };
loadModule('review.js', 'Review');

// Login desligado: saveState só agenda a sincronização, que não faz nada
globalThis.SupabaseClient = { isAvailable: () => false };
globalThis.Auth = { getUser: () => null };
globalThis.window = new EventTarget();
const store = new Map();
globalThis.Storage = {
    safeGet: (key, fallback) => (store.has(key) ? JSON.parse(store.get(key)) : fallback),
    safeSet: (key, value) => { store.set(key, JSON.stringify(value)); return true; },
};
globalThis.Utils = {
    toDateKey: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
};

const note = (content, id = 'n1') => ({ id, title: 'Cálculo', content });

describe('Review.parseCards', () => {
    it('acha "pergunta :: resposta", também em listas e checkboxes', () => {
        const cards = Review.parseCards(note('# Derivadas\nDerivada de sen x :: cos x\n- Derivada de e^x :: e^x\n1. [ ] Regra da cadeia :: f(g(x))·g\'(x)\ntexto comum'));
        expect(cards.map(c => [c.question, c.answer])).toEqual([
            ['Derivada de sen x', 'cos x'],
            ['Derivada de e^x', 'e^x'],
            ['Regra da cadeia', 'f(g(x))·g\'(x)'],
        ]);
        expect(cards[0]).toMatchObject({ noteId: 'n1', noteTitle: 'Cálculo' });
    });

    it('não confunde código nem :: sem espaços com cartão', () => {
        const md = 'std::cout << x\n```\nQ :: dentro do bloco\n```\n:: sem pergunta\npergunta ::';
        expect(Review.parseCards(note(md))).toEqual([]);
    });

    it('o id muda com a pergunta, não com a resposta, e ignora maiúsculas e espaços', () => {
        const [a] = Review.parseCards(note('Capital da França :: Paris'));
        const [b] = Review.parseCards(note('capital  da   frança :: Paris, desde 508'));
        const [c] = Review.parseCards(note('Capital da Itália :: Roma'));
        expect(a.id).toBe(b.id);
        expect(a.id).not.toBe(c.id);
        expect(a.id.startsWith('n1:')).toBe(true);
    });

    it('a mesma pergunta duas vezes na nota vira um cartão só', () => {
        expect(Review.parseCards(note('A :: 1\nA :: 2'))).toHaveLength(1);
    });
});

describe('Review.parseCards com {{lacuna}}', () => {
    it('esconde o trecho na pergunta e mostra a frase inteira na resposta', () => {
        const [card] = Review.parseCards(note('- A mitocôndria produz {{ATP}} na respiração'));
        expect(card.question).toBe('A mitocôndria produz **[…]** na respiração');
        expect(card.answer).toBe('A mitocôndria produz **ATP** na respiração');
    });

    it('cada lacuna da linha vira um cartão, com as outras à mostra', () => {
        const cards = Review.parseCards(note('{{Paris}} é a capital da {{França}}'));
        expect(cards.map(c => c.question)).toEqual([
            '**[…]** é a capital da França',
            'Paris é a capital da **[…]**',
        ]);
        expect(new Set(cards.map(c => c.id)).size).toBe(2);
    });

    it('mudar o trecho escondido mantém a agenda do cartão', () => {
        const [a] = Review.parseCards(note('Capital da França: {{Paris}}'));
        const [b] = Review.parseCards(note('Capital da França: {{Paris, desde 508}}'));
        expect(a.id).toBe(b.id);
    });

    it('ignora {{ }} vazio, dentro de `código` e em bloco de código', () => {
        const md = 'nada {{ }} aqui\nNo Vue: `{{ nome }}` mostra o valor\n```\n{{dentro}}\n```';
        expect(Review.parseCards(note(md))).toEqual([]);
    });

    it('linha com :: continua sendo pergunta e resposta', () => {
        const [card] = Review.parseCards(note('Quem produz {{ATP}}? :: mitocôndria'));
        expect(card.answer).toBe('mitocôndria');
    });
});

describe('Review.schedule', () => {
    const today = '2026-12-05';

    it('cartão novo: Errei fica para hoje, Bom volta amanhã, Fácil em 4 dias', () => {
        expect(Review.schedule(null, 'again', today)).toMatchObject({ interval: 0, reps: 0, due: today });
        expect(Review.schedule(null, 'good', today)).toMatchObject({ interval: 1, reps: 1, due: '2026-12-06', ease: 2.5 });
        expect(Review.schedule(null, 'easy', today)).toMatchObject({ interval: 4, due: '2026-12-09', ease: 2.65 });
    });

    it('acertar seguido afasta cada vez mais', () => {
        let s = Review.schedule(null, 'good', today);
        s = Review.schedule(s, 'good', s.due);
        expect(s.interval).toBe(3);
        s = Review.schedule(s, 'good', s.due);
        expect(s.interval).toBe(8);
        expect(s.due).toBe('2026-12-17');
    });

    it('Errei recomeça o cartão e baixa a facilidade, sem passar do mínimo', () => {
        let s = { interval: 20, ease: 1.4, reps: 5 };
        s = Review.schedule(s, 'again', today);
        expect(s).toMatchObject({ interval: 0, reps: 0, ease: 1.3, due: today });
    });

    it('Difícil < Bom < Fácil para o mesmo cartão', () => {
        const { hard, good, easy } = Review.intervalsFor({ interval: 3, ease: 2.5, reps: 2 });
        expect(hard).toBeLessThan(good);
        expect(good).toBeLessThan(easy);
    });

    it('recusa resposta desconhecida', () => {
        expect(() => Review.schedule(null, 'talvez', today)).toThrow(RangeError);
    });

    it('addDays atravessa o mês e o ano', () => {
        expect(Review.addDays('2026-12-30', 3)).toBe('2027-01-02');
    });
});

describe('Review: fila e agenda', () => {
    const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const states = {
        a: { due: '2026-12-05' },
        b: { due: '2026-12-01' },
        c: { due: '2026-12-09' },
    };

    it('dueCards traz os atrasados (mais antigos antes) e depois os novos', () => {
        expect(Review.dueCards(cards, states, '2026-12-05').map(c => c.id)).toEqual(['b', 'a', 'd']);
    });

    it('na semana da prova, os cartões da matéria entram antes da data e vêm primeiro', () => {
        const withNotes = [{ id: 'a', noteId: 'n1' }, { id: 'c', noteId: 'calc' }, { id: 'd', noteId: 'n1' }];
        const yesterday = new Date(2026, 11, 4, 20).toISOString();
        const s = { a: { due: '2026-12-05' }, c: { due: '2026-12-09', updatedAt: yesterday } };
        // "c" só voltaria dia 9, mas a prova de cálculo é nesta semana
        expect(Review.dueCards(withNotes, s, '2026-12-05', new Set(['calc'])).map(c => c.id)).toEqual(['c', 'a', 'd']);
    });

    it('cartão da prova respondido hoje não volta de novo no mesmo dia', () => {
        const withNotes = [{ id: 'c', noteId: 'calc' }];
        const answeredToday = new Date(2026, 11, 5, 9).toISOString();
        const s = { c: { due: '2026-12-08', updatedAt: answeredToday } };
        expect(Review.dueCards(withNotes, s, '2026-12-05', new Set(['calc']))).toEqual([]);
    });

    it('nextDue diz o próximo dia com revisão e quantos cartões', () => {
        expect(Review.nextDue(cards, { ...states, d: { due: '2026-12-09' } }, '2026-12-05')).toEqual({ date: '2026-12-09', count: 2 });
        expect(Review.nextDue(cards, {}, '2026-12-05')).toBeNull();
    });

    it('formatInterval escreve dias, meses e anos', () => {
        expect(Review.formatInterval(0)).toBe('agora');
        expect(Review.formatInterval(1)).toBe('1 dia');
        expect(Review.formatInterval(8)).toBe('8 dias');
        expect(Review.formatInterval(45)).toBe('2 meses');
        expect(Review.formatInterval(30)).toBe('1 mês');
        expect(Review.formatInterval(400)).toBe('1 ano');
    });

});

describe('Review: agenda gravada e sincronizada', () => {
    beforeEach(() => store.clear());

    it('saveState troca a agenda do cartão e getStates devolve por id', () => {
        Review.saveState('a', { interval: 1, ease: 2.5, reps: 1, due: '2026-12-06' });
        Review.saveState('b', { interval: 0, ease: 2.3, reps: 0, due: '2026-12-05' });
        Review.saveState('a', { interval: 3, ease: 2.5, reps: 2, due: '2026-12-08' });

        const states = Review.getStates();
        expect(Object.keys(states).sort()).toEqual(['a', 'b']);
        expect(states.a).toMatchObject({ interval: 3, reps: 2, due: '2026-12-08' });
        expect(Date.parse(states.a.updatedAt)).not.toBeNaN();
    });

    it('a agenda vira uma linha de review_cards e volta igual', () => {
        Review.saveState('n1:abc', { interval: 3, ease: 2.35, reps: 2, due: '2026-12-08' });
        const item = JSON.parse(store.get('commentarium_review_cards'))[0];

        expect(syncOptions.table).toBe('review_cards');
        const row = syncOptions.toRecord(item, 'u1');
        expect(row).toEqual({
            id: 'n1:abc', user_id: 'u1', interval_days: 3, ease: 2.35, reps: 2,
            due: '2026-12-08', updated_at: item.updatedAt,
        });
        expect(syncOptions.fromRecord(row)).toEqual(item);
        // numeric do Postgres pode chegar como texto
        expect(syncOptions.fromRecord({ ...row, ease: '2.35' }).ease).toBe(2.35);
    });
});
