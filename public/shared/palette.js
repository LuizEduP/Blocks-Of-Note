/* ============================================
   palette.js — Busca rápida (Ctrl+K / ⌘K)
   Procura em notas, tarefas, páginas e ações de qualquer página.
   "> texto" cria uma tarefa e "+ texto" cria uma nota sem sair da página.
   search(), score() e parseCapture() são puras e testadas em tests/palette.test.js
   ============================================ */

const Palette = (() => {
    'use strict';

    // As mesmas chaves do NotesStorage e do TasksStorage. Aqui só se lê, por isso
    // a busca funciona até nas páginas que não carregam esses módulos.
    const NOTES_KEY = 'my_3d_notes';
    const TASKS_KEY = 'my_3d_tasks';
    const MAX_PER_GROUP = 5;
    const TITLE_MAX = 200; // o mesmo maxlength dos campos de título de Notas e Tarefas

    const CAPTURE = {
        '>': { kind: 'new-task', icon: 'tasks', done: 'Tarefa criada para hoje', hint: 'Escreva a tarefa depois do >' },
        '+': { kind: 'new-note', icon: 'note', done: 'Nota criada', hint: 'Escreva o título da nota depois do +' },
    };

    const PAGES = [
        { label: 'Início', detail: 'Página inicial e sumário', path: '/', icon: 'home' },
        { label: 'Notas', detail: 'Fichas e editor em Markdown', path: '/notes/', icon: 'note' },
        { label: 'Documentos', detail: 'Textos longos já formatados, com menu /', path: '/docs/', icon: 'doc' },
        { label: 'Tarefas', detail: 'Urgência, datas e filtros', path: '/tasks/', icon: 'tasks' },
        { label: 'Hub', detail: 'O seu dia num relógio', path: '/hub/', icon: 'clock' },
        { label: 'Workspace', detail: 'Lousa compartilhada', path: '/workspace/', icon: 'board' },
        { label: 'Chat', detail: 'Conversas com amigos', path: '/chat/', icon: 'chat' },
    ];

    const ACTIONS = [
        { label: 'Nova nota', detail: 'Abre o editor numa nota em branco', path: '/notes/?new=1', icon: 'plus', keywords: 'criar escrever anotar' },
        { label: 'Novo documento', detail: 'Abre um documento em branco', path: '/docs/?new=1', icon: 'plus', keywords: 'criar escrever redigir texto trabalho relatorio' },
        { label: 'Nova tarefa', detail: 'Vai para o campo de nova tarefa', path: '/tasks/?new=1', icon: 'plus', keywords: 'criar adicionar fazer' },
        { label: 'Rotina da semana', detail: 'O que se repete toda semana, como aula, academia ou trabalho, no Hub', path: '/hub/#rotina', icon: 'calendar', keywords: 'rotina compromissos horario horário aulas grade academia trabalho escola faculdade' },
        { label: 'Semana', detail: 'As tarefas, prazos e compromissos de cada dia desta semana', path: '/tasks/?semana=1', icon: 'calendar', keywords: 'agenda semana calendário dias remarcar' },
        { label: 'Nota do dia', detail: 'Abre a nota de hoje, com as tarefas do dia', path: '/notes/?today=1', icon: 'note', keywords: 'diário hoje agenda dia' },
        { label: 'Revisar cartões', detail: 'Os cartões das notas que voltam hoje', path: '/notes/?review=1', icon: 'cards', keywords: 'revisão espaçada flashcards memorizar estudar lacuna' },
        { label: 'Mapa das notas', detail: 'As notas e os [[links]] entre elas', path: '/notes/?map=1', icon: 'map', keywords: 'grafo ligações conexões links rede' },
        { label: 'Lixeira', detail: 'Notas e documentos apagados nos últimos 30 dias', path: '/notes/?lixeira=1', icon: 'trash', keywords: 'lixeira apagados excluidos restaurar recuperar desfazer' },
    ];

    const ICONS = {
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
        tasks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
        task: '<circle cx="12" cy="12" r="9"/>',
        trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
        done: '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
        clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        board: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 15c2-4 4-4 5 0s3 4 5 0"/>',
        chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
        plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
        cards: '<rect width="14" height="18" x="3" y="4" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v14"/>',
        doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
        calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
        map: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="9" r="2.5"/><circle cx="9" cy="18" r="2.5"/><path d="m8.4 6.6 7.2 1.8"/><path d="m6.8 8.4 1.4 7.2"/><path d="m10.8 16.2 5.6-5.4"/>',
    };

    // ==========================================
    // BUSCA (puro)
    // ==========================================

    /** Minúsculas e sem acento: "Cálculo" e "calculo" são o mesmo */
    function normalize(text) {
        return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }

    /**
     * Quão bem `query` casa com `text` (0 = não casa).
     * Exato > começo > começo de palavra > dentro > letras na ordem com buracos,
     * que tolera letra esquecida ("clclo" acha "cálculo").
     */
    function score(query, text) {
        const q = normalize(query);
        const t = normalize(text);
        if (!q || !t) return 0;
        if (t === q) return 4;
        if (t.startsWith(q)) return 3;
        if (t.split(/[\s\-_/.,:;()[\]]+/).some(word => word.startsWith(q))) return 2;
        if (t.includes(q)) return 1.5;
        if (q.length < 3) return 0;
        let i = 0;
        for (const ch of t) {
            if (ch === q[i]) i++;
            if (i === q.length) return 0.5;
        }
        return 0;
    }

    /** Texto da nota sem a marcação mais comum, para mostrar um trecho */
    function plain(md) {
        return String(md || '')
            .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, l) => l || t)
            .replace(/[#>*_`~]|\[[ xX]\]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /** Trecho do texto em volta do termo buscado */
    function excerpt(text, query) {
        const clean = plain(text);
        const at = query ? normalize(clean).indexOf(normalize(query)) : -1;
        if (at < 0) return clean.slice(0, 90);
        const start = Math.max(0, at - 30);
        return (start > 0 ? '…' : '') + clean.slice(start, start + 90);
    }

    const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    function taskDetail(task) {
        const parts = [];
        if (task.date) {
            const [, m, d] = task.date.split('-').map(Number);
            parts.push(`${d} ${MONTHS[m - 1]}`);
        }
        if (task.time) parts.push(task.time.slice(0, 5));
        if (task.location) parts.push(task.location);
        if (task.done) parts.push('concluída');
        return parts.join(' · ');
    }

    function noteItem(note, query) {
        return { kind: 'note', id: note.id, label: note.title || 'Sem título', detail: excerpt(note.content, query) || 'Nota vazia', icon: 'note', path: `/notes/?open=${encodeURIComponent(note.id)}` };
    }

    function taskItem(task) {
        return { kind: 'task', id: task.id, label: task.title || 'Sem título', detail: taskDetail(task), icon: task.done ? 'done' : 'task', path: `/tasks/?focus=${encodeURIComponent(task.id)}` };
    }

    function rank(list, scoreOf, toItem) {
        return list
            .map(entry => ({ entry, s: scoreOf(entry) }))
            .filter(r => r.s > 0)
            .sort((a, b) => b.s - a.s)
            .slice(0, MAX_PER_GROUP)
            .map(r => ({ ...toItem(r.entry), score: r.s }));
    }

    /**
     * "> estudar" vira tarefa e "+ ideia" vira nota.
     * @returns {{ kind: 'new-task'|'new-note', text: string } | null} null quando é busca comum
     */
    function parseCapture(query) {
        const q = String(query || '').trimStart();
        const type = CAPTURE[q[0]];
        if (!type) return null;
        return { kind: type.kind, text: q.slice(1).trim().slice(0, TITLE_MAX) };
    }

    function captureType(kind) {
        return Object.values(CAPTURE).find(t => t.kind === kind) || null;
    }

    function captureItem({ kind, text }) {
        const type = captureType(kind);
        return text
            ? { kind, text, label: text, detail: kind === 'new-task' ? 'Nova tarefa para hoje · Enter cria sem sair daqui' : 'Nova nota · Enter cria sem sair daqui', icon: type.icon }
            : { kind, text, label: type.hint, detail: '', icon: type.icon };
    }

    /**
     * Grupos de resultados para a busca.
     * Sem termo: ações, notas recentes, próximas tarefas e páginas.
     * Com termo: os grupos com o melhor resultado vêm primeiro.
     * @returns {Array<{ title: string, items: Array }>}
     */
    function search(query, { notes = [], tasks = [] } = {}) {
        const toCreate = parseCapture(query);
        if (toCreate) return [{ title: 'Criar', items: [captureItem(toCreate)] }];

        const q = String(query || '').trim();

        if (!q) {
            const recentNotes = [...notes]
                .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
                .slice(0, MAX_PER_GROUP)
                .map(n => noteItem(n, ''));
            const nextTasks = tasks
                .filter(t => !t.done)
                .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
                .slice(0, MAX_PER_GROUP)
                .map(taskItem);
            return [
                { title: 'Ações', items: ACTIONS.map(a => ({ kind: 'action', ...a })) },
                { title: 'Notas recentes', items: recentNotes },
                { title: 'Próximas tarefas', items: nextTasks },
                { title: 'Páginas', items: PAGES.map(p => ({ kind: 'page', ...p })) },
            ].filter(g => g.items.length > 0);
        }

        // O título pesa mais que o texto: achar no título é o que a pessoa quase sempre quer
        const groups = [
            { title: 'Notas', items: rank(notes, n => Math.max(score(q, n.title) * 2, score(q, plain(n.content)) * 0.6), n => noteItem(n, q)) },
            { title: 'Tarefas', items: rank(tasks, t => Math.max(score(q, t.title) * 2, score(q, t.location) * 0.6, score(q, t.description) * 0.6), taskItem) },
            { title: 'Ações', items: rank(ACTIONS, a => Math.max(score(q, a.label) * 2, score(q, a.keywords)), a => ({ kind: 'action', ...a })) },
            { title: 'Páginas', items: rank(PAGES, p => Math.max(score(q, p.label) * 2, score(q, p.detail) * 0.6), p => ({ kind: 'page', ...p })) },
        ].filter(g => g.items.length > 0);

        return groups.sort((a, b) => b.items[0].score - a.items[0].score);
    }

    // ==========================================
    // INTERFACE
    // ==========================================

    let root = null;
    let input = null;
    let list = null;
    let items = [];
    let active = 0;
    let returnFocus = null;

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function esc(text) {
        return Utils.escapeHtml(String(text ?? '')).replace(/"/g, '&quot;');
    }

    function build() {
        root = document.createElement('div');
        root.className = 'palette';
        root.hidden = true;
        root.innerHTML = `
            <div class="palette-overlay"></div>
            <div class="palette-box" role="dialog" aria-modal="true" aria-label="Busca rápida">
                <div class="palette-search">
                    ${icon('search')}
                    <input class="palette-input" type="text" placeholder="Buscar notas, tarefas e páginas"
                           role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
                           autocomplete="off" spellcheck="false">
                    <span class="ui-kbd">Esc</span>
                </div>
                <div class="palette-list" id="palette-list" role="listbox" aria-label="Resultados"></div>
                <div class="palette-foot">
                    <span><span class="ui-kbd">↑</span><span class="ui-kbd">↓</span> escolher</span>
                    <span><span class="ui-kbd">Enter</span> abrir</span>
                    <span><span class="ui-kbd">&gt;</span> cria tarefa <span class="ui-kbd">+</span> cria nota</span>
                </div>
            </div>`;
        document.body.appendChild(root);
        input = root.querySelector('.palette-input');
        list = root.querySelector('.palette-list');

        root.querySelector('.palette-overlay').addEventListener('click', close);
        input.addEventListener('input', render);
        input.addEventListener('keydown', onInputKeys);
    }

    function render() {
        const data = { notes: Storage.safeGet(NOTES_KEY, []), tasks: Storage.safeGet(TASKS_KEY, []) };
        const groups = search(input.value, data);
        items = groups.flatMap(g => g.items);
        active = 0;

        let index = 0;
        list.innerHTML = groups.length
            ? groups.map(g => `
                <div class="palette-group" role="group" aria-label="${esc(g.title)}">
                    <div class="palette-group-title">${esc(g.title)}</div>
                    ${g.items.map(item => {
                        const i = index++;
                        return `<div class="palette-item" id="palette-opt-${i}" role="option" data-index="${i}" aria-selected="false">
                            <span class="palette-item-icon">${icon(item.icon)}</span>
                            <span class="palette-item-text">
                                <span class="palette-item-label">${esc(item.label)}</span>
                                ${item.detail ? `<span class="palette-item-detail">${esc(item.detail)}</span>` : ''}
                            </span>
                        </div>`;
                    }).join('')}
                </div>`).join('')
            : `<div class="palette-empty">Nada encontrado para "${esc(input.value.trim())}"</div>`;

        list.querySelectorAll('.palette-item').forEach(el => {
            el.addEventListener('mousemove', () => setActive(Number(el.dataset.index)));
            el.addEventListener('click', () => choose(Number(el.dataset.index)));
        });
        setActive(0);
    }

    function setActive(index) {
        if (!items.length) { input.removeAttribute('aria-activedescendant'); return; }
        active = (index + items.length) % items.length;
        list.querySelectorAll('.palette-item').forEach(el => {
            const on = Number(el.dataset.index) === active;
            el.classList.toggle('is-active', on);
            el.setAttribute('aria-selected', String(on));
            if (on) el.scrollIntoView({ block: 'nearest' });
        });
        input.setAttribute('aria-activedescendant', `palette-opt-${active}`);
    }

    function onInputKeys(e) {
        // stopPropagation: Esc, setas e Enter da busca não chegam aos atalhos da página por baixo
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
            return;
        }
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); choose(active); return; }
        if (e.key === 'Tab') e.preventDefault(); // o foco fica na busca enquanto ela está aberta
    }

    /** Na própria página o item abre sem recarregar; em outra, vai pelo endereço */
    function go(item) {
        const here = location.pathname;
        if (item.kind === 'note' && here.startsWith('/notes') && typeof NotesApp !== 'undefined') return NotesApp.openNote(item.id);
        if (item.kind === 'task' && here.startsWith('/tasks') && typeof TaskApp !== 'undefined') return TaskApp.focusTask(item.id);
        if (item.path === '/notes/?new=1' && here.startsWith('/notes') && typeof NotesApp !== 'undefined') return NotesApp.createAndRender();
        if (item.path === '/docs/?new=1' && here.startsWith('/docs') && typeof DocsApp !== 'undefined') return DocsApp.create();
        if (item.path === '/tasks/?new=1' && here.startsWith('/tasks') && typeof TaskApp !== 'undefined') return TaskApp.focusNew();
        if (item.path === '/tasks/?semana=1' && here.startsWith('/tasks') && typeof TaskApp !== 'undefined') return TaskApp.showWeek();
        if (item.path === '/notes/?today=1' && here.startsWith('/notes') && typeof NotesApp !== 'undefined') return NotesApp.openToday();
        if (item.path === '/notes/?review=1' && here.startsWith('/notes') && typeof ReviewSession !== 'undefined') return ReviewSession.open();
        if (item.path === '/notes/?map=1' && here.startsWith('/notes') && typeof NoteMap !== 'undefined') return NoteMap.open();
        location.href = item.path;
    }

    /** Cria pelos módulos de dados, que sincronizam; o evento atualiza a página de baixo */
    function capture(item) {
        if (item.kind === 'new-task') {
            const task = TasksStorage.createTask({ title: item.text, date: Utils.toDateKey(new Date()) });
            window.dispatchEvent(new Event('tasks-synced'));
            if (location.pathname.startsWith('/tasks') && typeof TaskApp !== 'undefined') TaskApp.focusTask(task.id);
        } else {
            const note = NotesStorage.createNote();
            NotesStorage.updateNote(note.id, { title: item.text });
            window.dispatchEvent(new Event('notes-synced'));
        }
        Toast.show(`${captureType(item.kind).done}: ${item.text}`);
    }

    function choose(index) {
        const item = items[index];
        if (!item) return;
        if (!captureType(item.kind)) {
            close({ restoreFocus: false });
            go(item);
            return;
        }
        if (!item.text) return; // ainda sem texto: continua digitando
        // A pessoa fica na página, então o foco volta para onde estava
        close();
        capture(item);
    }

    function open() {
        if (!root) build();
        returnFocus = document.activeElement;
        root.hidden = false;
        input.value = '';
        render();
        input.focus();
    }

    function close({ restoreFocus = true } = {}) {
        if (!root || root.hidden) return;
        root.hidden = true;
        if (restoreFocus && returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
    }

    function toggle() {
        if (root && !root.hidden) close();
        else open();
    }

    /** Botão "Buscar" na navbar, para quem não conhece o atalho */
    function addTrigger() {
        const bar = document.querySelector('.navbar-right');
        if (!bar || bar.querySelector('.palette-trigger')) return;
        const btn = document.createElement('button');
        btn.className = 'palette-trigger';
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Buscar notas, tarefas e páginas (Ctrl K)');
        btn.innerHTML = `${icon('search')}<span class="palette-trigger-text">Buscar</span><span class="ui-kbd">Ctrl K</span>`;
        btn.addEventListener('click', open);
        bar.prepend(btn);
    }

    function init() {
        addTrigger();
        document.addEventListener('keydown', (e) => {
            // defaultPrevented: no editor de notas, Ctrl+K dentro do texto cria link e já foi tratado
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.defaultPrevented) {
                e.preventDefault();
                toggle();
            }
        });
    }

    return { normalize, score, parseCapture, search, open, close, init };
})();

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', Palette.init);
}
