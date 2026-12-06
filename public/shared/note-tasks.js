/* ============================================
   note-tasks.js — Tarefas escritas nas notas
   Uma linha "- [ ] entregar a lista @sexta" numa nota aparece em Tarefas e
   no Hub. A tarefa continua morando na nota: marcar como feita muda o texto.
   Datas: @hoje, @amanhã, @segunda … @domingo, @7/12 e @7/12/2027.
   Precisa de Markdown (markdown.js) e NotesStorage.
   As funções puras são testadas em tests/note-tasks.test.js
   ============================================ */

const NoteTasks = (() => {
    'use strict';

    const ID_PREFIX = 'note:';
    const WEEKDAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
    // @palavra depois de espaço ou no começo da linha; o que ela quer dizer, parseDateToken decide
    const TOKEN_RE = /(^|\s)@([\p{L}\d/-]+)/gu;
    const NUMERIC_RE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;

    /** "Sexta-feira" → "sexta", "amanhã" → "amanha" */
    function plain(token) {
        return token.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/-feira$/, '');
    }

    function dateOf(key) {
        const [y, m, d] = key.split('-').map(Number);
        return new Date(y, m - 1, d);
    }

    function addDays(key, days) {
        const date = dateOf(key);
        date.setDate(date.getDate() + days);
        return Utils.toDateKey(date);
    }

    /** 31/02 não existe */
    function validDate(y, m, d) {
        const date = new Date(y, m - 1, d);
        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
    }

    /**
     * O dia que a @palavra quer dizer, contado a partir de `ref` (YYYY-MM-DD).
     * Dia da semana é o próximo, contando o próprio dia. @7/12 sem ano é a data
     * mais perto de ref: escrita em dezembro, @5/01 é janeiro do ano seguinte.
     * @returns {string|null} YYYY-MM-DD, ou null se a palavra não for data
     */
    function parseDateToken(token, ref) {
        const word = plain(token);
        if (word === 'hoje') return ref;
        if (word === 'amanha') return addDays(ref, 1);
        const weekday = WEEKDAYS.indexOf(word);
        if (weekday >= 0) return addDays(ref, (weekday - dateOf(ref).getDay() + 7) % 7);

        const m = word.match(NUMERIC_RE);
        if (!m) return null;
        const day = Number(m[1]);
        const month = Number(m[2]);
        if (m[3]) {
            const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
            return validDate(year, month, day) ? Utils.toDateKey(new Date(year, month - 1, day)) : null;
        }
        const refTime = dateOf(ref).getTime();
        const year = dateOf(ref).getFullYear();
        const nearest = [year - 1, year, year + 1]
            .filter(y => validDate(y, month, day))
            .map(y => new Date(y, month - 1, day))
            .sort((a, b) => Math.abs(a - refTime) - Math.abs(b - refTime))[0];
        return nearest ? Utils.toDateKey(nearest) : null;
    }

    /** Primeira @data do texto, com a posição do @palavra; relative = hoje, amanhã ou dia da semana */
    function findDate(text, ref) {
        for (const m of text.matchAll(TOKEN_RE)) {
            const date = parseDateToken(m[2], ref);
            if (!date) continue;
            const start = m.index + m[1].length;
            return { date, start, end: start + 1 + m[2].length, relative: !NUMERIC_RE.test(m[2]) };
        }
        return null;
    }

    /** A linha sem a @data e sem os colchetes dos [[links]] */
    function cleanTitle(text, found) {
        return (text.slice(0, found.start) + text.slice(found.end))
            .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => label || target)
            .replace(/\s+/g, ' ')
            .trim();
    }

    /** As datas da nota contam a partir da última edição, quando as linhas foram escritas */
    function refDate(note, today) {
        const time = Date.parse(note.updatedAt || '');
        return Number.isNaN(time) ? today : Utils.toDateKey(new Date(time));
    }

    /**
     * Tarefas com @data escritas nas notas, no formato das tarefas do TasksStorage,
     * mais noteId, noteTitle, noteTags (as #tags da nota, que valem para as tarefas dela)
     * e index (a checkbox na nota, para Markdown.toggleTask).
     * Sem urgência: a urgência só existe nas tarefas criadas em Tarefas.
     */
    function fromNotes(notes, today) {
        return notes.flatMap(note => {
            const ref = refDate(note, today);
            const noteTags = Markdown.tags(note.content);
            return Markdown.taskLines(note.content).flatMap(line => {
                const found = line.inCode ? null : findDate(line.text, ref);
                if (!found) return [];
                return [{
                    id: `${ID_PREFIX}${note.id}:${line.index}`,
                    noteId: note.id,
                    noteTitle: note.title || 'Sem título',
                    noteTags,
                    index: line.index,
                    title: cleanTitle(line.text, found) || 'Sem título',
                    date: found.date,
                    time: '',
                    location: '',
                    description: '',
                    urgency: '',
                    done: line.done,
                    createdAt: note.createdAt,
                    updatedAt: note.updatedAt,
                }];
            });
        });
    }

    /**
     * Troca @hoje, @amanhã e dias da semana das checkboxes por @DD/MM do dia certo.
     * Sem isso, "@amanhã" andaria um dia a cada vez que a nota fosse editada.
     */
    function fixDates(content, today) {
        const lines = (content || '').split('\n');
        Markdown.taskLines(content).forEach(task => {
            if (task.inCode) return;
            const line = lines[task.line];
            const found = findDate(line, today);
            if (!found || !found.relative) return;
            const [, month, day] = found.date.split('-');
            lines[task.line] = `${line.slice(0, found.start)}@${day}/${month}${line.slice(found.end)}`;
        });
        return lines.join('\n');
    }

    function isNoteTask(id) {
        return String(id).startsWith(ID_PREFIX);
    }

    /** #tags de qualquer tarefa: as do título, ou as da nota onde ela foi escrita */
    function tagsOf(task) {
        return task.noteId ? task.noteTags : Markdown.tags(task.title);
    }

    function all() {
        return fromNotes(NotesStorage.getNotes(), Utils.toDateKey(new Date()));
    }

    /**
     * Marca ou desmarca a tarefa no texto da nota. Confere antes se a linha ainda
     * é a mesma: a nota pode ter mudado (em outro aparelho) depois que a lista apareceu.
     * @param {object} task A tarefa como foi mostrada (de fromNotes)
     * @returns {boolean} false (com aviso) se a linha não está mais na nota
     */
    function setDone(task, done) {
        const today = Utils.toDateKey(new Date());
        const note = NotesStorage.getNoteById(task.noteId);
        const current = note && fromNotes([note], today).find(t => t.index === task.index);
        if (!current || current.title !== task.title) {
            Toast.show('Essa tarefa mudou na nota. Abra a nota para conferir', { type: 'error', duration: 3500 });
            return false;
        }
        if (current.done === done) return true;
        // Fixa as datas relativas antes: a edição muda a data de referência da nota
        const content = fixDates(Markdown.toggleTask(note.content, task.index), refDate(note, today));
        NotesStorage.updateNote(note.id, { content });
        window.dispatchEvent(new Event('notes-synced'));
        return true;
    }

    return { parseDateToken, findDate, fromNotes, fixDates, isNoteTask, tagsOf, all, setDone };
})();
