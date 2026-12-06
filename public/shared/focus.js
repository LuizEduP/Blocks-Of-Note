/* ============================================
   focus.js — Timer de foco
   Conta pelo relógio (início e pausas gravados), não por um contador em memória:
   a sessão continua certa ao trocar de página, recarregar ou abrir outra aba.
   Sessões terminadas ficam em commentarium_focus_sessions, sincronizam com a
   tabela focus_sessions (sync.js) e alimentam o Hub. O foco em andamento fica
   só neste aparelho. Fora do Hub, um selo na navbar mostra o tempo que falta.
   Funções puras e o registro das sessões são testados em tests/focus.test.js
   ============================================ */

const Focus = (() => {
    'use strict';

    const RUN_KEY = 'commentarium_focus_run';
    const SESSIONS_KEY = 'commentarium_focus_sessions';
    const DURATIONS = [25, 50];
    const MAX_MINUTES = 180;
    // Encerrar antes de 1 minuto não conta como sessão
    const MIN_RECORD_MS = 60000;
    // Sessões de mais de um ano saem do armazenamento (o Hub mostra no máximo o mês)
    const KEEP_MS = 366 * 86400000;

    /* ---------- Puras ---------- */

    /** Tempo já focado: do início até agora (ou até a pausa), descontando as pausas */
    function elapsedMs(run, now) {
        const until = run.pausedAt ?? now;
        return Math.max(0, until - run.startedAt - run.pausedMs);
    }

    function remainingMs(run, now) {
        return Math.max(0, run.minutes * 60000 - elapsedMs(run, now));
    }

    /** 1500000 → "25:00" (arredonda para cima: 0,4 s restantes ainda mostram 00:01) */
    function formatClock(ms) {
        const total = Math.ceil(ms / 1000);
        return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    }

    /** Minutos focados num dia; com taskId, só os daquela tarefa */
    function minutesOn(sessions, dateKey, taskId) {
        return sessions
            .filter(s => s.date === dateKey && (taskId === undefined || s.taskId === taskId))
            .reduce((sum, s) => sum + s.minutes, 0);
    }

    /* ---------- Estado gravado ---------- */

    // Sessões não mudam depois de gravadas: updatedAt é o fim da sessão.
    // O evento é o mesmo das mudanças locais, então Hub e selo se atualizam sozinhos
    const sessionsSync = SyncEngine.create({
        table: 'focus_sessions',
        localKey: SESSIONS_KEY,
        eventName: 'focus-changed',
        toRecord: (s, userId) => ({
            id: s.id,
            user_id: userId,
            date: s.date,
            minutes: s.minutes,
            task_id: s.taskId,
            task_title: s.taskTitle || '',
            ended_at: new Date(s.endedAt).toISOString(),
            updated_at: s.updatedAt || new Date(s.endedAt).toISOString(),
        }),
        fromRecord: (row) => ({
            id: row.id,
            date: row.date,
            minutes: row.minutes,
            taskId: row.task_id,
            taskTitle: row.task_title || '',
            endedAt: Date.parse(row.ended_at),
            updatedAt: row.updated_at,
        }),
    });

    /** Id único entre aparelhos e contas (é a chave da tabela) */
    function newId() {
        return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function getRun() {
        return Storage.safeGet(RUN_KEY, null);
    }

    function getSessions() {
        return sessionsSync.readLocal();
    }

    /** Avisa a página (e o selo) que o foco mudou */
    function changed() {
        window.dispatchEvent(new CustomEvent('focus-changed'));
    }

    /**
     * Começa um foco. Só um por vez.
     * @returns {boolean} false se já havia um foco em andamento
     */
    function start({ minutes, taskId = null, taskTitle = '' }) {
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) {
            throw new RangeError(`Duração de foco inválida: ${minutes}`);
        }
        if (getRun()) return false;
        const now = Date.now();
        Storage.safeSet(RUN_KEY, { id: newId(), startedAt: now, minutes, taskId, taskTitle, pausedAt: null, pausedMs: 0 });
        changed();
        return true;
    }

    function pause() {
        const run = getRun();
        if (!run || run.pausedAt) return;
        Storage.safeSet(RUN_KEY, { ...run, pausedAt: Date.now() });
        changed();
    }

    function resume() {
        const run = getRun();
        if (!run || !run.pausedAt) return;
        Storage.safeSet(RUN_KEY, { ...run, pausedMs: run.pausedMs + (Date.now() - run.pausedAt), pausedAt: null });
        changed();
    }

    /** Grava a sessão. O id evita gravar duas vezes quando duas abas terminam o mesmo foco */
    function record(run, ms) {
        const now = Date.now();
        const sessions = getSessions();
        if (sessions.some(s => s.id === run.id)) return;
        sessions.push({
            id: run.id,
            date: Utils.toDateKey(new Date(run.startedAt)),
            minutes: Math.round(ms / 60000),
            taskId: run.taskId,
            taskTitle: run.taskTitle,
            endedAt: now,
            updatedAt: new Date(now).toISOString(),
        });
        // As antigas saem também do servidor; senão a próxima sincronização as traria de volta
        const old = sessions.filter(s => now - s.endedAt >= KEEP_MS);
        old.forEach(s => sessionsSync.markDeleted(s.id));
        sessionsSync.writeLocal(sessions.filter(s => now - s.endedAt < KEEP_MS));
        sessionsSync.schedule();
    }

    /**
     * Encerra antes do fim e grava o que já foi focado.
     * @returns {number} minutos gravados (0 se não passou de 1 minuto)
     */
    function stop() {
        const run = getRun();
        if (!run) return 0;
        const ms = elapsedMs(run, Date.now());
        Storage.safeRemove(RUN_KEY);
        const minutes = ms >= MIN_RECORD_MS ? Math.round(ms / 60000) : 0;
        if (minutes) record(run, ms);
        changed();
        return minutes;
    }

    /** O tempo acabou: grava a sessão inteira e avisa com som, aviso e título da aba */
    function complete(run) {
        Storage.safeRemove(RUN_KEY);
        record(run, run.minutes * 60000);
        changed();
        chime();
        Toast.show(run.taskTitle ? `Foco concluído: ${run.minutes} min em ${run.taskTitle}` : `Foco concluído: ${run.minutes} min`, { type: 'success', duration: 6000 });
        if (document.hidden) titleNote = 'Foco concluído';
    }

    /* ---------- Som ---------- */

    /**
     * Dois toques curtos e baixos, gerados na hora (sem arquivo de áudio).
     * Sem um clique antes na página, o navegador deixa o som mudo; o aviso e o título da aba continuam.
     */
    function chime() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        [[660, 0], [880, 0.22]].forEach(([freq, delay]) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t = ctx.currentTime + delay;
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.55);
        });
        setTimeout(() => ctx.close(), 1000);
    }

    /* ---------- Título da aba e selo na navbar ---------- */

    let baseTitle = '';
    let titleNote = '';   // "Foco concluído" enquanto a aba está escondida
    let pill = null;

    /** O selo só existe fora do Hub: lá o próprio mostrador mostra o foco */
    function addPill() {
        const bar = document.querySelector('.navbar-right');
        if (!bar || document.querySelector('[data-focus-host]')) return;
        pill = document.createElement('a');
        pill.className = 'focus-pill';
        pill.href = '/hub/';
        pill.hidden = true;
        pill.innerHTML = '<span class="focus-pill-dot" aria-hidden="true"></span><span class="focus-pill-time ui-mono"></span>';
        bar.prepend(pill);
    }

    function paint() {
        const run = getRun();
        const clock = run ? formatClock(remainingMs(run, Date.now())) : '';
        const label = run ? `${clock}${run.pausedAt ? ' (pausado)' : ''}` : titleNote;
        document.title = label ? `${label} · ${baseTitle}` : baseTitle;

        if (!pill) return;
        pill.hidden = !run;
        if (!run) return;
        pill.querySelector('.focus-pill-time').textContent = clock;
        pill.classList.toggle('is-paused', Boolean(run.pausedAt));
        pill.setAttribute('aria-label', `Foco${run.taskTitle ? ` em ${run.taskTitle}` : ''}: faltam ${clock}${run.pausedAt ? ', pausado' : ''}. Abrir no Hub`);
    }

    function tick() {
        const run = getRun();
        if (run && !run.pausedAt && remainingMs(run, Date.now()) === 0) complete(run);
        paint();
    }

    function init() {
        baseTitle = document.title;
        addPill();
        tick();
        setInterval(tick, 1000);
        window.addEventListener('focus-changed', paint);
        // Outra aba começou, pausou ou encerrou
        window.addEventListener('storage', (e) => {
            if (e.key === RUN_KEY || e.key === SESSIONS_KEY) changed();
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && titleNote) { titleNote = ''; paint(); }
        });
        sessionsSync.start();
    }

    return {
        DURATIONS,
        elapsedMs,
        remainingMs,
        formatClock,
        minutesOn,
        getRun,
        getSessions,
        start,
        pause,
        resume,
        stop,
        init,
    };
})();

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', Focus.init);
}
