/* ============================================
   tasks/app.js — Gerenciador de Tarefas
   Criação rápida, filtros, conclusão e exclusão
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

    // =========================== FILTERS ===========================

    function matchesTab(task, filter, today) {
        if (filter === 'today') return task.date === today;
        if (filter === 'upcoming') return Boolean(task.date) && task.date >= today && !task.done;
        if (filter === 'done') return task.done;
        return true;
    }

    function allTasks() {
        return [...TasksStorage.getTasks(), ...NoteTasks.all()];
    }

    /** #tags da tarefa: as do título, ou as da nota onde ela foi escrita */
    function taskTags(task) {
        return task.noteId ? task.noteTags : Markdown.tags(task.title);
    }

    function getFilteredTasks() {
        const today = Utils.toDateKey(new Date());
        let tasks = allTasks().filter(t => matchesTab(t, currentFilter, today));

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

        // Pendentes primeiro (matéria de prova desta semana, urgência maior, data), concluídas no fim
        const undone = tasks.filter(t => !t.done);
        const done = tasks.filter(t => t.done);
        const examTags = Exams.activeTags(Exams.getExams(), today);
        const forExam = t => taskTags(t).some(tag => examTags.has(tag));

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

    function renderCard(task, exams) {
        const today = Utils.toDateKey(new Date());
        const exam = task.done ? null : Exams.examForTags(taskTags(task), exams, today);
        const u = URGENCY[task.urgency] ? task.urgency : 'medium';
        const info = URGENCY[u];
        const late = task.date && task.date < today && !task.done;

        let meta = '';
        if (exam) {
            meta += `<span class="tk-card-meta-item is-exam" title="${escapeAttr(exam.title)} ${Exams.countdown(exam.days)}: as tarefas de #${escapeAttr(exam.tag)} vêm primeiro">${icon('flag')}prova ${Exams.countdown(exam.days)}</span>`;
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

        return `
            <div class="tk-card${task.done ? ' done' : ''}" data-id="${task.id}" role="listitem">
                <button class="tk-check" data-id="${task.id}" aria-label="${task.done ? 'Reabrir' : 'Concluir'} tarefa">${icon('check')}</button>
                <div class="tk-card-body">
                    <div class="tk-card-top"><span class="tk-card-title">${escapeHtml(task.title || 'Sem título')}</span></div>
                    <div class="tk-card-meta">${meta}</div>
                    ${desc}
                </div>
                ${side}
                <div class="tk-card-actions">
                    ${task.done ? '' : `<button class="tk-card-focus" data-id="${task.id}" title="Focar ${Focus.DURATIONS[0]} min nesta tarefa" aria-label="Focar ${Focus.DURATIONS[0]} minutos nesta tarefa">${icon('timer')}</button>`}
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

        elements.list.querySelectorAll('.tk-card').forEach(card => {
            card.addEventListener('click', function(e) {
                if (e.target.closest('a')) return; // o link da nota abre a nota, não conclui
                toggleDone(this.dataset.id);
            });
        });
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

        // Outro aparelho mudou algo: a sincronização trouxe e a lista se atualiza
        window.addEventListener('tasks-synced', render);
        window.addEventListener('notes-synced', render);
        window.addEventListener('exams-changed', render);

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

    /** ?focus=<id> destaca a tarefa; ?new=1 vai para o campo de nova tarefa. Depois limpa o endereço */
    function handleUrlParams() {
        const params = new URLSearchParams(location.search);
        if (params.has('focus')) focusTask(params.get('focus'));
        else if (params.has('new')) focusNew();
        if (params.has('focus') || params.has('new')) history.replaceState(null, '', location.pathname);
    }

    function init() {
        elements.date.value = Utils.toDateKey(new Date());
        bindEvents();
        render();
        handleUrlParams();
    }

    return { init, focusTask, focusNew };
})();

document.addEventListener('DOMContentLoaded', () => TaskApp.init());
