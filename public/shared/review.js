/* ============================================
   review.js — Revisão espaçada a partir das notas
   Uma linha "pergunta :: resposta" em qualquer nota vira um cartão, e cada
   {{lacuna}} numa linha vira um cartão que esconde aquele trecho.
   A agenda de cada cartão (quando volta, intervalo, facilidade) fica em
   commentarium_review_cards e sincroniza com a tabela review_cards (sync.js);
   o texto do cartão continua só na nota.
   Agenda no estilo SM-2 (o do Anki), contada em dias.
   As funções puras são testadas em tests/review.test.js
   ============================================ */

const Review = (() => {
    'use strict';

    const STATES_KEY = 'commentarium_review_cards';
    const GRADES = ['again', 'hard', 'good', 'easy'];
    const NEW_CARD = { interval: 0, ease: 2.5, reps: 0 };
    const MIN_EASE = 1.3;

    // Item de lista e checkbox opcionais, pergunta, " :: " com espaços, resposta.
    // Os espaços evitam confundir com código como std::cout
    const CARD_RE = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?(.+?)\s+::\s+(.+?)\s*$/;
    const FENCE_RE = /^\s*```/;
    // {{trecho}} com pelo menos um caractere que não seja espaço
    const CLOZE_RE = /\{\{([^{}\n]*[^{}\s][^{}\n]*)\}\}/g;
    // `código` na linha: lá dentro {{ }} é template (Vue, Jinja), não lacuna
    const INLINE_CODE_RE = /(`[^`\n]*`)/;
    const LIST_PREFIX_RE = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?/;
    const BLANK = '**[…]**';

    /** Hash curto e estável do texto (djb2), para o id do cartão */
    function hash(text) {
        let h = 5381;
        for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
        return (h >>> 0).toString(36);
    }

    function outsideInlineCode(text, fn) {
        return text.split(INLINE_CODE_RE).map((part, i) => (i % 2 === 1 ? part : fn(part))).join('');
    }

    /** A linha com a lacuna número `target` trocada por show(trecho) e as outras abertas */
    function fillCloze(text, target, show) {
        let n = -1;
        return outsideInlineCode(text, part => part.replace(CLOZE_RE, (_, inner) => {
            n++;
            return n === target ? show(inner.trim()) : inner.trim();
        }));
    }

    /**
     * Um cartão por {{lacuna}} da linha: a pergunta esconde só ela,
     * a resposta é a frase inteira com o trecho em negrito.
     */
    function clozeCards(line) {
        const text = line.replace(LIST_PREFIX_RE, '').trim();
        let count = 0;
        outsideInlineCode(text, part => { count += (part.match(CLOZE_RE) || []).length; return part; });
        return Array.from({ length: count }, (_, i) => ({
            question: fillCloze(text, i, () => BLANK),
            answer: fillCloze(text, i, inner => `**${inner}**`),
        }));
    }

    function cardsInLine(line) {
        const m = line.match(CARD_RE);
        if (m) return [{ question: m[1].trim(), answer: m[2].trim() }];
        return clozeCards(line);
    }

    /**
     * Cartões de uma nota, na ordem do texto. O id junta a nota e a pergunta:
     * mudar a resposta mantém a agenda; mudar a pergunta cria um cartão novo.
     */
    function parseCards(note) {
        const cards = [];
        const seen = new Set();
        let inFence = false;
        (note.content || '').split('\n').forEach(line => {
            if (FENCE_RE.test(line)) { inFence = !inFence; return; }
            if (inFence) return;
            cardsInLine(line).forEach(({ question, answer }) => {
                const id = `${note.id}:${hash(question.toLowerCase().replace(/\s+/g, ' '))}`;
                if (seen.has(id)) return;
                seen.add(id);
                cards.push({ id, noteId: note.id, noteTitle: note.title || 'Sem título', question, answer });
            });
        });
        return cards;
    }

    function allCards(notes) {
        return notes.flatMap(parseCards);
    }

    /** "2026-12-05" + 3 → "2026-12-08", no calendário local */
    function addDays(dateKey, days) {
        const [y, m, d] = dateKey.split('-').map(Number);
        return Utils.toDateKey(new Date(y, m - 1, d + days));
    }

    /** Em quantos dias o cartão volta para cada resposta possível */
    function intervalsFor(state) {
        const s = state || NEW_CARD;
        const good = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.max(s.interval + 1, Math.round(s.interval * s.ease));
        const hard = s.reps === 0 ? 1 : Math.min(good, Math.max(s.interval + 1, Math.round(s.interval * 1.2)));
        const easy = Math.max(good + 1, s.reps === 0 ? 4 : Math.round(good * 1.3));
        return { again: 0, hard, good, easy };
    }

    /**
     * Nova agenda depois de responder.
     * "Errei" recomeça o cartão e o deixa para hoje mesmo; as outras respostas o afastam.
     */
    function schedule(state, grade, today) {
        if (!GRADES.includes(grade)) throw new RangeError(`Resposta de revisão inválida: ${grade}`);
        const s = state || NEW_CARD;
        const interval = intervalsFor(s)[grade];
        const easeChange = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 }[grade];
        return {
            interval,
            ease: Math.round(Math.max(MIN_EASE, s.ease + easeChange) * 100) / 100,
            reps: grade === 'again' ? 0 : s.reps + 1,
            due: addDays(today, interval),
        };
    }

    /** Dia (local) da última resposta ao cartão */
    function answeredOn(state) {
        const time = Date.parse(state.updatedAt || '');
        return Number.isNaN(time) ? null : Utils.toDateKey(new Date(time));
    }

    /**
     * Cartões para hoje: os atrasados primeiro (mais antigos antes), depois os novos na ordem das notas.
     * Os das notas em examNotes (matéria de uma prova nesta semana) entram mesmo antes da data,
     * se ainda não foram respondidos hoje, e vêm antes de todos.
     */
    function dueCards(cards, states, today, examNotes = new Set()) {
        const isExam = c => examNotes.has(c.noteId);
        const isDue = c => states[c.id].due <= today || (isExam(c) && answeredOn(states[c.id]) !== today);
        const review = cards.filter(c => states[c.id] && isDue(c))
            .sort((a, b) => states[a.id].due.localeCompare(states[b.id].due));
        const fresh = cards.filter(c => !states[c.id]);
        const queue = [...review, ...fresh];
        return [...queue.filter(isExam), ...queue.filter(c => !isExam(c))];
    }

    /** Próximo dia com revisão depois de hoje e quantos cartões voltam nele */
    function nextDue(cards, states, today) {
        const dates = cards.map(c => states[c.id]?.due).filter(d => d && d > today).sort();
        if (!dates.length) return null;
        return { date: dates[0], count: dates.filter(d => d === dates[0]).length };
    }

    /** 0 → "agora", 1 → "1 dia", 45 → "2 meses" */
    function formatInterval(days) {
        if (days === 0) return 'agora';
        if (days < 30) return `${days} dia${days > 1 ? 's' : ''}`;
        if (days < 365) {
            const months = Math.round(days / 30);
            return `${months} ${months > 1 ? 'meses' : 'mês'}`;
        }
        const years = Math.round(days / 365);
        return `${years} ano${years > 1 ? 's' : ''}`;
    }

    /* ---------- Agenda gravada ---------- */

    // Agenda de cartão que sumiu da nota fica guardada: num aparelho cujas notas
    // ainda não sincronizaram, apagá-la perderia o progresso do cartão
    const sync = SyncEngine.create({
        table: 'review_cards',
        localKey: STATES_KEY,
        eventName: 'review-synced',
        toRecord: (item, userId) => ({
            id: item.id,
            user_id: userId,
            interval_days: item.interval,
            ease: item.ease,
            reps: item.reps,
            due: item.due,
            updated_at: item.updatedAt,
        }),
        fromRecord: (row) => ({
            id: row.id,
            interval: row.interval_days,
            ease: Number(row.ease),   // numeric pode chegar como texto
            reps: row.reps,
            due: row.due,
            updatedAt: row.updated_at,
        }),
    });

    /** Agenda por id do cartão: { [cardId]: { interval, ease, reps, due } } */
    function getStates() {
        return Object.fromEntries(sync.readLocal().map(item => [item.id, item]));
    }

    function saveState(cardId, state) {
        const items = sync.readLocal().filter(item => item.id !== cardId);
        items.push({ id: cardId, ...state, updatedAt: new Date().toISOString() });
        sync.writeLocal(items);
        sync.schedule();
    }

    return {
        GRADES,
        parseCards,
        allCards,
        addDays,
        intervalsFor,
        schedule,
        dueCards,
        nextDue,
        formatInterval,
        getStates,
        saveState,
        init: sync.start,
    };
})();
