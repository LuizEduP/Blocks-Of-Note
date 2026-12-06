/* ============================================
   profiles-sync.js — Sincroniza perfil com Supabase
   e busca usuários para adicionar como amigos
   ============================================ */

const ProfilesSync = (() => {
    'use strict';

    const TABLE = 'profiles';

    function getSb() {
        const sb = SupabaseClient?.getClient();
        if (!sb) return null;
        return sb;
    }

    /**
     * Upsert do perfil do usuário logado na tabela profiles
     */
    async function syncMyProfile() {
        const sb = getSb();
        if (!sb) return;

        const user = Auth.getUser?.();
        if (!user || !user.sub) return;

        try {
            const { error } = await sb
                .from(TABLE)
                .upsert({
                    id: user.sub,
                    name: user.name || 'Usuário',
                    email: user.email || '',
                    picture: user.picture || '',
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'id' });

            if (error) {
                console.warn('[ProfilesSync] Erro ao sync perfil:', error);
            }
        } catch (e) {
            console.warn('[ProfilesSync] Erro:', e);
        }
    }

    /**
     * Busca usuários pelo nome (contém) ou pelo e-mail exato, para adicionar como amigo.
     * Roda na função search_profiles do banco: o texto vai como parâmetro (não entra num filtro)
     * e o e-mail dos outros nunca volta, só se ele bateu (email_match).
     * @param {string} query - nome ou email para buscar
     * @param {number} limit - limite de resultados
     * @returns {Array} lista de { id, name, picture, email_match }
     */
    async function searchUsers(query, limit = 10) {
        const sb = getSb();
        if (!sb) return [];

        const userId = Auth.getUser?.()?.sub;
        if (!userId) return [];

        try {
            const { data, error } = await sb.rpc('search_profiles', { q: query, max_results: limit });

            if (error) {
                console.warn('[ProfilesSync] Erro ao buscar:', error);
                return [];
            }

            return data || [];
        } catch (e) {
            console.warn('[ProfilesSync] Erro ao buscar:', e);
            return [];
        }
    }

    return {
        syncMyProfile,
        searchUsers,
    };
})();
