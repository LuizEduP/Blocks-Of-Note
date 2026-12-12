/* ============================================
   hub/app.js — Hub de estudos
   Mostrador do dia + calendário + progresso + atividade
   Dados: TasksStorage (my_3d_tasks) e as tarefas escritas nas notas (NoteTasks)
   ============================================ */

'use strict';

const HUB_MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const HUB_MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const HUB_WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const HUB_DAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Meta diária do anel "Tempo de foco": 4 h de foco cronometrado enchem o anel
const FOCUS_GOAL_MIN = 240;

// Mostrador: geometria no espaço do viewBox 840×440, elipse inclinada como os anéis de Saturno
const DIAL = { cx: 420, cy: 220, rx: 250, ry: 150, tiltDeg: -14 };
// No celular os rótulos somem, então o enquadramento aperta em volta do anel
const DIAL_VIEWBOX = '0 0 840 440';
const DIAL_VIEWBOX_COMPACT = '160 50 520 340';
const DIAL_MAX_LABELS = 6;
const DIAL_LABEL_GAP = 20;
const DIAL_TITLE_MAX = 22;

const HUB_ICONS = {
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    review: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    exam: '<path d="M12 22h6a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v10"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10.4 12.6a2 2 0 1 1 3 3L8 21l-4 1 1-4Z"/>',
    project: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    exercise: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    class: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    sport: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    task: '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    up: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    down: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
    flat: '<path d="M5 12h14"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
};

function hubIcon(name) {
    return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HUB_ICONS[name]}</svg>`;
}

function minutesOf(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

/** Ponto na elipse inclinada. frac 0..1 é a fração do dia (0 = meia-noite, no topo) */
function dialPoint(frac, grow = 0) {
    const phi = frac * 2 * Math.PI - Math.PI / 2;
    const tilt = DIAL.tiltDeg * Math.PI / 180;
    const x0 = (DIAL.rx + grow) * Math.cos(phi);
    const y0 = (DIAL.ry + grow) * Math.sin(phi);
    return {
        x: DIAL.cx + x0 * Math.cos(tilt) - y0 * Math.sin(tilt),
        y: DIAL.cy + x0 * Math.sin(tilt) + y0 * Math.cos(tilt),
    };
}

function capitalize(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

document.addEventListener('DOMContentLoaded', () => {
    new Dashboard().init();
});

class Dashboard {
    constructor() {
        this.tasks = [];
        this.calYear = new Date().getFullYear();
        this.calMonth = new Date().getMonth();
        this.today = new Date();
        this.today.setHours(0, 0, 0, 0);
        this._lastMinute = -1;
        this._dialDrawn = false;
        this._compact = window.matchMedia('(max-width: 720px)');
        this._nextTask = null;          // próxima tarefa do mostrador: já vem escolhida no foco
        this._focusSetupOpen = false;
        this._lastFocus = null;         // { day, minutes } do anel de foco, para pulsar quando aumenta
    }

    /* ============ INIT ============ */

    init() {
        this._cacheDom();
        this._loadData();
        this._startClock();
        this._refreshAll();
        this._renderFocus();
        this._bindEvents();
        this._bindFocus();
        this._renderExams();
        this._bindExams();
    }

    _cacheDom() {
        this.hubEl = document.getElementById('hub');
        this.focusBox = document.getElementById('focus');
        this.focusOpenBtn = document.getElementById('focus-open');
        this.focusSetup = document.getElementById('focus-setup');
        this.focusTask = document.getElementById('focus-task');
        this.focusStartBtn = document.getElementById('focus-start');
        this.focusControls = document.getElementById('focus-controls');
        this.focusToggle = document.getElementById('focus-toggle');
        this.focusToggleLabel = document.getElementById('focus-toggle-label');
        this.focusStopBtn = document.getElementById('focus-stop');
        this.clockTime = document.getElementById('clock-time');
        this.clockSeconds = document.getElementById('clock-seconds');
        this.clockDate = document.getElementById('clock-date');
        this.dialSvg = document.getElementById('dial-svg');
        this.dialNext = document.getElementById('dial-next');
        this.calMonthYear = document.getElementById('cal-month-year');
        this.calDays = document.getElementById('cal-days');
        this.calPanel = document.getElementById('cal-panel');
        this.calSelected = null; // dia aberto no calendário (YYYY-MM-DD)
        this.upcomingList = document.getElementById('upcoming-list');
        this.upcomingEmpty = document.getElementById('upcoming-empty');
        this.progressDone = document.getElementById('progress-done');
        this.progressTotal = document.getElementById('progress-total');
        this.progressLabel = document.getElementById('progress-label');
        this.progressFill = document.getElementById('progress-fill');
        this.examsList = document.getElementById('exams-list');
        this.examAdd = document.getElementById('exam-add');
        this.examAddBtn = document.getElementById('exam-add-btn');
        this.examForm = document.getElementById('exam-form');
        this.examTitle = document.getElementById('exam-title');
        this.examDate = document.getElementById('exam-date');
        this.examTag = document.getElementById('exam-tag');
        this.examTagList = document.getElementById('exam-tags');
    }

    _loadData() {
        // Também as tarefas escritas nas notas ("- [ ] texto @sexta")
        this.tasks = [...TasksStorage.getTasks(), ...NoteTasks.all()];
    }

    _tasksOn(dateKey) {
        return this.tasks.filter(t => t.date === dateKey);
    }

    _setDone(id, done) {
        const task = this.tasks.find(t => t.id === id);
        if (task && task.noteId) NoteTasks.setDone(task, done);
        else TasksStorage.updateTask(id, { done });
        this._loadData();
        this._refreshAll();
    }

    _refreshAll() {
        this._renderDial();
        this._renderUpcoming();
        this._renderCalendar();
        this._renderMetricsRings();
        this._renderActivityDashboard();
        this._renderWeek();
    }

    /* ============ RELÓGIO ============ */

    _startClock() {
        this._tick();
        setInterval(() => this._tick(), 1000);
    }

    _tick() {
        const now = new Date();
        const run = Focus.getRun();
        if (run) {
            // Durante o foco o relógio grande vira a contagem regressiva; a linha de baixo diz em quê (_renderFocus)
            this.clockTime.textContent = Focus.formatClock(Focus.remainingMs(run, now.getTime()));
            this.clockSeconds.textContent = '';
        } else {
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');
            this.clockTime.textContent = `${hh}:${mm}`;
            this.clockSeconds.textContent = String(now.getSeconds()).padStart(2, '0');
            this.clockDate.textContent = `${capitalize(HUB_WEEKDAYS[now.getDay()])}, ${now.getDate()} de ${HUB_MONTHS[now.getMonth()]}`;
        }

        // O mostrador só muda de minuto em minuto
        if (now.getMinutes() !== this._lastMinute) {
            this._lastMinute = now.getMinutes();
            if (this._dialDrawn) this._renderDial();
        }
    }

    /* ============ MOSTRADOR DO DIA ============ */

    _renderDial() {
        const now = new Date();
        const nowMin = now.getHours() * 60 + now.getMinutes();
        const nowFrac = nowMin / 1440;
        const tasks = this._tasksOn(Utils.toDateKey(now))
            .filter(t => t.time)
            .sort((a, b) => a.time.localeCompare(b.time));
        const next = tasks.find(t => !t.done && minutesOf(t.time) >= nowMin) || null;
        this._nextTask = next;

        let svg = `<ellipse class="dial-ring" cx="${DIAL.cx}" cy="${DIAL.cy}" rx="${DIAL.rx}" ry="${DIAL.ry}" transform="rotate(${DIAL.tiltDeg} ${DIAL.cx} ${DIAL.cy})"/>`;
        svg += this._dialLessons(now);
        svg += this._dialElapsedPath(nowFrac);
        svg += this._dialFocusArc(now);
        svg += this._dialTicks();
        svg += this._dialTasks(tasks, next, nowMin);

        const p = dialPoint(nowFrac);
        svg += `<circle class="dial-now-halo" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="10"/>`;
        svg += `<circle class="dial-now" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5"/>`;

        this.dialSvg.setAttribute('viewBox', this._compact.matches ? DIAL_VIEWBOX_COMPACT : DIAL_VIEWBOX);
        this.dialSvg.innerHTML = svg;
        this._dialDrawn = true;
        this._renderDialNext(tasks, next, nowMin);
    }

    /** Caminho sobre a elipse entre duas frações do dia */
    _arcD(from, to) {
        const steps = Math.max(2, Math.round((to - from) * 240));
        let d = '';
        for (let i = 0; i <= steps; i++) {
            const p = dialPoint(from + (to - from) * i / steps);
            d += `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        }
        return d;
    }

    _dialElapsedPath(nowFrac) {
        const first = this._dialDrawn ? '' : ' is-first';
        return `<path class="dial-elapsed${first}" d="${this._arcD(0, nowFrac)}" pathLength="1"/>`;
    }

    /** As aulas de hoje como faixas no anel; a de agora em âmbar */
    _dialLessons(now) {
        const nowMin = now.getHours() * 60 + now.getMinutes();
        return Timetable.onWeekday(Timetable.getLessons(), now.getDay()).map(lesson => {
            const from = Timetable.minutes(lesson.start);
            const to = Timetable.minutes(lesson.end);
            const cls = from <= nowMin && nowMin < to ? 'dial-lesson is-now' : 'dial-lesson';
            return `<path class="${cls}" d="${this._arcD(from / 1440, to / 1440)}"><title>${lesson.start}–${lesson.end} ${this._esc(lesson.subject)}</title></path>`;
        }).join('');
    }

    /** O foco no anel: o que já passou em âmbar cheio, o que falta mais fraco */
    _dialFocusArc(now) {
        const run = Focus.getRun();
        if (!run) return '';
        const dayStart = new Date(now);
        dayStart.setHours(0, 0, 0, 0);
        const frac = (ms) => Math.min(1, Math.max(0, (ms - dayStart.getTime()) / 86400000));
        const nowMs = now.getTime();
        const start = frac(run.startedAt);
        const current = frac(nowMs);
        const end = frac(nowMs + Focus.remainingMs(run, nowMs));
        let svg = '';
        if (current > start) svg += `<path class="dial-focus" d="${this._arcD(start, current)}"/>`;
        if (end > current) svg += `<path class="dial-focus dial-focus--left" d="${this._arcD(current, end)}"/>`;
        return svg;
    }

    _dialTicks() {
        let out = '';
        for (let h = 0; h < 24; h++) {
            const major = h % 6 === 0;
            const a = dialPoint(h / 24, major ? -6 : -3);
            const b = dialPoint(h / 24, major ? 6 : 3);
            out += `<line class="dial-tick${major ? ' dial-tick--major' : ''}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
            if (major) {
                const t = dialPoint(h / 24, -22);
                out += `<text class="dial-hour" x="${t.x.toFixed(1)}" y="${t.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle">${String(h).padStart(2, '0')}</text>`;
            }
        }
        return out;
    }

    _dialTasks(tasks, next, nowMin) {
        // Só as pendentes ganham rótulo: a próxima primeiro, depois as seguintes, depois as que já passaram
        const pending = tasks.filter(t => !t.done);
        const ahead = pending.filter(t => minutesOf(t.time) >= nowMin);
        const behind = pending.filter(t => minutesOf(t.time) < nowMin);
        const labelled = new Set([...ahead, ...behind].slice(0, DIAL_MAX_LABELS));
        const labels = this._layoutDialLabels(tasks.filter(t => labelled.has(t)));

        return tasks.map(task => {
            const frac = minutesOf(task.time) / 1440;
            const dot = dialPoint(frac);
            const time = task.time.slice(0, 5);
            const title = task.title || 'Sem título';
            const cls = ['dial-task', task.done ? 'is-done' : '', task === next ? 'is-next' : ''].join(' ').trim();
            const label = labels.get(task);

            let inner = `<title>${time} ${this._esc(title)}</title>`;
            if (label) {
                const leaderStart = dialPoint(frac, 7);
                inner += `<line class="dial-leader" x1="${leaderStart.x.toFixed(1)}" y1="${leaderStart.y.toFixed(1)}" x2="${label.x.toFixed(1)}" y2="${label.y.toFixed(1)}"/>`;
            }
            inner += `<circle class="dial-dot" cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="5"/>`;
            if (label) {
                const shortTitle = title.length > DIAL_TITLE_MAX ? title.slice(0, DIAL_TITLE_MAX - 1) + '…' : title;
                const tx = label.x + (label.side === 'right' ? 6 : -6);
                inner += `<text class="dial-label" x="${tx.toFixed(1)}" y="${label.y.toFixed(1)}" text-anchor="${label.side === 'right' ? 'start' : 'end'}" dominant-baseline="middle"><tspan class="dial-label-time">${time}</tspan>  ${this._esc(shortTitle)}</text>`;
            }
            return `<a class="${cls}" href="../tasks/" aria-label="${time} ${this._esc(title)}">${inner}</a>`;
        }).join('');
    }

    /** Coloca os rótulos fora do anel e empurra para baixo os que ficariam encavalados */
    _layoutDialLabels(tasks) {
        const placed = tasks.map(task => {
            const p = dialPoint(minutesOf(task.time) / 1440, 30);
            return { task, x: p.x, y: p.y, side: p.x >= DIAL.cx ? 'right' : 'left' };
        });
        for (const side of ['left', 'right']) {
            const group = placed.filter(l => l.side === side).sort((a, b) => a.y - b.y);
            for (let i = 1; i < group.length; i++) {
                if (group[i].y - group[i - 1].y < DIAL_LABEL_GAP) group[i].y = group[i - 1].y + DIAL_LABEL_GAP;
            }
        }
        return new Map(placed.map(l => [l.task, l]));
    }

    _renderDialNext(tasks, next, nowMin) {
        if (next) {
            const diff = minutesOf(next.time) - nowMin;
            const h = Math.floor(diff / 60), m = diff % 60;
            const rel = diff === 0 ? 'agora' : `em ${h ? `${h} h ` : ''}${m ? `${m} min` : ''}`.trim();
            this.dialNext.innerHTML = `<span class="ui-now-dot"></span><span>Próxima: <strong>${this._esc(next.title || 'Sem título')}</strong> às ${next.time.slice(0, 5)}, ${rel}</span>`;
        } else if (tasks.length > 0 && tasks.every(t => t.done)) {
            this.dialNext.textContent = 'Tudo o que tinha horário hoje está feito';
        } else if (tasks.length > 0) {
            this.dialNext.textContent = 'Nenhuma tarefa com horário pela frente hoje';
        } else {
            this.dialNext.textContent = 'Nenhuma tarefa com horário hoje';
        }
    }

    /* ============ CALENDÁRIO ============ */

    _renderCalendar() {
        this.calMonthYear.textContent = `${capitalize(HUB_MONTHS[this.calMonth])} ${this.calYear}`;

        const todayKey = Utils.toDateKey(new Date());
        const firstDay = new Date(this.calYear, this.calMonth, 1).getDay();
        const daysInMonth = new Date(this.calYear, this.calMonth + 1, 0).getDate();
        const daysInPrev = new Date(this.calYear, this.calMonth, 0).getDate();

        const monthKey = `${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}`;
        const taskDates = new Set(this.tasks.filter(t => t.date && t.date.startsWith(monthKey)).map(t => t.date));
        const examDates = new Set(Exams.getExams().filter(e => e.date && e.date.startsWith(monthKey)).map(e => e.date));

        let html = '';
        for (let i = firstDay - 1; i >= 0; i--) html += `<span class="cal-day other-month" aria-hidden="true">${daysInPrev - i}</span>`;
        for (let d = 1; d <= daysInMonth; d++) {
            const key = `${monthKey}-${String(d).padStart(2, '0')}`;
            let cls = 'cal-day';
            if (key === todayKey) cls += ' today';
            if (taskDates.has(key)) cls += ' has-tasks';
            if (examDates.has(key)) cls += ' has-exam';
            if (key === this.calSelected) cls += ' selected';
            const extra = examDates.has(key) ? ', tem prova' : '';
            html += `<button type="button" class="${cls}" data-date="${key}" aria-pressed="${key === this.calSelected}" aria-label="${Agenda.dayLabel(key)}${extra}">${d}</button>`;
        }
        const filled = firstDay + daysInMonth;
        const rest = filled % 7 === 0 ? 0 : 7 - (filled % 7);
        for (let i = 1; i <= rest; i++) html += `<span class="cal-day other-month" aria-hidden="true">${i}</span>`;

        this.calDays.innerHTML = html;
        this.calDays.querySelectorAll('button.cal-day').forEach(el => {
            el.addEventListener('click', () => this._toggleDay(el.dataset.date));
        });
        this._renderDayPanel();
    }

    /** Expand the same element: o dia abre dentro do próprio calendário; clicar de novo fecha */
    _toggleDay(key) {
        this.calSelected = this.calSelected === key ? null : key;
        this._renderCalendar();
        if (this.calSelected) this.calPanel.classList.add('ui-reveal');
        else this.calDays.querySelector(`[data-date="${key}"]`)?.focus();
    }

    _closeDay() {
        const key = this.calSelected;
        this.calSelected = null;
        this._renderCalendar();
        this.calDays.querySelector(`[data-date="${key}"]`)?.focus();
    }

    /** O dia escolhido: provas, tarefas (concluir com um clique) e "+ tarefa neste dia" */
    _renderDayPanel() {
        const key = this.calSelected;
        // Outro mês na tela: o dia aberto fica guardado, mas o painel sai
        if (!key || !key.startsWith(`${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}`)) {
            this.calPanel.hidden = true;
            this.calPanel.classList.remove('ui-reveal');
            return;
        }
        const [day] = Agenda.byDay(this.tasks, Exams.getExams(), [key]);
        const exams = day.exams.map(e => `
            <div class="cal-panel-exam">${hubIcon('flag')}<span>${this._esc(e.title)}</span>${e.tag ? `<span class="cal-panel-tag">#${this._esc(e.tag)}</span>` : ''}</div>`).join('');
        const tasks = day.tasks.map(t => `
            <div class="upcoming-item${t.done ? ' is-done' : ''}" role="listitem" tabindex="0" data-id="${this._esc(t.id)}">
                <span class="upcoming-check">${hubIcon('check')}</span>
                <span class="upcoming-title">${this._esc(t.title || 'Sem título')}</span>
                <span class="upcoming-date">${t.time ? this._esc(t.time.slice(0, 5)) : ''}</span>
            </div>`).join('');
        const empty = !day.tasks.length && !day.exams.length ? '<p class="cal-panel-empty">Nada marcado</p>' : '';

        this.calPanel.hidden = false;
        this.calPanel.innerHTML = `
            <header class="cal-panel-head">
                <h3 class="cal-panel-title">${Agenda.dayLabel(key)}</h3>
                <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn cal-panel-close" aria-label="Fechar o dia">${hubIcon('close')}</button>
            </header>
            ${exams}
            <div class="upcoming" role="list">${tasks}</div>
            ${empty}
            <form class="cal-panel-add" novalidate>
                <input class="cal-panel-input" maxlength="200" placeholder="+ tarefa neste dia" aria-label="Nova tarefa em ${Agenda.dayLabel(key)}" autocomplete="off">
            </form>`;

        this.calPanel.querySelector('.cal-panel-close').addEventListener('click', () => this._closeDay());
        this.calPanel.addEventListener('keydown', this._onPanelKey ||= (e) => { if (e.key === 'Escape') this._closeDay(); });
        this.calPanel.querySelectorAll('.upcoming-item').forEach(item => {
            const toggle = () => {
                const done = !item.classList.contains('is-done');
                item.classList.toggle('is-done', done);
                Utils.pulse(item);
                setTimeout(() => this._setDone(item.dataset.id, done), 320);
            };
            item.addEventListener('click', toggle);
            item.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
            });
        });
        const form = this.calPanel.querySelector('.cal-panel-add');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const input = form.querySelector('.cal-panel-input');
            const title = input.value.trim();
            if (!title) return;
            const task = TasksStorage.createTask({ title, date: key, urgency: 'medium' });
            this._loadData();
            this._refreshAll();
            Utils.pulse(this.calPanel.querySelector(`.upcoming-item[data-id="${CSS.escape(task.id)}"]`));
            // O campo continua pronto para a próxima tarefa do dia
            this.calPanel.querySelector('.cal-panel-input').focus();
        });
    }

    /* ============ PRÓXIMAS TAREFAS ============ */

    _renderUpcoming() {
        const todayKey = Utils.toDateKey(new Date());
        const pending = this.tasks.filter(t => !t.done)
            .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
            .slice(0, 8);

        this.upcomingEmpty.hidden = pending.length > 0;
        this.upcomingList.innerHTML = pending.map(task => {
            const date = task.date || '';
            let label = '';
            if (date === todayKey) label = 'hoje';
            else if (date) label = `${Number(date.slice(8, 10))} ${HUB_MONTHS_SHORT[Number(date.slice(5, 7)) - 1]}`;
            return `<div class="upcoming-item" role="listitem" tabindex="0" data-date="${date}" data-id="${task.id || ''}">
                <span class="upcoming-check">${hubIcon('check')}</span>
                <span class="upcoming-title">${this._esc(task.title || 'Sem título')}</span>
                <span class="upcoming-date">${label}</span>
            </div>`;
        }).join('');

        this.upcomingList.querySelectorAll('.upcoming-item').forEach(item => {
            const complete = () => {
                if (item.classList.contains('is-done')) return;
                item.classList.add('is-done');
                Utils.pulse(item);
                // Deixa o pulso confirmar antes de a lista se reorganizar
                setTimeout(() => this._setDone(item.dataset.id, true), 320);
            };
            item.addEventListener('click', complete);
            item.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); complete(); }
            });
        });
    }

    /* ============ PROVAS ============ */

    /** Provas de hoje em diante, com a contagem; as da semana em destaque */
    _renderExams() {
        const todayKey = Utils.toDateKey(new Date());
        const exams = Exams.upcoming(Exams.getExams(), todayKey);
        this.examsList.innerHTML = exams.map(exam => {
            const [y, m, d] = exam.date.split('-').map(Number);
            const day = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
            const meta = exam.tag ? `${day} · #${exam.tag}` : day;
            return `<div class="exam-item${exam.days <= Exams.WINDOW_DAYS ? ' is-soon' : ''}" role="listitem">
                <span class="exam-text">
                    <span class="exam-title">${this._esc(exam.title)}</span>
                    <span class="exam-meta">${this._esc(meta)}</span>
                </span>
                <span class="exam-days">${Exams.countdown(exam.days)}</span>
                <button class="exam-delete" type="button" data-id="${this._esc(exam.id)}" aria-label="Apagar ${this._esc(exam.title)}">${hubIcon('close')}</button>
            </div>`;
        }).join('');

        this.examsList.querySelectorAll('.exam-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                const exam = exams.find(e => e.id === btn.dataset.id);
                if (exam && confirm(`Apagar "${exam.title}"?`)) Exams.deleteExam(exam.id);
            });
        });
    }

    /** Expand the same element: o botão "Marcar uma prova" se abre no formulário */
    _openExamForm(open) {
        this.examAdd.classList.toggle('is-open', open);
        this.examForm.hidden = !open;
        this.examAddBtn.setAttribute('aria-expanded', String(open));
        if (!open) {
            this.examForm.reset();
            this.examAddBtn.focus();
            return;
        }
        // Sugere as tags que já existem nas notas
        const tags = new Set(NotesStorage.getNotes().flatMap(n => Markdown.tags(n.content)));
        this.examTagList.innerHTML = [...tags].map(t => `<option value="#${this._esc(t)}"></option>`).join('');
        this.examForm.classList.remove('ui-reveal');
        void this.examForm.offsetWidth;
        this.examForm.classList.add('ui-reveal');
        this.examTitle.focus();
    }

    _bindExams() {
        this.examAddBtn.addEventListener('click', () => this._openExamForm(true));
        document.getElementById('exam-cancel').addEventListener('click', () => this._openExamForm(false));
        this.examForm.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.preventDefault(); this._openExamForm(false); }
        });
        this.examForm.addEventListener('submit', e => {
            e.preventDefault();
            const result = Exams.addExam({ title: this.examTitle.value, date: this.examDate.value, tag: this.examTag.value });
            if (result.error) {
                Toast.show(result.error, { type: 'error', duration: 2500 });
                return;
            }
            this._openExamForm(false);
            // A lista já foi redesenhada pelo evento exams-changed: pulsa a prova nova
            const button = this.examsList.querySelector(`.exam-delete[data-id="${CSS.escape(result.exam.id)}"]`);
            Utils.pulse(button && button.closest('.exam-item'));
        });
        window.addEventListener('exams-changed', () => { this._renderExams(); this._renderCalendar(); });
        window.addEventListener('timetable-changed', () => this._renderDial());
    }

    /* ============ SEMANA ============ */

    /** Relatório dos últimos 7 dias: foco por matéria, cartões revisados e atrasadas */
    _renderWeek() {
        const byId = new Map(this.tasks.map(t => [t.id, t]));
        const report = WeekReport.build({
            sessions: Focus.getSessions(),
            reviews: Object.values(Review.getStates()),
            tasks: this.tasks,
            // A tarefa pode ter sido apagada depois do foco: aí vale a tag do título gravado
            tagsOf: s => (byId.has(s.taskId) ? NoteTasks.tagsOf(byId.get(s.taskId)) : Markdown.tags(s.taskTitle || '')),
            today: Utils.toDateKey(new Date()),
        });

        const short = key => `${Number(key.slice(8, 10))} ${HUB_MONTHS_SHORT[Number(key.slice(5, 7)) - 1]}`;
        document.getElementById('week-range').textContent = `${short(report.from)} a ${short(report.to)}`;
        document.getElementById('week-focus').textContent = this._fmtTime(report.focusMinutes);
        document.getElementById('week-cards').textContent = String(report.cardsReviewed);

        const overdue = document.getElementById('week-overdue');
        overdue.textContent = String(report.overdue.length);
        overdue.classList.toggle('is-late', report.overdue.length > 0);
        document.getElementById('week-overdue-list').textContent = report.overdue.length
            ? report.overdue.slice(0, 3).map(t => t.title || 'Sem título').join(', ')
            : 'nenhuma tarefa passou da data';

        const max = Math.max(1, ...report.byTag.map(r => r.minutes));
        document.getElementById('week-tags-empty').hidden = report.byTag.length > 0;
        document.getElementById('week-tags').innerHTML = report.byTag.map(r => `
            <div class="week-tag" role="listitem">
                <span class="week-tag-name${r.tag ? '' : ' is-none'}">${r.tag ? `#${this._esc(r.tag)}` : 'Sem matéria'}</span>
                <span class="week-tag-track" aria-hidden="true"><span class="week-tag-fill" style="width: ${(r.minutes / max * 100).toFixed(1)}%"></span></span>
                <span class="week-tag-min">${this._fmtTime(r.minutes)}</span>
            </div>`).join('');
    }

    /* ============ PROGRESSO + ANÉIS ============ */

    _renderMetricsRings() {
        const todayTasks = this._tasksOn(Utils.toDateKey(this.today));
        const todayDone = todayTasks.filter(t => t.done).length;
        const todayTotal = todayTasks.length;
        const allPending = this.tasks.filter(t => !t.done).length;
        const allDone = this.tasks.filter(t => t.done).length;
        const allTotal = this.tasks.length;
        const highPriority = this.tasks.filter(t => !t.done && (t.urgency === 'high' || t.urgency === 'extra')).length;

        const day = Utils.toDateKey(this.today);
        const focusMin = Focus.minutesOn(Focus.getSessions(), day);

        this.progressDone.textContent = allDone;
        this.progressTotal.textContent = allTotal;
        this.progressLabel.textContent = allTotal > 0 ? 'tarefas concluídas no total' : 'Nenhuma tarefa ainda';
        this.progressFill.style.setProperty('--progress', allTotal > 0 ? allDone / allTotal : 0);

        const prodPct = todayTotal > 0 ? todayDone / todayTotal : 0;
        this._setRing('ring-produtividade', prodPct);
        document.getElementById('val-produtividade').textContent = `${Math.round(prodPct * 100)}%`;

        this._setRing('ring-foco', Math.min(focusMin / FOCUS_GOAL_MIN, 1));
        const focusVal = document.getElementById('val-foco');
        focusVal.textContent = focusMin < 60 ? `${focusMin}m` : `${(focusMin / 60).toFixed(1).replace('.', ',')}h`;
        // Pulse to confirm: um foco acabou de entrar na conta do dia
        if (this._lastFocus && this._lastFocus.day === day && focusMin > this._lastFocus.minutes) {
            Utils.pulse(focusVal.closest('.ring-card'));
        }
        this._lastFocus = { day, minutes: focusMin };

        this._setRing('ring-concluidas', prodPct);
        document.getElementById('val-concluidas').textContent = todayDone;

        this._setRing('ring-prioridades', allPending > 0 ? Math.min(highPriority / allPending, 1) : 0);
        document.getElementById('val-prioridades').textContent = highPriority;
    }

    _setRing(id, frac) {
        const ring = document.getElementById(id);
        if (!ring) return;
        const circ = 2 * Math.PI * Number(ring.getAttribute('r'));
        ring.style.strokeDasharray = circ;
        ring.style.strokeDashoffset = circ * (1 - frac);
    }

    /* ============ ATIVIDADE ============ */

    _renderActivityDashboard() {
        this._renderActivityMetrics();
        this._renderBarChart();
        this._renderHeatmap();
        this._renderActivityList();
    }

    _renderActivityMetrics() {
        const dms = 86400000;
        const sessions = Focus.getSessions();
        const focusOn = (date) => Focus.minutesOn(sessions, Utils.toDateKey(date));

        const todayMins = focusOn(this.today);
        const yestMins = focusOn(new Date(this.today.getTime() - dms));

        // Média dos dias da semana em que houve foco
        let wkTotal = 0, wkDays = 0;
        for (let i = 0; i < 7; i++) {
            const mins = focusOn(new Date(this.today.getTime() - i * dms));
            if (mins > 0) { wkTotal += mins; wkDays++; }
        }
        const avgMins = wkDays > 0 ? wkTotal / wkDays : 0;
        const trendMins = todayMins - yestMins;

        document.getElementById('metric-avg').textContent = this._fmtTime(avgMins);
        document.getElementById('metric-avg-range').textContent = this._weekRange();
        document.getElementById('metric-total').textContent = this._fmtTime(todayMins);
        document.getElementById('metric-date').textContent = this._fmtDate(this.today);
        document.getElementById('metric-trend-icon').innerHTML = hubIcon(trendMins > 0 ? 'up' : trendMins < 0 ? 'down' : 'flat');
        document.getElementById('metric-trend').textContent = this._fmtTime(Math.abs(trendMins));
    }

    _renderBarChart() {
        const dms = 86400000;
        const data = [];
        let maxVal = 1;
        for (let i = 6; i >= 0; i--) {
            const day = new Date(this.today.getTime() - i * dms);
            const value = this._tasksOn(Utils.toDateKey(day)).filter(t => t.done).length;
            data.push({ label: HUB_DAYS_SHORT[day.getDay()], value, isToday: i === 0 });
            if (value > maxVal) maxVal = value;
        }
        // 85% no máximo para o número caber em cima da barra mais alta
        document.getElementById('bar-chart').innerHTML = data.map(d => `
            <div class="bar${d.isToday ? ' is-today' : ''}">
                <span class="bar-val">${d.value}</span>
                <div class="bar-fill" style="height:${(d.value / maxVal) * 85}%"></div>
            </div>`).join('');
        document.getElementById('bar-labels').innerHTML = data
            .map(d => `<div class="bar-label${d.isToday ? ' is-today' : ''}">${d.label}</div>`).join('');
    }

    _renderHeatmap() {
        const y = this.today.getFullYear(), m = this.today.getMonth();
        document.getElementById('heatmap-month-title').textContent = capitalize(HUB_MONTHS[m]);

        const firstDay = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
        const counts = {};
        this.tasks.forEach(t => {
            if (!t.date || !t.date.startsWith(monthKey)) return;
            const day = Number(t.date.slice(8, 10));
            counts[day] = (counts[day] || 0) + 1;
        });
        const maxCount = Math.max(1, ...Object.values(counts));

        const cells = [];
        for (let i = 0; i < firstDay; i++) cells.push('<div class="heat-cell is-pad"></div>');
        for (let d = 1; d <= daysInMonth; d++) {
            const c = counts[d] || 0;
            const ratio = c / maxCount;
            const level = c === 0 ? 0 : ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
            const today = d === this.today.getDate() ? ' is-today' : '';
            cells.push(`<div class="heat-cell${today}" data-level="${level}" title="${d} de ${HUB_MONTHS[m]}: ${c} tarefa${c !== 1 ? 's' : ''}"></div>`);
        }
        document.getElementById('heatmap-grid').innerHTML = cells.join('');
    }

    _renderActivityList() {
        const day = Utils.toDateKey(this.today);
        const todayTasks = this._tasksOn(day);
        const sessions = Focus.getSessions();
        const list = document.getElementById('activity-list');
        document.getElementById('activity-empty').hidden = todayTasks.length > 0;

        // Ao lado de cada tarefa, quanto tempo de foco ela recebeu no dia
        const focusedFor = (task) => {
            const mins = Focus.minutesOn(sessions, day, task.id);
            return mins ? this._fmtTime(mins) : '--';
        };

        list.innerHTML = todayTasks.map(task => `
            <div class="act-row${task.done ? ' is-done' : ''}" role="listitem" tabindex="0" data-id="${task.id || ''}">
                <div class="act-icon">${hubIcon(this._taskIcon(task.title || ''))}</div>
                <div class="act-info">
                    <span class="act-name">${this._esc(task.title || 'Sem título')}</span>
                    <div class="act-track"><div class="act-fill"></div></div>
                </div>
                <span class="act-time">${focusedFor(task)}</span>
            </div>`).join('');

        list.querySelectorAll('.act-row').forEach(row => {
            const toggle = () => {
                const task = this.tasks.find(t => t.id === row.dataset.id);
                if (!task) return;
                row.classList.toggle('is-done', !task.done);
                Utils.pulse(row);
                setTimeout(() => this._setDone(task.id, !task.done), 320);
            };
            row.addEventListener('click', toggle);
            row.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
            });
        });
    }

    /* ============ FOCO ============ */

    /** idle: botão Focar · setup: escolher tarefa e duração · running/paused: contagem e controles */
    _renderFocus() {
        const run = Focus.getRun();
        const state = run ? (run.pausedAt ? 'paused' : 'running') : (this._focusSetupOpen ? 'setup' : 'idle');
        this.focusBox.dataset.state = state;
        // Stage the focus: durante o foco o resto do Hub fica em segundo plano
        this.hubEl.classList.toggle('is-focusing', Boolean(run));

        this.focusOpenBtn.hidden = state !== 'idle';
        this.focusOpenBtn.setAttribute('aria-expanded', String(state === 'setup'));
        this.focusSetup.hidden = state !== 'setup';
        this.focusControls.hidden = !run;
        this.dialNext.hidden = state !== 'idle';

        if (run) {
            const task = run.taskTitle ? ` em ${run.taskTitle}` : '';
            this.clockDate.textContent = run.pausedAt ? `Pausado${run.taskTitle ? `: ${run.taskTitle}` : ''}` : (task ? `Foco${task}` : 'Foco livre');
            this.focusToggle.classList.toggle('is-swapped', Boolean(run.pausedAt));
            this.focusToggleLabel.textContent = run.pausedAt ? 'Continuar' : 'Pausar';
            this.focusToggle.setAttribute('aria-label', run.pausedAt ? 'Continuar o foco' : 'Pausar o foco');
        }
        this._tick();
    }

    /** Tarefas pendentes, as de hoje primeiro. Já vem escolhida a próxima do mostrador */
    _fillFocusTasks() {
        const todayKey = Utils.toDateKey(new Date());
        const pending = this.tasks
            .filter(t => !t.done)
            .sort((a, b) => (b.date === todayKey) - (a.date === todayKey)
                || (a.date || '9999').localeCompare(b.date || '9999')
                || (a.time || '').localeCompare(b.time || ''));
        const selected = this._nextTask?.id ?? pending.find(t => t.date === todayKey)?.id ?? '';
        this.focusTask.innerHTML = '<option value="">Sem tarefa</option>' + pending
            .map(t => `<option value="${this._esc(t.id)}"${t.id === selected ? ' selected' : ''}>${this._esc(t.title || 'Sem título')}</option>`)
            .join('');
    }

    _openFocusSetup() {
        this._focusSetupOpen = true;
        this._fillFocusTasks();
        this._renderFocus();
        // Fitts: o padrão já está escolhido, então Enter começa
        this.focusStartBtn.focus();
    }

    _closeFocusSetup() {
        this._focusSetupOpen = false;
        this._renderFocus();
        this.focusOpenBtn.focus();
    }

    _startFocus() {
        const taskId = this.focusTask.value || null;
        const task = taskId ? this.tasks.find(t => t.id === taskId) : null;
        const minutes = Number(this.focusBox.querySelector('.focus-duration[aria-checked="true"]').dataset.minutes);
        this._focusSetupOpen = false;
        if (!Focus.start({ minutes, taskId, taskTitle: task ? (task.title || 'Sem título') : '' })) {
            Toast.show('Já há um foco em andamento', { type: 'error', duration: 2500 });
            this._renderFocus();
            return;
        }
        this.focusToggle.focus();
        Utils.pulse(this.clockTime.parentElement);
    }

    _stopFocus() {
        const minutes = Focus.stop();
        Toast.show(minutes ? `${minutes} min de foco registrados` : 'Foco encerrado antes de 1 minuto, não contou',
            { type: minutes ? 'success' : 'info', duration: 3000 });
        this.focusOpenBtn.focus();
    }

    _bindFocus() {
        this.focusOpenBtn.addEventListener('click', () => this._openFocusSetup());
        this.focusStartBtn.addEventListener('click', () => this._startFocus());
        this.focusStopBtn.addEventListener('click', () => this._stopFocus());
        this.focusToggle.addEventListener('click', () => {
            if (Focus.getRun()?.pausedAt) Focus.resume();
            else Focus.pause();
        });
        this.focusBox.querySelectorAll('.focus-duration').forEach(btn => {
            btn.addEventListener('click', () => {
                this.focusBox.querySelectorAll('.focus-duration').forEach(b => b.setAttribute('aria-checked', String(b === btn)));
            });
        });

        // Fechar o preparo: Esc ou clique fora
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this._focusSetupOpen) this._closeFocusSetup();
        });
        document.addEventListener('click', (e) => {
            if (this._focusSetupOpen && !this.focusBox.contains(e.target)) this._closeFocusSetup();
        });

        // O foco mudou aqui, em outra aba ou acabou o tempo: redesenha o que depende dele
        window.addEventListener('focus-changed', () => {
            this._renderFocus();
            this._renderDial();
            this._renderMetricsRings();
            this._renderActivityDashboard();
            this._renderWeek();
        });
        // Revisões feitas em outro aparelho mudam os cartões da semana
        window.addEventListener('review-synced', () => this._renderWeek());
    }

    /* ============ EVENTOS ============ */

    _bindEvents() {
        const dms = 86400000;
        const shiftDay = (delta) => {
            this.today = delta === 0 ? new Date() : new Date(this.today.getTime() + delta * dms);
            this.today.setHours(0, 0, 0, 0);
            this._refreshAll();
        };

        window.addEventListener('tasks-synced', () => { this._loadData(); this._refreshAll(); });
        window.addEventListener('notes-synced', () => { this._loadData(); this._refreshAll(); });
        this._compact.addEventListener('change', () => this._renderDial());

        document.getElementById('cal-prev').addEventListener('click', () => {
            this.calMonth--;
            if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; }
            this._renderCalendar();
        });
        document.getElementById('cal-next').addEventListener('click', () => {
            this.calMonth++;
            if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; }
            this._renderCalendar();
        });

        document.getElementById('btn-new-note').addEventListener('click', () => { window.location.href = '../notes/'; });
        document.getElementById('btn-today-note').addEventListener('click', () => { window.location.href = '../notes/?today=1'; });
        document.getElementById('btn-new-task').addEventListener('click', () => { window.location.href = '../tasks/'; });
        document.getElementById('btn-new-workspace').addEventListener('click', () => { window.location.href = '../workspace/'; });

        document.getElementById('nav-prev').addEventListener('click', () => shiftDay(-1));
        document.getElementById('nav-today').addEventListener('click', () => shiftDay(0));
        document.getElementById('nav-next').addEventListener('click', () => shiftDay(1));

        document.addEventListener('keydown', (e) => {
            if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (e.key === 'ArrowLeft') { e.preventDefault(); shiftDay(-1); }
            if (e.key === 'ArrowRight') { e.preventDefault(); shiftDay(1); }
        });
    }

    /* ============ HELPERS ============ */

    _fmtTime(mins) {
        const h = Math.floor(mins / 60), m = Math.round(mins % 60);
        if (h === 0) return `${m}m`;
        if (m === 0) return `${h}h`;
        return `${h}h ${m}m`;
    }

    _fmtDate(d) {
        return `${d.getDate()} ${HUB_MONTHS_SHORT[d.getMonth()]}`;
    }

    _weekRange() {
        const start = new Date(this.today.getTime() - 6 * 86400000);
        return `${this._fmtDate(start)} a ${this._fmtDate(this.today)}`;
    }

    _taskIcon(title) {
        const t = title.toLowerCase();
        if (t.includes('estud') || t.includes('ler') || t.includes('leitura')) return 'book';
        if (t.includes('revis')) return 'review';
        if (t.includes('prova') || t.includes('teste') || t.includes('exame')) return 'exam';
        if (t.includes('projeto') || t.includes('trabalho')) return 'project';
        if (t.includes('exerc')) return 'exercise';
        if (t.includes('reuni') || t.includes('aula')) return 'class';
        if (t.includes('correr') || t.includes('treino') || t.includes('caminhada')) return 'sport';
        return 'task';
    }

    // Escapa também aspas porque o texto vai para atributos (aria-label, title)
    _esc(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML.replace(/"/g, '&quot;');
    }
}
