// ============================================
// chat/app.js — Chat em Tempo Real
// Mensagens e imagens via Supabase entre amigos
// ============================================

const ChatPage = (() => {
    'use strict';

    const MAX_MSGS = 50;

    let _currentFriend = null; // { name, id }
    let _messages = [];

    // ==========================================
    // DATA
    // ==========================================

    async function loadMessages(friendId) {
        if (!friendId) return [];
        try {
            const msgs = await ChatStorage.getMessages(friendId, MAX_MSGS);
            _messages = msgs;
            return msgs;
        } catch (e) {
            console.error('[ChatPage] Erro ao carregar:', e);
            return [];
        }
    }

    async function sendMessage(text) {
        if (!_currentFriend || !_currentFriend.id) return;

        const optId = 'opt-' + Date.now();
        const optimistic = {
            id: optId,
            sender_id: ChatStorage.getUserId(),
            sender_name: ChatStorage.getUserName(),
            recipient_id: _currentFriend.id,
            recipient_name: _currentFriend.name,
            content: text,
            created_at: new Date().toISOString(),
        };
        _messages.push(optimistic);
        renderMessages();
        scrollMessages();

        try {
            const msg = await ChatStorage.sendMessage(_currentFriend.id, _currentFriend.name, text);
            const idx = _messages.findIndex(m => m.id === optId);
            if (idx >= 0) { _messages[idx] = msg; renderMessages(); scrollMessages(); }
        } catch (e) {
            _messages = _messages.filter(m => m.id !== optId);
            renderMessages();
            Toast.show(e.message || 'Erro ao enviar', { type: 'error', duration: 3000 });
        }
    }

    async function sendImage(file) {
        if (!_currentFriend || !_currentFriend.id) return;

        try {
            // Tipo e tamanho são conferidos no ChatStorage, que devolve a mensagem já gravada
            const msg = await ChatStorage.sendImage(_currentFriend.id, _currentFriend.name, file);
            _messages.push(msg);
            renderMessages();
            scrollMessages();
        } catch (e) {
            console.error('[ChatPage] Erro ao enviar imagem:', e);
            Toast.show(e.message || 'Erro ao enviar imagem', { type: 'error', duration: 3000 });
        }
    }

    function onRealtimeMessage(msg) {
        if (!_currentFriend || !_currentFriend.id) return;
        const uid = ChatStorage.getUserId();
        const fid = _currentFriend.id;
        if (!((msg.sender_id === uid && msg.recipient_id === fid) ||
              (msg.sender_id === fid && msg.recipient_id === uid))) return;
        if (_messages.some(m => m.id === msg.id)) return;
        _messages.push(msg);
        renderMessages();
        scrollMessages();
    }

    // ==========================================
    // UI — Friends Sidebar
    // ==========================================

    /** Cada amigo tem sempre a mesma cor de giz no avatar (mesma regra do Workspace) */
    function chalkClass(key) {
        let hash = 0;
        for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
        return 'chalk-' + (Math.abs(hash) % 4);
    }

    function renderFriendsList() {
        const list = document.getElementById('chat-friends-list');
        if (!list) return;
        const friends = Friends.getFriends?.() || [];
        const count = document.getElementById('chat-friends-count');
        if (count) count.textContent = friends.length ? String(friends.length) : '';

        if (friends.length === 0) {
            list.innerHTML = `<div class="chat-friends-empty">
                <p class="chat-friends-empty-title">Nenhum amigo ainda</p>
                <p class="chat-friends-empty-desc">Entre com o Google e adicione amigos pelo menu do seu perfil, no canto superior direito</p>
            </div>`;
            return;
        }

        list.innerHTML = friends.map(f => `
            <button class="chat-friend-item ${_currentFriend && _currentFriend.id === f.id ? 'active' : ''}"
                    role="listitem" data-id="${escHtml(f.id)}" data-name="${escHtml(f.name)}">
                <span class="chat-avatar ${chalkClass(String(f.id))}" aria-hidden="true">${escHtml(f.name.charAt(0).toUpperCase())}</span>
                <div class="chat-friend-info">
                    <span class="chat-friend-name">${escHtml(f.name)}</span>
                    <span class="chat-friend-email">${escHtml(f.email || '')}</span>
                </div>
            </button>
        `).join('');

        list.querySelectorAll('.chat-friend-item').forEach(btn => {
            btn.addEventListener('click', () => selectFriend(btn.dataset.id, btn.dataset.name));
        });
    }

    async function selectFriend(id, name) {
        _currentFriend = { id, name };
        _messages = [];
        // No celular a lista some e a conversa ocupa a tela
        document.getElementById('chat-layout').classList.add('is-chatting');
        document.getElementById('chat-main-empty').style.display = 'none';
        document.getElementById('chat-main-active').style.display = 'flex';
        document.getElementById('chat-main-friend-name').textContent = name;
        const avatar = document.getElementById('chat-main-avatar');
        avatar.className = 'chat-avatar ' + chalkClass(String(id));
        avatar.textContent = (name || '?').charAt(0).toUpperCase();
        document.getElementById('chat-main-messages').innerHTML = '<div class="chat-loading">Carregando mensagens</div>';

        renderFriendsList();
        await loadMessages(id);
        renderMessages();
        scrollMessages();
        document.getElementById('chat-main-input').focus();
    }

    function goBack() {
        _currentFriend = null;
        _messages = [];
        document.getElementById('chat-layout').classList.remove('is-chatting');
        document.getElementById('chat-main-empty').style.display = 'flex';
        document.getElementById('chat-main-active').style.display = 'none';
        renderFriendsList();
    }

    // ==========================================
    // UI — Messages
    // ==========================================

    function renderMessages() {
        const container = document.getElementById('chat-main-messages');
        if (!container) return;

        const userId = ChatStorage.getUserId();

        if (_messages.length === 0) {
            container.innerHTML = '<div class="chat-thread-empty">Nenhuma mensagem ainda. Diga oi</div>';
            return;
        }

        container.innerHTML = _messages.map(msg => {
            const isMine = msg.sender_id === userId;
            const time = formatTime(msg.created_at);
            const sender = isMine ? 'Você' : (msg.sender_name || 'Amigo');
            const imagePath = ChatStorage.imagePath(msg.content);
            // Imagens antigas iam como data URL no próprio texto
            const isLegacyImage = !imagePath && msg.content && msg.content.startsWith('data:image;');

            return `
                <div class="chat-msg ${isMine ? 'chat-msg-mine' : 'chat-msg-theirs'}">
                    <div class="chat-msg-sender">${escHtml(sender)}</div>
                    ${imagePath
                        ? `<img class="chat-msg-image" data-chat-image="${escHtml(imagePath)}" alt="Imagem" onclick="this.classList.toggle('expanded')">`
                        : isLegacyImage
                        ? `<img class="chat-msg-image" src="${escHtml(msg.content.replace('data:image;', ''))}" alt="Imagem" loading="lazy" onclick="this.classList.toggle('expanded')">`
                        : `<div class="chat-msg-text">${escHtml(msg.content)}</div>`}
                    <div class="chat-msg-time">${time}</div>
                </div>
            `;
        }).join('');

        ChatStorage.fillImages(container);
        container.scrollTop = container.scrollHeight;
    }

    function scrollMessages() {
        const container = document.getElementById('chat-main-messages');
        if (container) container.scrollTop = container.scrollHeight;
    }

    function handleSend(text) {
        if (!_currentFriend || !_currentFriend.id) return;
        if (!text.trim()) return;
        sendMessage(text.trim());
    }

    // ==========================================
    // UTILS
    // ==========================================

    function formatTime(isoString) {
        try {
            const d = new Date(isoString);
            const hoje = new Date();
            const isHoje = d.toDateString() === hoje.toDateString();
            const horas = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            if (isHoje) return horas;
            return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + horas;
        } catch (e) { return '--:--'; }
    }

    // Também escapa aspas: nomes e ids vão para atributos data-*
    function escHtml(text) {
        const div = document.createElement('div');
        div.textContent = text || '';
        return div.innerHTML.replace(/"/g, '&quot;');
    }

    // ==========================================
    // BIND EVENTS
    // ==========================================

    function bindEvents() {
        const input = document.getElementById('chat-main-input');
        const sendBtn = document.getElementById('chat-main-send');
        const backBtn = document.getElementById('chat-main-back');
        const attachBtn = document.getElementById('chat-main-attach');
        const imageInput = document.getElementById('chat-main-image-input');

        sendBtn.addEventListener('click', () => {
            handleSend(input.value);
            input.value = '';
            input.focus();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSend(input.value);
                input.value = '';
            }
        });

        backBtn.addEventListener('click', goBack);

        attachBtn.addEventListener('click', () => imageInput.click());
        imageInput.addEventListener('change', () => {
            const file = imageInput.files[0];
            if (file) { sendImage(file); imageInput.value = ''; }
        });

        // Refresh friends list when friends change
        Friends.onChange(() => renderFriendsList());
    }

    // ==========================================
    // INIT
    // ==========================================

    function init() {
        bindEvents();
        renderFriendsList();
        ChatStorage.ensureGlobalSubscription();
        ChatStorage.addListener(onRealtimeMessage);
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', () => ChatPage.init());
