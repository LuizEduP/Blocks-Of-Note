// ============================================
// hub/focus-room.js — Focar junto
// Uma sala pelo WebSocket do servidor (focus-rooms.js): cada um foca na sua
// tarefa e grava a sua sessão pelo Focus; a sala mostra o nome, a tarefa e
// quanto falta de cada um. /hub/?sala=CODIGO é o convite e entra direto.
// ============================================

const FocusRoom = (() => {
    'use strict';

    // O mesmo nome usado no chat do Workspace (texto puro, sem JSON, como lá)
    const NAME_KEY = 'blocks-chat-username';
    const RETRIES = 3;
    const CODE_PARAM = 'sala';

    const el = {
        open: document.getElementById('room-open'),
        room: document.getElementById('room'),
        code: document.getElementById('room-code'),
        close: document.getElementById('room-close'),
        lobby: document.getElementById('room-lobby'),
        name: document.getElementById('room-name'),
        create: document.getElementById('room-create'),
        codeInput: document.getElementById('room-code-input'),
        join: document.getElementById('room-join'),
        inside: document.getElementById('room-inside'),
        members: document.getElementById('room-members'),
        copy: document.getElementById('room-copy'),
        leave: document.getElementById('room-leave'),
    };

    const state = {
        lobbyOpen: false,
        socket: null,
        code: null,       // sala em que está
        you: null,        // id que o servidor deu a esta conexão
        members: [],
        receivedAt: 0,    // quando a lista chegou: o tempo dos outros corre a partir daqui
        retries: 0,
        timer: null,
    };

    /* ---------- O que esta pessoa conta à sala ---------- */

    function myStatus() {
        const run = Focus.getRun();
        if (!run) return { state: 'idle' };
        return {
            state: run.pausedAt ? 'paused' : 'running',
            taskTitle: run.taskTitle || '',
            remainingMs: Focus.remainingMs(run, Date.now()),
        };
    }

    function savedName() {
        return localStorage.getItem(NAME_KEY) || Auth.getUser()?.name || '';
    }

    function myName() {
        return el.name.value.trim() || Auth.getUser()?.name || '';
    }

    /* ---------- Conexão ---------- */

    function send(data) {
        if (state.socket?.readyState === WebSocket.OPEN) state.socket.send(JSON.stringify(data));
    }

    /** Fecha a conexão sem que isso conte como queda */
    function closeSocket() {
        const socket = state.socket;
        state.socket = null;
        if (socket) socket.close();
    }

    /** Abre a conexão e manda `first` assim que ela abrir */
    function connect(first) {
        closeSocket();
        const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`);
        state.socket = socket;
        socket.addEventListener('open', () => send(first));
        socket.addEventListener('message', (e) => handleMessage(JSON.parse(e.data)));
        socket.addEventListener('close', () => { if (state.socket === socket) handleDrop(); });
    }

    function joinMessage(code) {
        return { type: 'focus-join', code, name: myName(), status: myStatus() };
    }

    /** A conexão caiu: dentro da sala, tenta voltar algumas vezes; fora, só avisa */
    function handleDrop() {
        state.socket = null;
        setBusy(false);
        if (!state.code) {
            Toast.show('Sem conexão com o servidor. Tente de novo em instantes', { type: 'error', duration: 4000 });
            return;
        }
        if (state.retries < RETRIES) {
            state.retries++;
            if (state.retries === 1) Toast.show('Conexão perdida. Voltando para a sala…', { type: 'info', duration: 3000 });
            const code = state.code;
            setTimeout(() => { if (state.code === code) connect(joinMessage(code)); }, 1000 * 2 ** (state.retries - 1));
            return;
        }
        exitRoom();
        Toast.show('Você saiu da sala: sem conexão com o servidor', { type: 'error', duration: 5000 });
    }

    function handleMessage(data) {
        if (data.type === 'focus-room') {
            const first = state.code !== data.code;
            state.code = data.code;
            state.you = data.you;
            state.retries = 0;
            setBusy(false);
            setMembers(data.members);
            history.replaceState(null, '', `${location.pathname}?${CODE_PARAM}=${data.code}`);
            render();
            if (first) {
                Utils.pulse(el.code);
                el.copy.focus();
            }
        } else if (data.type === 'focus-members') {
            const before = new Set(state.members.map(m => m.id));
            setMembers(data.members);
            renderMembers();
            // Pulse to confirm: quem acabou de entrar pisca na lista
            state.members.filter(m => !before.has(m.id)).forEach(m => Utils.pulse(rowOf(m.id)));
        } else if (data.type === 'focus-error') {
            setBusy(false);
            Toast.show(data.message, { type: 'error', duration: 4000 });
            if (state.code) exitRoom();
            else el.codeInput.focus();
        }
    }

    function setMembers(members) {
        state.members = Array.isArray(members) ? members : [];
        state.receivedAt = Date.now();
    }

    /* ---------- Ações ---------- */

    function setBusy(busy) {
        el.create.disabled = busy;
        el.join.disabled = busy;
    }

    function rememberName() {
        const name = el.name.value.trim();
        if (name) localStorage.setItem(NAME_KEY, name);
    }

    function create() {
        rememberName();
        setBusy(true);
        connect({ type: 'focus-create', name: myName(), status: myStatus() });
    }

    function join() {
        const code = el.codeInput.value.trim().toUpperCase();
        if (!/^[A-Z0-9]{6}$/.test(code)) {
            Toast.show('O código da sala tem 6 letras e números', { type: 'error', duration: 3000 });
            el.codeInput.focus();
            return;
        }
        rememberName();
        setBusy(true);
        connect(joinMessage(code));
    }

    /** Sai da sala (de propósito ou porque ela sumiu) e limpa o convite do endereço */
    function exitRoom() {
        send({ type: 'focus-leave' });
        closeSocket();
        clearInterval(state.timer);
        state.timer = null;
        state.code = null;
        state.you = null;
        state.members = [];
        state.lobbyOpen = false;
        history.replaceState(null, '', location.pathname);
        render();
    }

    function leave() {
        exitRoom();
        el.open.focus();
    }

    async function copyInvite() {
        const link = `${location.origin}/hub/?${CODE_PARAM}=${state.code}`;
        try {
            await navigator.clipboard.writeText(link);
            Utils.pulse(el.copy);
            Toast.show('Convite copiado. Quem abrir o link entra na sala', { type: 'success', duration: 3000 });
        } catch {
            Toast.show(`Não deu para copiar. Passe o código ${state.code}`, { type: 'info', duration: 6000 });
        }
    }

    function openLobby() {
        state.lobbyOpen = true;
        if (!el.name.value) el.name.value = savedName();
        render();
        (el.name.value ? el.create : el.name).focus();
    }

    function closeLobby() {
        state.lobbyOpen = false;
        render();
        el.open.focus();
    }

    /* ---------- Desenho ---------- */

    function remainingOf(member) {
        if (member.id === state.you) return myStatus().remainingMs ?? 0;
        if (member.state !== 'running') return member.remainingMs;
        return Math.max(0, member.remainingMs - (Date.now() - state.receivedAt));
    }

    function timeText(member) {
        if (member.state === 'idle') return 'parado';
        const clock = Focus.formatClock(remainingOf(member));
        return member.state === 'paused' ? `pausado · ${clock}` : clock;
    }

    /** Você primeiro, com o seu estado de agora (não espera o servidor devolver) */
    function ordered() {
        const you = state.members.find(m => m.id === state.you);
        const others = state.members.filter(m => m.id !== state.you);
        return you ? [{ ...you, ...myStatus() }, ...others] : others;
    }

    function rowOf(id) {
        return [...el.members.children].find(li => li.dataset.id === id) || null;
    }

    function renderMembers() {
        el.members.innerHTML = ordered().map(m => `
            <li class="room-member is-${m.state}${m.id === state.you ? ' is-you' : ''}" data-id="${Utils.escapeHtml(m.id)}">
                <span class="room-dot" aria-hidden="true"></span>
                <span class="room-member-name">${Utils.escapeHtml(m.name)}${m.id === state.you ? ' <span class="room-you">(você)</span>' : ''}</span>
                <span class="room-member-task">${Utils.escapeHtml(m.state === 'idle' ? 'Esperando para focar' : (m.taskTitle || 'Foco livre'))}</span>
                <span class="room-member-time ui-mono">${timeText(m)}</span>
            </li>`).join('');
    }

    /** A cada segundo só os relógios mudam */
    function tick() {
        ordered().forEach(m => {
            const time = rowOf(m.id)?.querySelector('.room-member-time');
            if (time) time.textContent = timeText(m);
        });
    }

    function render() {
        const inRoom = Boolean(state.code);
        const visible = inRoom || state.lobbyOpen;
        const wasHidden = el.room.hidden;
        el.room.hidden = !visible;
        el.open.hidden = visible;
        el.open.setAttribute('aria-expanded', String(visible));
        el.lobby.hidden = inRoom;
        el.inside.hidden = !inRoom;
        el.close.hidden = inRoom;
        el.code.hidden = !inRoom;
        el.code.textContent = state.code || '';
        // Reveal with masks: o cartão se abre de cima para baixo
        if (visible && wasHidden) {
            el.room.classList.remove('ui-reveal');
            void el.room.offsetWidth;
            el.room.classList.add('ui-reveal');
        }
        if (inRoom) {
            renderMembers();
            if (!state.timer) state.timer = setInterval(tick, 1000);
        }
    }

    function init() {
        el.open.addEventListener('click', openLobby);
        el.close.addEventListener('click', closeLobby);
        el.create.addEventListener('click', create);
        el.lobby.addEventListener('submit', (e) => { e.preventDefault(); join(); });
        el.copy.addEventListener('click', copyInvite);
        el.leave.addEventListener('click', leave);
        el.codeInput.addEventListener('input', () => { el.codeInput.value = el.codeInput.value.toUpperCase(); });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && state.lobbyOpen && !state.code && el.room.contains(document.activeElement)) closeLobby();
        });
        // Começou, pausou ou encerrou o foco: a sala fica sabendo
        window.addEventListener('focus-changed', () => {
            if (!state.code) return;
            send({ type: 'focus-status', status: myStatus() });
            renderMembers();
        });
        window.addEventListener('beforeunload', () => send({ type: 'focus-leave' }));

        // Convite: entra direto se já sabemos o nome; senão pede o nome com o código preenchido
        const code = new URLSearchParams(location.search).get(CODE_PARAM);
        if (code) {
            el.codeInput.value = code.toUpperCase();
            el.name.value = savedName();
            if (el.name.value) {
                state.lobbyOpen = true;
                render();
                join();
            } else {
                openLobby();
            }
        }
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', () => FocusRoom.init());
