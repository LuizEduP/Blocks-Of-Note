/* ============================================
   task-board.js — O quadro das Tarefas: uma coluna por urgência (I a IV)
   Só entram as pendentes; arrastar de uma coluna para outra troca a urgência.
   Funções puras, testadas em tests/task-board.test.js
   ============================================ */

const TaskBoard = (() => {
    'use strict';

    const COLUMNS = ['low', 'medium', 'high', 'extra'];

    /** Com data primeiro (a mais perto antes), depois as sem data, das mais novas às mais antigas */
    function byDate(a, b) {
        if (a.date && b.date && a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.date && !b.date) return -1;
        if (!a.date && b.date) return 1;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    }

    /**
     * As tarefas pendentes em colunas.
     * Urgência desconhecida vai para a média, como no cartão.
     * @returns {{ low: Array, medium: Array, high: Array, extra: Array }}
     */
    function columns(tasks) {
        const board = Object.fromEntries(COLUMNS.map(c => [c, []]));
        tasks.filter(t => !t.done).forEach(t => board[COLUMNS.includes(t.urgency) ? t.urgency : 'medium'].push(t));
        COLUMNS.forEach(c => board[c].sort(byDate));
        return board;
    }

    /** Só as tarefas da página mudam de coluna: a da nota tem a urgência escrita na nota */
    function canMove(task, urgency) {
        return Boolean(task) && !task.noteId && !task.done && COLUMNS.includes(urgency) && task.urgency !== urgency;
    }

    return { COLUMNS, columns, canMove };
})();
