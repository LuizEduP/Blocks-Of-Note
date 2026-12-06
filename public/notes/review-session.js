// ============================================
// notes/review-session.js — Janela de revisão dos cartões
// Mostra a pergunta, revela a resposta e grava a agenda de cada resposta.
// Agenda e leitura dos cartões: shared/review.js
// ============================================

const ReviewSession = (() => {
    'use strict';

    const el = {
        button: document.getElementById('btn-review'),
        count: document.getElementById('review-count'),
        modal: document.getElementById('review-modal'),
        sheet: document.getElementById('review-sheet'),
        progress: document.getElementById('review-progress'),
        trackFill: document.getElementById('review-track-fill'),
        card: document.getElementById('review-card'),
        source: document.getElementById('review-source'),
        question: document.getElementById('review-question'),
        answer: document.getElementById('review-answer'),
        message: document.getElementById('review-message'),
        foot: document.getElementById('review-foot'),
        show: document.getElementById('review-show'),
        grades: document.getElementById('review-grades'),
        close: document.getElementById('review-close'),
    };

    const session = {
        open: false,
        queue: [],        // cartões que faltam; "Errei" devolve o cartão para o fim
        done: 0,
        revealed: false,
        returnFocus: null,
        exams: new Map(), // nota → prova desta semana, para o aviso no cartão
    };

    function today() {
        return Utils.toDateKey(new Date());
    }

    /** 1 → "1 cartão", 3 → "3 cartões" */
    function cardsLabel(n) {
        return `${n} ${n === 1 ? 'cartão' : 'cartões'}`;
    }

    function cards() {
        return Review.allCards(NotesStorage.getNotes());
    }

    /** Prova desta semana de cada nota com a #tag da matéria: nota → prova */
    function examsByNote() {
        const exams = Exams.getExams();
        const byNote = new Map();
        NotesStorage.getNotes().forEach(note => {
            const exam = Exams.examForTags(Markdown.tags(note.content), exams, today());
            if (exam) byNote.set(note.id, exam);
        });
        return byNote;
    }

    /** Fila de hoje: na semana da prova, os cartões da matéria entram e vêm primeiro */
    function dueToday() {
        return Review.dueCards(cards(), Review.getStates(), today(), new Set(examsByNote().keys()));
    }

    /** Número no botão Revisar: quantos cartões pedem revisão hoje */
    function updateCount() {
        const n = dueToday().length;
        el.count.textContent = String(n);
        el.count.hidden = n === 0;
        el.button.setAttribute('aria-label', n ? `Revisar ${cardsLabel(n)}` : 'Revisar cartões');
    }

    /** Pergunta e resposta em Markdown. [[links]] e #tags viram só texto aqui, para não tirar da revisão */
    function renderText(target, md) {
        target.innerHTML = Markdown.render(md);
        target.querySelectorAll('a[href]').forEach(a => {
            if (a.getAttribute('href').startsWith('#')) {
                a.replaceWith(document.createTextNode(a.textContent));
            } else {
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
            }
        });
    }

    function setProgress() {
        const left = session.queue.length;
        el.progress.textContent = left ? `${left} restante${left > 1 ? 's' : ''}` : '';
        const total = session.done + left;
        el.trackFill.style.transform = `scaleX(${total ? session.done / total : 1})`;
    }

    function showCard() {
        const card = session.queue[0];
        const exam = session.exams.get(card.noteId);
        session.revealed = false;
        el.message.hidden = true;
        el.card.hidden = false;
        el.foot.hidden = false;
        el.source.textContent = exam ? `${card.noteTitle} · ${exam.title} ${Exams.countdown(exam.days)}` : card.noteTitle;
        renderText(el.question, card.question);
        renderText(el.answer, card.answer);
        el.answer.hidden = true;
        el.grades.hidden = true;
        el.show.hidden = false;
        setProgress();
        // Cada cartão entra com a mesma animação curta
        el.card.classList.remove('is-entering');
        void el.card.offsetWidth;
        el.card.classList.add('is-entering');
        el.show.focus();
    }

    /** Reveal with masks: a resposta desce por uma máscara e as respostas possíveis tomam o lugar do botão */
    function reveal() {
        if (session.revealed || !session.queue.length) return;
        session.revealed = true;
        const intervals = Review.intervalsFor(Review.getStates()[session.queue[0].id]);
        el.grades.querySelectorAll('.review-grade').forEach(btn => {
            btn.querySelector('.review-grade-when').textContent = Review.formatInterval(intervals[btn.dataset.grade]);
        });
        el.answer.hidden = false;
        el.show.hidden = true;
        el.grades.hidden = false;
        // Fitts: "Bom" é a resposta mais comum, já fica com o foco (Enter confirma)
        el.grades.querySelector('[data-grade="good"]').focus();
    }

    function grade(value) {
        if (!session.revealed) return;
        const card = session.queue.shift();
        Review.saveState(card.id, Review.schedule(Review.getStates()[card.id], value, today()));
        if (value === 'again') session.queue.push(card);
        else session.done++;
        if (session.queue.length) showCard();
        else showMessage('done');
    }

    /** "amanhã" ou "9 de dezembro" */
    function formatDay(dateKey) {
        if (dateKey === Review.addDays(today(), 1)) return 'amanhã';
        const [y, m, d] = dateKey.split('-').map(Number);
        return `em ${new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`;
    }

    function nextLine() {
        const next = Review.nextDue(cards(), Review.getStates(), today());
        return next ? `A próxima revisão é ${formatDay(next.date)}, com ${cardsLabel(next.count)}.` : '';
    }

    function showMessage(kind) {
        const texts = {
            empty: {
                title: 'Nenhum cartão ainda',
                body: `<p>Escreva uma linha assim em qualquer nota:</p>
                       <p><code>Derivada de sen x :: cos x</code></p>
                       <p>O que vem antes do <code>::</code> é a pergunta, o que vem depois é a resposta. Ou esconda um trecho da frase entre chaves duplas:</p>
                       <p><code>A mitocôndria produz {{ATP}}</code></p>
                       <p>Cada cartão volta no dia certo para você não esquecer.</p>`,
            },
            none: { title: 'Nada para revisar hoje', body: `<p>${nextLine()}</p>` },
            done: {
                title: 'Revisão concluída',
                body: `<p>${cardsLabel(session.done)} ${session.done === 1 ? 'revisado' : 'revisados'}. ${nextLine()}</p>`,
            },
        }[kind];
        el.card.hidden = true;
        el.foot.hidden = true;
        el.message.hidden = false;
        el.message.innerHTML = `
            <h3 class="review-message-title">${texts.title}</h3>
            ${texts.body}
            <button class="ui-btn ui-btn--primary review-message-close">${kind === 'empty' ? 'Entendi' : 'Fechar'}</button>`;
        el.message.querySelector('.review-message-close').addEventListener('click', close);
        setProgress();
        if (kind === 'done') Utils.pulse(el.message);
        el.message.querySelector('.review-message-close').focus();
    }

    /** Expand the same element: a janela sai do botão Revisar, como o editor sai da ficha */
    function expandFromButton() {
        const from = el.button.getBoundingClientRect();
        const to = el.sheet.getBoundingClientRect();
        el.sheet.style.setProperty('--dx', `${(from.left + from.width / 2) - (to.left + to.width / 2)}px`);
        el.sheet.style.setProperty('--dy', `${(from.top + from.height / 2) - (to.top + to.height / 2)}px`);
        el.sheet.style.setProperty('--s', Math.max(0.2, from.width / to.width).toFixed(3));
        el.sheet.classList.remove('is-expanding');
        void el.sheet.offsetWidth;
        el.sheet.classList.add('is-expanding');
    }

    function open() {
        if (session.open) return;
        const all = cards();
        session.exams = examsByNote();
        session.queue = dueToday();
        session.done = 0;
        session.open = true;
        session.returnFocus = document.activeElement;
        el.modal.classList.add('modal-open');
        expandFromButton();

        if (!all.length) showMessage('empty');
        else if (!session.queue.length) showMessage('none');
        else showCard();
    }

    function close() {
        if (!session.open) return;
        session.open = false;
        el.modal.classList.remove('modal-open');
        updateCount();
        if (session.done) Utils.pulse(el.button);
        const back = session.returnFocus;
        (back && back !== document.body && document.contains(back) ? back : el.button).focus();
    }

    /** Abre a nota de onde veio o cartão (para ver o contexto) */
    function openSource() {
        const noteId = session.queue[0]?.noteId;
        close();
        if (noteId) NotesApp.openNote(noteId);
    }

    /** Tab circula só dentro da janela */
    function trapFocus(e) {
        const focusable = [...el.sheet.querySelectorAll('button')].filter(b => !b.closest('[hidden]'));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function handleKeys(e) {
        if (!session.open || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key === 'Tab') { trapFocus(e); return; }
        if (!session.queue.length || el.card.hidden) return;
        if (!session.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); return; }
        const value = Review.GRADES[Number(e.key) - 1];
        if (session.revealed && value) { e.preventDefault(); grade(value); }
    }

    function init() {
        el.button.addEventListener('click', open);
        el.close.addEventListener('click', close);
        el.show.addEventListener('click', reveal);
        el.source.addEventListener('click', openSource);
        el.grades.addEventListener('click', (e) => {
            const btn = e.target.closest('.review-grade');
            if (btn) grade(btn.dataset.grade);
        });
        el.modal.addEventListener('click', (e) => { if (e.target === el.modal) close(); });
        document.addEventListener('keydown', handleKeys);
        // Revisões feitas em outro aparelho mudam quantos cartões faltam hoje
        window.addEventListener('review-synced', updateCount);
        window.addEventListener('exams-changed', updateCount);
        updateCount();
    }

    return { init, open, updateCount };
})();

document.addEventListener('DOMContentLoaded', () => ReviewSession.init());
