/* ============================================
   chat-storage-supabase.js — Chat em Tempo Real
   Mensagens diretas + imagens via Supabase
   ============================================ */

const ChatStorage = (() => {
    'use strict';

    const TABLE = 'direct_messages';
    const MAX_MSG_LENGTH = 2000;
    const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2MB, o mesmo limite do bucket

    // Imagens ficam no Storage (bucket privado); a mensagem guarda só "image:<caminho>".
    // Antes iam como data URL no texto e o corte em 2.000 caracteres quebrava a imagem.
    const IMAGE_BUCKET = 'chat-images';
    const IMAGE_PREFIX = 'image:';
    const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
    // <id de quem enviou>/<id de quem recebe>/<arquivo>: as políticas do bucket leem as duas pastas
    const IMAGE_PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-z-]+\.(png|jpg|webp|gif)$/i;
    const SIGNED_URL_SECONDS = 3600;
    const _signedUrls = new Map(); // caminho → { url, until }

    let _channel = null;
    let _listeners = [];
    let _globalSubscribed = false;

    // ─── Helpers ───

    function getSb() {
        const sb = SupabaseClient?.getClient();
        if (!sb) {
            console.warn('[ChatStorage] Supabase não disponível');
            return null;
        }
        return sb;
    }

    function getUserId() {
        const user = Auth.getUser?.();
        return user?.sub || null;
    }

    function getUserName() {
        const user = Auth.getUser?.();
        return user?.name || 'Anônimo';
    }

    function isValidUUID(str) {
        return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
    }

    // ─── Global Realtime Subscription (receives ALL DMs, filters client-side) ───

    function ensureGlobalSubscription() {
        if (_globalSubscribed) return;
        _globalSubscribed = true;

        const sb = getSb();
        if (!sb) return;

        const userId = getUserId();
        if (!userId) return;

        console.log('[ChatStorage] Inscrevendo para mensagens em tempo real...');

        _channel = sb
            .channel('direct-messages-global')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: TABLE },
                (payload) => {
                    const msg = payload.new;
                    // Skip own messages (they're handled optimistically)
                    if (msg.sender_id === userId) return;
                    // Notify if this message is for us
                    if (msg.recipient_id === userId) {
                        console.log('[ChatStorage] Nova mensagem recebida de:', msg.sender_name);
                        _listeners.forEach(fn => {
                            try { fn(msg); } catch (e) { console.warn(e); }
                        });
                    }
                }
            )
            .subscribe((status) => {
                console.log('[ChatStorage] Subscription status:', status);
            });
    }

    function addListener(fn) {
        _listeners.push(fn);
    }

    function removeListener(fn) {
        _listeners = _listeners.filter(f => f !== fn);
    }

    function unsubscribe() {
        const sb = getSb();
        if (_channel && sb) {
            sb.removeChannel(_channel).catch(() => {});
            _channel = null;
        }
        _listeners = [];
        _globalSubscribed = false;
    }

    // ─── Friend ID Resolution ───

    async function resolveFriendId(friendNameOrEmail) {
        const friends = Friends.getFriends?.() || [];
        const localFriend = friends.find(f =>
            f.name?.toLowerCase() === friendNameOrEmail?.toLowerCase() ||
            f.email?.toLowerCase() === friendNameOrEmail?.toLowerCase()
        );
        if (localFriend && isValidUUID(localFriend.id)) {
            return localFriend.id;
        }

        try {
            if (typeof ProfilesSync?.searchUsers === 'function') {
                const results = await ProfilesSync.searchUsers(friendNameOrEmail, 5);
                let match = results.find(r =>
                    r.name?.toLowerCase() === friendNameOrEmail?.toLowerCase() || r.email_match
                );
                if (match && match.id) return match.id;
            }
        } catch (e) {
            console.warn('[ChatStorage] Erro ao buscar amigo:', e);
        }

        return localFriend?.id || null;
    }

    // ─── Send Messages ───

    /** Id (UUID) de quem recebe; aceita o amigo salvo só com o nome */
    async function resolveRecipient(recipientId, recipientName, senderId) {
        let resolvedId = recipientId;
        if (!isValidUUID(recipientId)) {
            const realId = await resolveFriendId(recipientName);
            if (realId) {
                resolvedId = realId;
            } else {
                throw new Error(`Amigo "${recipientName}" não encontrado. Peça para ele fazer login primeiro.`);
            }
        }

        if (resolvedId === senderId) {
            throw new Error('Você não pode enviar mensagem para si mesmo');
        }
        return resolvedId;
    }

    async function sendMessage(recipientId, recipientName, content) {
        const sb = getSb();
        if (!sb) throw new Error('Chat indisponível');

        const senderId = getUserId();
        const senderName = getUserName();
        if (!senderId) throw new Error('Faça login para enviar mensagens');

        const resolvedId = await resolveRecipient(recipientId, recipientName, senderId);

        const trimmed = (content || '').trim().substring(0, MAX_MSG_LENGTH);
        if (!trimmed) throw new Error('Mensagem vazia');

        const { data, error } = await sb
            .from(TABLE)
            .insert({
                sender_id: senderId,
                sender_name: senderName,
                recipient_id: resolvedId,
                recipient_name: recipientName,
                content: trimmed,
            })
            .select()
            .single();

        if (error) {
            console.error('[ChatStorage] Erro ao enviar:', error);
            throw error;
        }

        return data;
    }

    // ─── Images ───

    /** Caminho da imagem guardado na mensagem, ou null se ela não é uma imagem */
    function imagePath(content) {
        if (typeof content !== 'string' || !content.startsWith(IMAGE_PREFIX)) return null;
        const path = content.slice(IMAGE_PREFIX.length);
        return IMAGE_PATH_RE.test(path) ? path : null;
    }

    /** Sobe a imagem para o Storage e manda a mensagem que aponta para ela */
    async function sendImage(recipientId, recipientName, file) {
        const ext = IMAGE_TYPES[file?.type];
        if (!ext) throw new Error('Envie uma imagem PNG, JPG, WebP ou GIF');
        if (file.size > MAX_IMAGE_SIZE) throw new Error('Imagem muito grande (máx 2MB)');

        const sb = getSb();
        if (!sb) throw new Error('Chat indisponível');
        const senderId = getUserId();
        if (!senderId) throw new Error('Faça login para enviar imagens');

        const resolvedId = await resolveRecipient(recipientId, recipientName, senderId);
        if (!isValidUUID(resolvedId)) {
            throw new Error(`Amigo "${recipientName}" não encontrado. Peça para ele fazer login primeiro.`);
        }

        const path = `${senderId}/${resolvedId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await sb.storage
            .from(IMAGE_BUCKET)
            .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) {
            console.error('[ChatStorage] Erro ao subir imagem:', uploadError);
            throw new Error('Não foi possível enviar a imagem');
        }

        try {
            return await sendMessage(resolvedId, recipientName, IMAGE_PREFIX + path);
        } catch (e) {
            // A mensagem não saiu: a imagem ficaria no bucket sem ninguém apontar para ela
            const { error: removeError } = await sb.storage.from(IMAGE_BUCKET).remove([path]);
            if (removeError) console.error('[ChatStorage] Imagem órfã no bucket:', path, removeError);
            throw e;
        }
    }

    /** Link assinado da imagem (o bucket é privado); renovado antes de expirar */
    async function imageUrl(path) {
        const cached = _signedUrls.get(path);
        if (cached && cached.until > Date.now()) return cached.url;

        const sb = getSb();
        if (!sb) throw new Error('Chat indisponível');
        const { data, error } = await sb.storage.from(IMAGE_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
        if (error) throw error;

        _signedUrls.set(path, { url: data.signedUrl, until: Date.now() + (SIGNED_URL_SECONDS - 300) * 1000 });
        return data.signedUrl;
    }

    /** Preenche as <img data-chat-image="caminho"> de um container com o link de cada imagem */
    function fillImages(container) {
        container.querySelectorAll('img[data-chat-image]').forEach(img => {
            imageUrl(img.dataset.chatImage)
                .then(url => { img.src = url; })
                .catch(e => {
                    console.error('[ChatStorage] Erro ao abrir imagem:', e);
                    img.alt = 'Imagem indisponível';
                });
        });
    }

    // ─── Load Messages ───

    async function getMessages(friendId, limit = 50) {
        const sb = getSb();
        if (!sb) return [];

        const userId = getUserId();
        if (!userId) return [];

        const { data, error } = await sb
            .from(TABLE)
            .select('*')
            .or(`and(sender_id.eq.${userId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${userId})`)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) {
            console.error('[ChatStorage] Erro ao carregar:', error);
            return [];
        }

        return (data || []).reverse();
    }

    // ─── Friend helpers ───

    function getFriendId(friendName) {
        const friends = Friends.getFriends?.() || [];
        const friend = friends.find(f =>
            f.name?.toLowerCase() === friendName?.toLowerCase()
        );
        return friend?.id || null;
    }

    return {
        sendMessage,
        sendImage,
        imagePath,
        fillImages,
        getMessages,
        addListener,
        removeListener,
        ensureGlobalSubscription,
        unsubscribe,
        getFriendId,
        getUserId,
        getUserName,
    };
})();
