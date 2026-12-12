/* ============================================
   tasks/app.js — Gerenciador de Tarefas
   Criação rápida, filtros, edição no próprio cartão, semana com arrastar
   entre dias, conclusão e exclusão. Datas da agenda: shared/agenda.js
   Data Layer: shared/tasks-storage-supabase.js. As tarefas escritas nas
   notas ("- [ ] texto @sexta") vêm de shared/note-tasks.js
   ============================================ */

const TaskApp = (() => {
    const URGENCY = {
        low:    { label: 'baixa', roman: 'I',   level: 1 },
        medium: { label: 'média', roman: 'II',  level: 2 },
        high:   { label: 'alta',  roman: 'III', level: 3 },
        extra:  { label: 'extra', roman: 'IV',  level: 4 },
    };

    const URGENCY_ORDER = ['low', 'medium', 'high', 'extra'];
    const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

    const ICONS = {
        check: '<path d="M20 6 9 17l-5-5"/>',
        trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
        calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
        clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
        list: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M2 12h2"/><path d="M20 12h2"/>',
        done: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
        note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
        pencil: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
        plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
        left: '<path d="m15 18-6-6 6-6"/>',
        right: '<path d="m9 18 6-6-6-6"/>',
        routine: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
        flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
    };

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    const elements = {
        quickInput: document.getElementById('tk-quick-input'),
        quickBtn:   document.getElementById('tk-quick-btn'),
        urgencyBtns: document.querySelectorAll('.tk-urgency-btn'),
        expanded:   document.getElementById('tk-expanded'),
        date:       document.getElementById('tk-date'),
        time:       document.getElementById('tk-time'),
        location:   document.getElementById('tk-location'),
        desc:       document.getElementById('tk-desc'),
        detailsToggle: document.getElementById('tk-details-toggle'),
        detailsText: document.querySelector('.tk-toggle-text'),
        list:       document.getElementById('tk-list'),
        stats:      document.getElementById('tk-stats'),
        filters:    document.querySelectorAll('.tk-filter'),
        searchInput: document.getElementById('tk-search'),
        urgencyFilter: document.getElementById('tk-urgency-filter'),
        exportIcs:  document.getElementById('tk-export-ics'),
    };

    let currentFilter = 'all';
    let currentUrgency = 'medium';
    let showDetails = false;
    let searchQuery = '';
    let filterUrgency = 'all';
    // As tarefas na tela: a de nota é conferida contra a linha que a pessoa viu
    let shownTasks = [];
    let editingId = null;     // tarefa aberta para editar (no próprio cartão)
    let weekOffset = 0;       // semana mostrada: 0 = esta, -1 = a passada
    let addingDate = null;    // dia da semana com o campo de nova tarefa aberto

    // =========================== FILTERS ===========================

    function matchesTab(task, filter, today) {
        if (filter === 'today') return task.date === today;
        if (filter === 'week') {
            const start = Agenda.weekStart(today);
            return Boolean(task.date) && task.date >= start && task.date <= Agenda.addDays(start, 6) && !task.done;
        }
        if (filter === 'board') return !task.done;
        if (filter === 'upcoming') return Boolean(task.date) && task.date >= today && !task.done;
        if (filter === 'done') return task.done;
        return true;
    }

    function allTasks() {
        return [...TasksStorage.getTasks(), ...NoteTasks.all()];
    }

    /** Urgência e busca valem para a lista e para a semana */
    function refine(tasks) {
        if (filterUrgency !== 'all') {
            tasks = tasks.filter(t => t.urgency === filterUrgency);
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            tasks = tasks.filter(t =>
                t.title.toLowerCase().includes(q) ||
                (t.description || '').toLowerCase().includes(q) ||
                (t.location || '').toLowerCase().includes(q) ||
                (t.noteTitle || '').toLowerCase().includes(q)
            );
        }
        return tasks;
    }

    function getFilteredTasks() {
        const today = Utils.toDateKey(new Date());
        const tasks = refine(allTasks().filter(t => matchesTab(t, currentFilter, today)));

        // Pendentes primeiro (matéria de prova desta semana, urgência maior, data), concluídas no fim
        const undone = tasks.filter(t => !t.done);
        const done = tasks.filter(t => t.done);
        const examTags = Exams.activeTags(Exams.getExams(), today);
        const forExam = t => NoteTasks.tagsOf(t).some(tag => examTags.has(tag));

        undone.sort((a, b) => {
            const examDiff = forExam(b) - forExam(a);
            if (examDiff !== 0) return examDiff;
            const uDiff = URGENCY_ORDER.indexOf(b.urgency) - URGENCY_ORDER.indexOf(a.urgency);
            if (uDiff !== 0) return uDiff;
            if (a.date && b.date) return a.date.localeCompare(b.date);
            if (a.date) return -1;
            if (b.date) return 1;
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        return [...undone, ...done];
    }

    // =========================== RENDER ===========================

    const EMPTY = {
        all:      ['list', 'Nenhuma tarefa ainda', 'Escreva no campo acima e aperte Enter'],
        today:    ['sun', 'Nada para hoje', 'Tarefas com a data de hoje aparecem aqui'],
        upcoming: ['calendar', 'Nenhuma tarefa pela frente', 'Dê uma data futura às próximas tarefas'],
        done:     ['done', 'Nenhuma tarefa concluída', 'Marque o círculo de uma tarefa para concluir'],
    };

    function render() {
        if (currentFilter === 'week') {
            renderWeek();
            renderCounts();
            bindCardEvents();
            bindWeekEvents();
            return;
        }
        if (currentFilter === 'board') {
            renderBoard();
            renderCounts();
            bindCardEvents();
            bindDrag('.bd-col[data-urgency]', (id, col) => moveUrgency(id, col.dataset.urgency));
            return;
        }
        const tasks = getFilteredTasks();
        shownTasks = tasks;
        const el = elements.list;
        if (!el) return;

        if (tasks.length === 0) {
            const [iconName, title, hint] = searchQuery
                ? ['search', 'Nenhuma tarefa com esse termo', 'Busque por outra palavra do título, local ou descrição']
                : (EMPTY[currentFilter] || EMPTY.all);
            el.innerHTML = `
                <div class="tk-empty">
                    <div class="tk-empty-icon">${icon(iconName)}</div>
                    <div class="tk-empty-title">${title}</div>
                    <div class="tk-empty-hint">${hint}</div>
                </div>`;
        } else {
            const exams = Exams.getExams();
            el.innerHTML = tasks.map(task => renderCard(task, exams)).join('');
        }

        renderCounts();
        bindCardEvents();
    }

    function renderCounts() {
        const all = allTasks();
        const today = Utils.toDateKey(new Date());
        const doneCount = all.filter(t => t.done).length;

        if (elements.stats) {
            elements.stats.textContent = doneCount > 0
                ? `${all.length} tarefas · ${doneCount} concluída${doneCount !== 1 ? 's' : ''}`
                : `${all.length} tarefa${all.length !== 1 ? 's' : ''}`;
        }

        document.querySelectorAll('[data-count]').forEach(span => {
            span.textContent = all.filter(t => matchesTab(t, span.dataset.count, today)).length;
        });
    }

    function formatDay(dateKey, today) {
        if (dateKey === today) return 'hoje';
        const [, m, d] = dateKey.split('-').map(Number);
        return `${d} ${MONTHS_SHORT[m - 1]}`;
    }

    function renderCard(task, exams, { draggable = false } = {}) {
        if (task.id === editingId) return renderEditCard(task);
        const today = Utils.toDateKey(new Date());
        const exam = task.done ? null : Exams.examForTags(NoteTasks.tagsOf(task), exams, today);
        const u = URGENCY[task.urgency] ? task.urgency : 'medium';
        const info = URGENCY[u];
        const late = task.date && task.date < today && !task.done;

        let meta = '';
        if (exam) {
            meta += `<span class="tk-card-meta-item is-exam" title="${escapeAttr(exam.title)} ${Exams.countdown(exam.days)}: as tarefas de #${escapeAttr(exam.tag)} vêm primeiro">${icon('flag')}prazo ${Exams.countdown(exam.days)}</span>`;
        }
        if (task.date) {
            meta += `<span class="tk-card-meta-item is-mono${late ? ' is-late' : ''}">${icon('calendar')}${formatDay(task.date, today)}${late ? ', atrasada' : ''}</span>`;
        }
        if (task.time) {
            meta += `<span class="tk-card-meta-item is-mono">${icon('clock')}${task.time.substring(0, 5)}</span>`;
        }
        if (task.location) {
            meta += `<span class="tk-card-meta-item">${icon('pin')}${escapeHtml(task.location)}</span>`;
        }

        const desc = task.description ? `<div class="tk-card-desc">${escapeHtml(task.description)}</div>` : '';

        // Tarefa escrita numa nota: no lugar da urgência, o nome da nota (abre a nota);
        // para apagar, apaga-se a linha na nota
        const side = task.noteId
            ? `<a class="tk-card-note" href="../notes/?open=${encodeURIComponent(task.noteId)}" title="Escrita na nota ${escapeAttr(task.noteTitle)}. Abrir a nota">${icon('note')}<span>${escapeHtml(task.noteTitle)}</span></a>`
            : `<span class="tk-card-badge ${u}" title="Urgência ${info.roman}, ${info.label}">
                    <span class="tk-signal" data-level="${info.level}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${info.roman}
                </span>`;
        const remove = task.noteId ? '' : `<button class="tk-card-delete" data-id="${task.id}" title="Excluir tarefa" aria-label="Excluir tarefa">${icon('trash')}</button>`;
        const editBtn = task.noteId || task.done ? '' : `<button class="tk-card-edit" data-id="${task.id}" title="Editar ou remarcar" aria-label="Editar ou remarcar tarefa">${icon('pencil')}</button>`;
        const drag = draggable && !task.noteId && !task.done ? ' draggable="true"' : '';

        return `
            <div class="tk-card${task.done ? ' done' : ''}${task.noteId ? ' is-note' : ''}" data-id="${task.id}" role="listitem"${drag}>
                <button class="tk-check" data-id="${task.id}" aria-label="${task.done ? 'Reabrir' : 'Concluir'} tarefa">${icon('check')}</button>
                <div class="tk-card-body">
                    <div class="tk-card-top"><span class="tk-card-title">${escapeHtml(task.title || 'Sem título')}</span></div>
                    <div class="tk-card-meta">${meta}</div>
                    ${desc}
                </div>
                ${side}
                <div class="tk-card-actions">
                    ${task.done ? '' : `<button class="tk-card-focus" data-id="${task.id}" title="Focar ${Focus.DURATIONS[0]} min nesta tarefa" aria-label="Focar ${Focus.DURATIONS[0]} minutos nesta tarefa">${icon('timer')}</button>`}
                    ${editBtn}
                    ${remove}
                </div>
            </div>
        `;
    }

    function pulseCard(id) {
        Utils.pulse(elements.list.querySelector(`.tk-card[data-id="${CSS.escape(String(id))}"]`));
    }

    function bindCardEvents() {
        elements.list.querySelectorAll('.tk-check').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                toggleDone(this.dataset.id);
            });
        });

        elements.list.querySelectorAll('.tk-card-delete').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                deleteTask(this.dataset.id);
            });
        });

        elements.list.querySelectorAll('.tk-card-focus').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                startFocusOn(this.dataset.id, this);
            });
        });

        elements.list.querySelectorAll('.tk-card-edit').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                startEdit(this.dataset.id);
            });
        });

        // Expand the same element: clicar numa tarefa pendente abre a edição no próprio cartão.
        // A da nota (que se edita na nota) e a concluída continuam alternando o feito
        elements.list.querySelectorAll('.tk-card:not(.is-editing)').forEach(card => {
            card.addEventListener('click', function(e) {
                if (e.target.closest('a, button')) return;
                if (this.classList.contains('is-note') || this.classList.contains('done')) toggleDone(this.dataset.id);
                else startEdit(this.dataset.id);
            });
        });

        const form = elements.list.querySelector('form.tk-card.is-editing');
        if (form) bindEditForm(form);
    }

    // =========================== EDITAR ===========================

    function renderEditCard(task) {
        const today = Utils.toDateKey(new Date());
        const options = URGENCY_ORDER
            .map(u => `<option value="${u}"${u === task.urgency ? ' selected' : ''}>${URGENCY[u].roman}, ${URGENCY[u].label}</option>`)
            .join('');
        const chips = Agenda.quickDates(today)
            .map(q => `<button type="button" class="tk-edit-chip" data-date="${q.date}">${q.label}</button>`)
            .join('');
        return `
            <form class="tk-card is-editing" data-id="${escapeAttr(task.id)}" role="listitem" aria-label="Editar tarefa" novalidate>
                <input class="tk-edit-title" name="title" value="${escapeAttr(task.title || '')}" maxlength="200" aria-label="Título da tarefa" autocomplete="off">
                <div class="tk-edit-row">
                    <label class="tk-field"><span class="tk-label">Data</span><input type="date" name="date" class="tk-input" value="${escapeAttr(task.date || '')}"></label>
                    <label class="tk-field"><span class="tk-label">Hora</span><input type="time" name="time" class="tk-input" value="${escapeAttr((task.time || '').slice(0, 5))}"></label>
                    <label class="tk-field"><span class="tk-label">Urgência</span><select name="urgency" class="tk-input">${options}</select></label>
                </div>
                <div class="tk-edit-chips" role="group" aria-label="Remarcar para">${chips}</div>
                <label class="tk-field"><span class="tk-label">Local</span><input name="location" class="tk-input" value="${escapeAttr(task.location || '')}" maxlength="200" placeholder="Sala 204, biblioteca, online"></label>
                <label class="tk-field"><span class="tk-label">Descrição</span><textarea name="description" class="tk-input tk-desc-input" rows="2" maxlength="1000">${escapeHtml(task.description || '')}</textarea></label>
                <div class="tk-edit-foot">
                    <span class="tk-hint"><span class="ui-kbd">Enter</span> salva <span class="tk-hint-sep" aria-hidden="true"></span><span class="ui-kbd">Esc</span> cancela</span>
                    <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm tk-edit-cancel">Cancelar</button>
                    <button type="submit" class="ui-btn ui-btn--primary ui-btn--sm">Salvar</button>
                </div>
            </form>`;
    }

    function startEdit(id) {
        if (!TasksStorage.getTaskById(id)) return;
        editingId = id;
        addingDate = null;
        render();
        const title = elements.list.querySelector('.tk-edit-title');
        if (!title) return;
        title.focus();
        title.setSelectionRange(title.value.length, title.value.length);
    }

    function stopEdit({ focusCard = true } = {}) {
        const id = editingId;
        editingId = null;
        render();
        if (focusCard && id) elements.list.querySelector(`.tk-card[data-id="${CSS.escape(String(id))}"]`)?.focus?.();
    }

    function saveEdit(form) {
        const id = editingId;
        const result = Agenda.cleanTask(Object.fromEntries(new FormData(form)));
        if (result.error) {
            Toast.show(result.error, { type: 'error', duration: 2500 });
            return;
        }
        const before = TasksStorage.getTaskById(id);
        TasksStorage.updateTask(id, result.value);
        editingId = null;
        render();
        pulseCard(id);
        const moved = before && before.date !== result.value.date;
        Toast.show(moved ? (result.value.date ? `Remarcada para ${Agenda.dayLabel(result.value.date)}` : 'Tarefa sem data agora') : 'Tarefa salva',
            { type: 'success', duration: 2000 });
    }

    function bindEditForm(form) {
        form.addEventListener('submit', (e) => { e.preventDefault(); saveEdit(form); });
        form.querySelector('.tk-edit-cancel').addEventListener('click', () => stopEdit());
        form.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { e.preventDefault(); stopEdit(); }
            // Ctrl+Enter salva também de dentro da descrição
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveEdit(form); }
        });
        form.querySelectorAll('.tk-edit-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                form.elements.date.value = chip.dataset.date;
                if (!chip.dataset.date) form.elements.time.value = '';
                form.querySelectorAll('.tk-edit-chip').forEach(c => c.classList.toggle('is-on', c === chip));
                Utils.pulse(chip);
            });
        });
    }

    // =========================== SEMANA ===========================

    function renderWeek() {
        const today = Utils.toDateKey(new Date());
        const start = Agenda.addDays(Agenda.weekStart(today), weekOffset * 7);
        const tasks = refine(allTasks());
        const exams = Exams.getExams();
        const late = weekOffset === 0 ? Agenda.overdue(tasks, today) : [];
        const days = Agenda.byDay(tasks, exams, Agenda.weekDays(start), Timetable.getLessons());
        shownTasks = [...late, ...days.flatMap(d => d.tasks)];

        const nav = `
            <div class="wk-nav">
                <button class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn wk-prev" aria-label="Semana anterior">${icon('left')}</button>
                <h2 class="wk-title">${weekOffset === 0 ? 'Esta semana' : Agenda.weekLabel(start)}</h2>
                <span class="wk-range ui-mono">${weekOffset === 0 ? Agenda.weekLabel(start) : ''}</span>
                <button class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn wk-next" aria-label="Próxima semana">${icon('right')}</button>
                ${weekOffset === 0 ? '' : '<button class="ui-btn ui-btn--sm wk-today">Esta semana</button>'}
            </div>`;
        const lateSection = late.length ? `
            <section class="wk-day is-late" aria-label="Atrasadas">
                <header class="wk-day-head"><h3 class="wk-day-name">Atrasadas</h3><span class="wk-day-count ui-mono">${late.length}</span>
                <span class="wk-day-hint">arraste para um dia ou abra para remarcar</span></header>
                ${late.map(t => renderCard(t, exams, { draggable: true })).join('')}
            </section>` : '';

        elements.list.innerHTML = nav + lateSection + days.map(day => renderDay(day, today, exams)).join('');
    }

    function renderDay(day, today, exams) {
        const pending = day.tasks.filter(t => !t.done).length;
        const label = Agenda.dayLabel(day.date);
        const examChips = day.exams.map(e => `
            <div class="wk-exam">${icon('flag')}<span>${escapeHtml(e.title)}</span>${e.tag ? `<span class="wk-exam-tag">#${escapeHtml(e.tag)}</span>` : ''}</div>`).join('');
        // As aulas numa linha só: lembram o dia sem competir com as tarefas
        const lessons = day.lessons.length ? `
            <p class="wk-lessons">${icon('routine')}<span>${day.lessons.map(l => `<span class="wk-lesson"><span class="ui-mono">${l.start}</span> ${escapeHtml(l.subject)}</span>`).join('')}</span></p>` : '';
        const cards = day.tasks.map(t => renderCard(t, exams, { draggable: true })).join('');
        const empty = !day.tasks.length && !day.exams.length && !day.lessons.length ? '<p class="wk-free">Livre</p>' : '';
        const add = addingDate === day.date ? `
            <form class="wk-add ui-reveal" data-date="${day.date}">
                <input class="wk-add-input" maxlength="200" placeholder="Nova tarefa para ${label.split(',')[0]}" aria-label="Nova tarefa para ${label}" autocomplete="off">
            </form>` : '';
        const state = day.date === today ? ' is-today' : day.date < today ? ' is-past' : '';
        return `
            <section class="wk-day${state}" data-date="${day.date}" aria-label="${label}">
                <header class="wk-day-head">
                    <h3 class="wk-day-name">${day.date === today ? 'Hoje, ' + label.split(', ')[1] : label}</h3>
                    ${pending ? `<span class="wk-day-count ui-mono">${pending}</span>` : ''}
                    <button class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn wk-day-add" data-date="${day.date}" aria-label="Nova tarefa em ${label}" title="Nova tarefa neste dia">${icon('plus')}</button>
                </header>
                ${examChips}${lessons}${cards}${empty}${add}
            </section>`;
    }

    // =========================== QUADRO ===========================

    /** Uma coluna por urgência (I a IV), só as pendentes */
    function renderBoard() {
        const exams = Exams.getExams();
        const board = TaskBoard.columns(refine(allTasks()));
        shownTasks = TaskBoard.COLUMNS.flatMap(c => board[c]);
        elements.list.innerHTML = `<div class="bd" role="list" aria-label="Quadro por urgência">${TaskBoard.COLUMNS.map(u => {
            const info = URGENCY[u];
            const tasks = board[u];
            return `
                <section class="bd-col" data-urgency="${u}" aria-label="Urgência ${info.roman}, ${info.label}">
                    <header class="bd-col-head">
                        <span class="tk-card-badge ${u}"><span class="tk-signal" data-level="${info.level}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${info.roman}</span>
                        <h3 class="bd-col-name">${info.label}</h3>
                        <span class="bd-col-count ui-mono">${tasks.length}</span>
                    </header>
                    ${tasks.map(t => renderCard(t, exams, { draggable: true })).join('') || '<p class="bd-free">Arraste uma tarefa para cá</p>'}
                </section>`;
        }).join('')}</div>`;
    }

    /** Arrastar para outra coluna troca a urgência */
    function moveUrgency(id, urgency) {
        const task = TasksStorage.getTaskById(id);
        if (!TaskBoard.canMove(task, urgency)) return;
        TasksStorage.updateTask(id, { urgency });
        render();
        pulseCard(id);
        Toast.show(`Urgência ${URGENCY[urgency].roman}, ${URGENCY[urgency].label}`, { type: 'success', duration: 2000 });
    }

    /** Cartões arrastáveis da lista e os lugares onde podem cair (dias da semana, colunas do quadro) */
    function bindDrag(zoneSelector, onDrop) {
        const list = elements.list;
        list.querySelectorAll('.tk-card[draggable="true"]').forEach(card => {
            card.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/plain', card.dataset.id);
                e.dataTransfer.effectAllowed = 'move';
                card.classList.add('is-dragging');
            });
            card.addEventListener('dragend', () => card.classList.remove('is-dragging'));
        });
        list.querySelectorAll(zoneSelector).forEach(zone => {
            zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-drop'); });
            zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-drop'); });
            zone.addEventListener('drop', (e) => {
                e.preventDefault();
                zone.classList.remove('is-drop');
                onDrop(e.dataTransfer.getData('text/plain'), zone);
            });
        });
    }

    /** Arrastar uma tarefa para outro dia remarca (a hora fica) */
    function moveTask(id, date) {
        const task = TasksStorage.getTaskById(id);
        if (!task || task.date === date) return;
        TasksStorage.updateTask(id, { date });
        render();
        pulseCard(id);
        Toast.show(`Remarcada para ${Agenda.dayLabel(date)}`, { type: 'success', duration: 2000 });
    }

    function addOnDay(date, input) {
        const title = input.value.trim();
        if (!title) return;
        const task = TasksStorage.createTask({ title, date, urgency: 'medium' });
        render();
        pulseCard(task.id);
        // O campo continua aberto no mesmo dia para a próxima
        elements.list.querySelector('.wk-add-input')?.focus();
    }

    function bindWeekEvents() {
        const list = elements.list;
        list.querySelector('.wk-prev')?.addEventListener('click', () => { weekOffset--; addingDate = null; render(); });
        list.querySelector('.wk-next')?.addEventListener('click', () => { weekOffset++; addingDate = null; render(); });
        list.querySelector('.wk-today')?.addEventListener('click', () => { weekOffset = 0; addingDate = null; render(); });

        list.querySelectorAll('.wk-day-add').forEach(btn => {
            btn.addEventListener('click', () => {
                addingDate = btn.dataset.date;
                editingId = null;
                render();
                list.querySelector('.wk-add-input')?.focus();
            });
        });
        const addForm = list.querySelector('.wk-add');
        if (addForm) {
            const input = addForm.querySelector('.wk-add-input');
            addForm.addEventListener('submit', (e) => { e.preventDefault(); addOnDay(addForm.dataset.date, input); });
            input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { addingDate = null; render(); } });
            input.addEventListener('blur', () => {
                // Fecha o campo vazio ao sair dele (depois do clique que talvez abriu outro dia)
                setTimeout(() => { if (addingDate === addForm.dataset.date && !input.value.trim() && document.activeElement !== input) { addingDate = null; render(); } }, 150);
            });
        }

        bindDrag('.wk-day[data-date]', (id, day) => moveTask(id, day.dataset.date));
    }

    // =========================== ACTIONS ===========================

    function addQuickTask() {
        const title = elements.quickInput.value.trim();
        if (!title) {
            Toast.show('Digite um título para a tarefa', { type: 'error', duration: 2000 });
            return;
        }

        const task = TasksStorage.createTask({
            title: title,
            urgency: currentUrgency,
            date: elements.date.value || '',
            time: elements.time.value || '',
            location: elements.location.value || '',
            description: elements.desc.value || '',
            done: false,
        });
        elements.quickInput.value = '';
        elements.quickInput.focus();

        // A data volta para hoje para a próxima tarefa
        elements.date.value = Utils.toDateKey(new Date());

        if (showDetails) {
            elements.time.value = '';
            elements.location.value = '';
            elements.desc.value = '';
        }

        render();
        pulseCard(task.id);
        Toast.show('Tarefa adicionada', { type: 'success', duration: 1500 });
    }

    /** Começa um foco na tarefa; o tempo aparece no selo da navbar e o controle fica no Hub */
    function startFocusOn(id, btn) {
        const task = shownTasks.find(t => t.id === id);
        if (!task) return;
        const minutes = Focus.DURATIONS[0];
        const title = task.title || 'Sem título';
        if (!Focus.start({ minutes, taskId: id, taskTitle: title })) {
            Toast.show('Já há um foco em andamento. Encerre no Hub para começar outro', { type: 'error', duration: 3000 });
            return;
        }
        Utils.pulse(btn);
        Toast.show(`Foco de ${minutes} min em ${title}`, { type: 'success', duration: 2500 });
    }

    function toggleDone(id) {
        if (NoteTasks.isNoteTask(id)) {
            const task = shownTasks.find(t => t.id === id);
            if (!task) return;
            const ok = NoteTasks.setDone(task, !task.done);
            render();
            if (ok) pulseCard(id);
            return;
        }
        const task = TasksStorage.getTaskById(id);
        if (!task) return;
        TasksStorage.updateTask(id, { done: !task.done });
        render();
        pulseCard(id);
    }

    function deleteTask(id) {
        const task = TasksStorage.getTaskById(id);
        if (!task) return;
        if (!confirm(`Excluir "${task.title || 'tarefa'}"?`)) return;
        TasksStorage.deleteTaskById(id);
        render();
        Toast.show('Tarefa excluída', { type: 'info', duration: 1500 });
    }

    function setFilter(filter) {
        currentFilter = filter;
        editingId = null;
        addingDate = null;
        weekOffset = 0;
        elements.filters.forEach(f => {
            const on = f.dataset.filter === filter;
            f.classList.toggle('active', on);
            f.setAttribute('aria-pressed', String(on));
        });
        render();
    }

    function setUrgency(urgency) {
        currentUrgency = urgency;
        elements.urgencyBtns.forEach(btn => {
            const on = btn.dataset.urgency === urgency;
            btn.classList.toggle('active', on);
            btn.setAttribute('aria-checked', String(on));
        });
    }

    function toggleDetails() {
        showDetails = !showDetails;
        elements.expanded.style.display = showDetails ? 'block' : 'none';
        // Crossfade da seta para baixo/para cima com desfoque (ui.css: .ui-swap)
        elements.detailsToggle.classList.toggle('is-swapped', showDetails);
        elements.detailsToggle.setAttribute('aria-expanded', String(showDetails));
        elements.detailsText.textContent = showDetails ? 'Menos detalhes' : 'Mais detalhes';
        if (showDetails) elements.time.focus();
    }

    // =========================== UTILS ===========================

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.appendChild(document.createTextNode(text));
        return div.innerHTML;
    }

    /** Para valores entre aspas num atributo: o escapeHtml não troca as aspas */
    function escapeAttr(text) {
        return escapeHtml(text).replace(/"/g, '&quot;');
    }

    // =========================== BIND EVENTS ===========================

    function bindEvents() {
        elements.quickInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                addQuickTask();
            }
        });

        elements.quickBtn.addEventListener('click', addQuickTask);

        elements.urgencyBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                setUrgency(this.dataset.urgency);
            });
        });

        elements.filters.forEach(btn => {
            btn.addEventListener('click', function() {
                setFilter(this.dataset.filter);
            });
        });

        elements.detailsToggle.addEventListener('click', toggleDetails);
        elements.exportIcs.addEventListener('click', exportCalendar);

        // Outro aparelho mudou algo: a sincronização trouxe e a lista se atualiza.
        // Com uma tarefa aberta para editar, espera: redesenhar apagaria o que está sendo escrito
        const refresh = () => { if (!editingId) render(); };
        window.addEventListener('tasks-synced', refresh);
        window.addEventListener('notes-synced', refresh);
        window.addEventListener('exams-changed', refresh);
        window.addEventListener('timetable-changed', refresh);

        elements.searchInput.addEventListener('input', function() {
            searchQuery = this.value.trim();
            render();
        });

        elements.urgencyFilter.addEventListener('change', function() {
            filterUrgency = this.value;
            render();
        });

        // N volta para o campo de nova tarefa (Ctrl+K agora abre a busca, em todas as páginas)
        document.addEventListener('keydown', e => {
            if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
            e.preventDefault();
            focusNew();
        });
    }

    // =========================== CALENDÁRIO ===========================

    /** Baixa as tarefas pendentes com data num .ics, que o Google Agenda e o celular abrem */
    function exportCalendar() {
        const { text, count } = Ics.fromTasks(allTasks());
        if (!count) {
            Toast.show('Nenhuma tarefa pendente com data para levar ao calendário', { type: 'info', duration: 3000 });
            return;
        }
        const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'commentarium-tarefas.ics';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        Utils.pulse(elements.exportIcs);
        Toast.show(`${count} ${count === 1 ? 'tarefa' : 'tarefas'} no arquivo. Abra no Google Agenda, Outlook ou no calendário do celular`, { duration: 4000 });
    }

    // =========================== INIT ===========================

    function focusNew() {
        elements.quickInput.focus();
    }

    /**
     * Mostra uma tarefa vinda da busca (Ctrl+K): limpa filtros que a escondam,
     * rola até ela e destaca o card por um instante
     */
    function focusTask(id) {
        if (!TasksStorage.getTaskById(id)) {
            Toast.show('Essa tarefa não existe mais', { type: 'error', duration: 2500 });
            return;
        }
        searchQuery = '';
        elements.searchInput.value = '';
        filterUrgency = 'all';
        elements.urgencyFilter.value = 'all';
        setFilter('all');

        const card = elements.list.querySelector(`.tk-card[data-id="${CSS.escape(String(id))}"]`);
        if (!card) return;
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        card.classList.add('is-highlight');
        Utils.pulse(card);
        setTimeout(() => card.classList.remove('is-highlight'), 2000);
    }

    /** ?focus=<id> destaca a tarefa; ?new=1 vai para o campo de nova tarefa; ?semana=1 abre a semana. Depois limpa o endereço */
    function handleUrlParams() {
        const params = new URLSearchParams(location.search);
        if (params.has('focus')) focusTask(params.get('focus'));
        else if (params.has('new')) focusNew();
        else if (params.has('semana')) setFilter('week');
        else if (params.has('quadro')) setFilter('board');
        if (['focus', 'new', 'semana'].some(p => params.has(p))) history.replaceState(null, '', location.pathname);
    }

    function init() {
        elements.date.value = Utils.toDateKey(new Date());
        bindEvents();
        render();
        handleUrlParams();
    }

    return { init, focusTask, focusNew, showWeek: () => setFilter('week') };
})();

document.addEventListener('DOMContentLoaded', () => TaskApp.init());
