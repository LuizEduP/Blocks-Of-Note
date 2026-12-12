// ============================================
// hub/lessons.js — Grade de aulas no Hub
// Abre dentro do cartão "Hoje": as aulas de cada dia da semana (hoje
// primeiro) e o formulário que põe a mesma aula em vários dias.
// As aulas de hoje aparecem na linha do tempo (app.js, _renderToday).
// Os dados e as regras ficam em shared/timetable.js
// ============================================

const HubLessons = (() => {
    'use strict';

    const REFRESH_MS = 30000;
    const DAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
    const CLOSE_ICON = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

    let el = {};
    let shownDay = new Date().getDay();
    const picked = new Set();

    const esc = (text) => Utils.escapeHtml(String(text ?? ''));

    function dayButtons(selected, isPressed) {
        const today = new Date().getDay();
        // A semana começa na segunda: é como a grade da escola costuma vir
        return [1, 2, 3, 4, 5, 6, 0].map(d => `
            <button type="button" class="lessons-day${d === today ? ' is-today' : ''}" data-day="${d}" aria-pressed="${isPressed(d)}" aria-label="${DAY_NAMES[d]}" title="${DAY_NAMES[d]}">${DAY_LABELS[d]}</button>`).join('');
    }

    function renderList() {
        const lessons = Timetable.onWeekday(Timetable.getLessons(), shownDay);
        const now = new Date();
        const isToday = shownDay === now.getDay();
        const nowMin = now.getHours() * 60 + now.getMinutes();
        el.days.innerHTML = dayButtons(shownDay, d => d === shownDay);
        el.list.innerHTML = lessons.map(lesson => {
            const state = !isToday ? ''
                : Timetable.minutes(lesson.start) <= nowMin && nowMin < Timetable.minutes(lesson.end) ? ' is-now'
                : Timetable.minutes(lesson.end) <= nowMin ? ' is-past' : '';
            const meta = [lesson.place, lesson.tag && `#${lesson.tag}`].filter(Boolean).join(' · ');
            return `<div class="exam-item${state}" role="listitem">
                <span class="exam-text">
                    <span class="exam-title">${esc(lesson.subject)}</span>
                    ${meta ? `<span class="exam-meta">${esc(meta)}</span>` : ''}
                </span>
                <span class="lessons-time">${lesson.start}–${lesson.end}</span>
                <button class="exam-delete" type="button" data-id="${esc(lesson.id)}" aria-label="Tirar ${esc(lesson.subject)} de ${DAY_NAMES[lesson.weekday]}">${CLOSE_ICON}</button>
            </div>`;
        }).join('');
        el.empty.hidden = lessons.length > 0;
        el.empty.textContent = Timetable.getLessons().length
            ? `Nada ${shownDay === 0 || shownDay === 6 ? 'no' : 'na'} ${DAY_NAMES[shownDay]}`
            : 'Ponha o que se repete toda semana (aula, academia, trabalho): aparece em Hoje, no relógio e na Semana das Tarefas';
    }

    function renderPicker() {
        el.formDays.innerHTML = dayButtons(null, d => picked.has(d));
    }

    function openForm(open) {
        el.add.classList.toggle('is-open', open);
        el.form.hidden = !open;
        el.addBtn.setAttribute('aria-expanded', String(open));
        if (!open) {
            el.form.reset();
            el.addBtn.focus();
            return;
        }
        // Começa com o dia que está na tela: quem olha a quarta quer pôr aula na quarta
        picked.clear();
        picked.add(shownDay);
        renderPicker();
        const tags = new Set([...Timetable.tags(Timetable.getLessons()), ...NotesStorage.getNotes().flatMap(n => Markdown.tags(n.content))]);
        el.tagList.innerHTML = [...tags].map(t => `<option value="#${esc(t)}"></option>`).join('');
        el.form.classList.remove('ui-reveal');
        void el.form.offsetWidth;
        el.form.classList.add('ui-reveal');
        el.subject.focus();
    }

    function submit(e) {
        e.preventDefault();
        const result = Timetable.addLessons({
            subject: el.subject.value,
            tag: el.tag.value,
            days: [...picked],
            start: el.start.value,
            end: el.end.value,
            place: el.place.value,
        });
        if (result.error) {
            Toast.show(result.error, { type: 'error', duration: 2500 });
            return;
        }
        // Mostra um dos dias em que a aula entrou e pulsa a aula nova
        if (!result.lessons.some(l => l.weekday === shownDay)) shownDay = result.lessons[0].weekday;
        openForm(false);
        renderList();
        const lesson = result.lessons.find(l => l.weekday === shownDay);
        const button = el.list.querySelector(`.exam-delete[data-id="${CSS.escape(lesson.id)}"]`);
        Utils.pulse(button && button.closest('.exam-item'));
        if (result.lessons.length > 1) Toast.show(`Posto em ${result.lessons.length} dias`, { type: 'success', duration: 2000 });
    }

    function bind() {
        el.days.addEventListener('click', e => {
            const btn = e.target.closest('.lessons-day');
            if (!btn) return;
            shownDay = Number(btn.dataset.day);
            renderList();
            el.days.querySelector(`[data-day="${shownDay}"]`).focus();
        });
        el.formDays.addEventListener('click', e => {
            const btn = e.target.closest('.lessons-day');
            if (!btn) return;
            const day = Number(btn.dataset.day);
            if (picked.has(day)) picked.delete(day);
            else picked.add(day);
            btn.setAttribute('aria-pressed', String(picked.has(day)));
        });
        el.list.addEventListener('click', e => {
            const btn = e.target.closest('.exam-delete');
            if (!btn) return;
            const lesson = Timetable.getLessons().find(l => l.id === btn.dataset.id);
            if (lesson && confirm(`Tirar ${lesson.subject} de ${DAY_NAMES[lesson.weekday]}, ${lesson.start}?`)) Timetable.deleteLesson(lesson.id);
        });
        el.addBtn.addEventListener('click', () => openForm(true));
        document.getElementById('lesson-cancel').addEventListener('click', () => openForm(false));
        el.form.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.preventDefault(); openForm(false); }
        });
        el.form.addEventListener('submit', submit);
        el.toggle.addEventListener('click', () => openGrade(el.body.hidden));
        window.addEventListener('timetable-changed', renderList);
        setInterval(renderList, REFRESH_MS);
    }

    /** Expand the same element: a grade se abre dentro do cartão "Hoje", revelada por máscara */
    function openGrade(open) {
        el.body.hidden = !open;
        el.toggle.setAttribute('aria-expanded', String(open));
        if (!open) return;
        shownDay = new Date().getDay();
        renderList();
        el.body.classList.remove('ui-reveal');
        void el.body.offsetWidth;
        el.body.classList.add('ui-reveal');
    }

    function init() {
        el = {
            toggle: document.getElementById('lessons-toggle'),
            body: document.getElementById('lessons-body'),
            days: document.getElementById('lessons-days'),
            list: document.getElementById('lessons-list'),
            empty: document.getElementById('lessons-empty'),
            add: document.getElementById('lesson-add'),
            addBtn: document.getElementById('lesson-add-btn'),
            form: document.getElementById('lesson-form'),
            subject: document.getElementById('lesson-subject'),
            tag: document.getElementById('lesson-tag'),
            tagList: document.getElementById('lesson-tags'),
            formDays: document.getElementById('lesson-form-days'),
            start: document.getElementById('lesson-start'),
            end: document.getElementById('lesson-end'),
            place: document.getElementById('lesson-place'),
        };
        renderList();
        bind();
        // "Rotina da semana" no Ctrl+K chega com #rotina: a rotina já vem aberta
        if (location.hash === '#rotina') {
            openGrade(true);
            el.toggle.scrollIntoView({ block: 'center' });
        }
    }

    return { init };
})();

// Os scripts de shared/ são defer: só existem no DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => HubLessons.init());
