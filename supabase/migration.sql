-- ============================================
-- Blocks of Note — Database Migration
-- Execute this SQL in Supabase SQL Editor
--
-- Pode rodar de novo sem erro, num banco novo ou num que já existe:
-- tabelas só são criadas se faltarem, e políticas, gatilhos e funções
-- são recriados (o Postgres não tem CREATE POLICY IF NOT EXISTS).
-- ============================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==================== NOTES ====================

CREATE TABLE IF NOT EXISTS notes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT DEFAULT '',
    content TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own notes" ON notes;
CREATE POLICY "Users can manage their own notes"
    ON notes FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id);
CREATE INDEX IF NOT EXISTS idx_notes_updated_at ON notes(updated_at DESC);

-- ==================== TASKS ====================

CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    urgency TEXT DEFAULT 'medium' CHECK (urgency IN ('low','medium','high','extra')),
    date DATE,
    time TIME,
    location TEXT DEFAULT '',
    description TEXT DEFAULT '',
    done BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own tasks" ON tasks;
CREATE POLICY "Users can manage their own tasks"
    ON tasks FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_done ON tasks(done);
CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);

-- Bancos criados antes desta versão: user_id passa a ser obrigatório.
-- Linha sem dono não aparece para ninguém (a política compara com auth.uid()),
-- então, se houver alguma, só avisa em vez de parar o script.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM notes WHERE user_id IS NULL) THEN
        RAISE NOTICE 'notes tem linhas sem user_id: apague-as e rode o script de novo para tornar a coluna obrigatória';
    ELSE
        ALTER TABLE notes ALTER COLUMN user_id SET NOT NULL;
    END IF;

    IF EXISTS (SELECT 1 FROM tasks WHERE user_id IS NULL) THEN
        RAISE NOTICE 'tasks tem linhas sem user_id: apague-as e rode o script de novo para tornar a coluna obrigatória';
    ELSE
        ALTER TABLE tasks ALTER COLUMN user_id SET NOT NULL;
    END IF;
END $$;

-- ==================== WORKSPACES ====================

CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    title TEXT DEFAULT 'Sem título',
    doc_content TEXT DEFAULT '',
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;

-- Anyone can read workspaces (to join by code)
DROP POLICY IF EXISTS "Anyone can read workspaces" ON workspaces;
CREATE POLICY "Anyone can read workspaces"
    ON workspaces FOR SELECT
    USING (true);

-- Authenticated users can create workspaces
DROP POLICY IF EXISTS "Authenticated users can create workspaces" ON workspaces;
CREATE POLICY "Authenticated users can create workspaces"
    ON workspaces FOR INSERT
    WITH CHECK (auth.role() = 'authenticated');

-- Only creator can update/delete
DROP POLICY IF EXISTS "Creator can update workspace" ON workspaces;
CREATE POLICY "Creator can update workspace"
    ON workspaces FOR UPDATE
    USING (auth.uid() = created_by);

DROP POLICY IF EXISTS "Creator can delete workspace" ON workspaces;
CREATE POLICY "Creator can delete workspace"
    ON workspaces FOR DELETE
    USING (auth.uid() = created_by);

-- ==================== WORKSPACE MESSAGES ====================

CREATE TABLE IF NOT EXISTS workspace_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
    user_name TEXT DEFAULT 'Anônimo',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE workspace_messages ENABLE ROW LEVEL SECURITY;

-- Sem política para o público: o chat das salas passa pelo servidor, que grava
-- com a chave service_role (ela ignora a RLS). Antes qualquer um, até sem login,
-- podia ler e gravar aqui direto.
DROP POLICY IF EXISTS "Anyone can read messages" ON workspace_messages;
DROP POLICY IF EXISTS "Anyone can insert messages" ON workspace_messages;

CREATE INDEX IF NOT EXISTS idx_ws_messages_workspace ON workspace_messages(workspace_id, created_at ASC);

-- ==================== updated_at ====================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- notes e tasks não têm gatilho: o aparelho manda o updated_at da edição e o
-- sync.js decide por ele qual versão vence. Com now() no gatilho, venceria quem
-- sincronizou por último, não quem editou por último.
DROP TRIGGER IF EXISTS notes_updated_at ON notes;
DROP TRIGGER IF EXISTS tasks_updated_at ON tasks;

CREATE OR REPLACE TRIGGER workspaces_updated_at BEFORE UPDATE ON workspaces
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ==================== DIRECT MESSAGES ====================

CREATE TABLE IF NOT EXISTS direct_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    sender_name TEXT NOT NULL DEFAULT 'Anônimo',
    recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    recipient_name TEXT NOT NULL DEFAULT 'Anônimo',
    -- Texto, ou "image:<caminho no bucket chat-images>" para imagem
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

-- Usuários podem ver mensagens onde são sender ou recipient
DROP POLICY IF EXISTS "Users can see their own messages" ON direct_messages;
CREATE POLICY "Users can see their own messages"
    ON direct_messages FOR SELECT
    USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- Usuários autenticados podem enviar mensagens
DROP POLICY IF EXISTS "Users can send messages" ON direct_messages;
CREATE POLICY "Users can send messages"
    ON direct_messages FOR INSERT
    WITH CHECK (auth.uid() = sender_id);

CREATE INDEX IF NOT EXISTS idx_dm_participants ON direct_messages(sender_id, recipient_id);
CREATE INDEX IF NOT EXISTS idx_dm_created_at ON direct_messages(created_at DESC);

-- ==================== IMAGENS DO CHAT (Storage) ====================
-- Bucket privado. Caminho: <id de quem enviou>/<id de quem recebe>/<arquivo>.
-- A página pede um link assinado para mostrar a imagem.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chat-images', 'chat-images', false, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Quem envia só grava na própria pasta
DROP POLICY IF EXISTS "Chat images: sender uploads" ON storage.objects;
CREATE POLICY "Chat images: sender uploads"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'chat-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Quem enviou e quem recebeu podem ver
DROP POLICY IF EXISTS "Chat images: sender and recipient read" ON storage.objects;
CREATE POLICY "Chat images: sender and recipient read"
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'chat-images'
        AND auth.uid()::text IN ((storage.foldername(name))[1], (storage.foldername(name))[2])
    );

-- Quem enviou pode apagar (a página apaga a imagem se a mensagem não sair)
DROP POLICY IF EXISTS "Chat images: sender deletes" ON storage.objects;
CREATE POLICY "Chat images: sender deletes"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'chat-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ==================== PROFILES (para busca de amigos) ====================

CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    picture TEXT DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Cada um lê só o próprio perfil. Antes qualquer pessoa logada lia todos,
-- e-mail incluído; a busca de amigos agora passa por search_profiles.
DROP POLICY IF EXISTS "Users can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
CREATE POLICY "Users can view their own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

-- O próprio usuário pode inserir/atualizar seu perfil
DROP POLICY IF EXISTS "Users can upsert their own profile" ON profiles;
CREATE POLICY "Users can upsert their own profile"
    ON profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
CREATE POLICY "Users can update their own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id);

-- Busca de amigos: nome que contém o texto, ou o e-mail exato.
-- Devolve nome e foto, nunca o e-mail dos outros (email_match diz se foi o e-mail que bateu).
-- O texto chega como parâmetro, e % e _ valem como letra, não como curinga.
CREATE OR REPLACE FUNCTION search_profiles(q TEXT, max_results INTEGER DEFAULT 10)
RETURNS TABLE (id UUID, name TEXT, picture TEXT, email_match BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
    SELECT p.id, p.name, p.picture, lower(p.email) = lower(btrim(q)) AS email_match
    FROM profiles p
    WHERE auth.uid() IS NOT NULL
      AND p.id <> auth.uid()
      AND length(btrim(q)) >= 2
      AND (
          p.name ILIKE '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
          OR lower(p.email) = lower(btrim(q))
      )
    ORDER BY email_match DESC, p.name
    LIMIT least(greatest(coalesce(max_results, 10), 1), 20);
$$;

REVOKE ALL ON FUNCTION search_profiles(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_profiles(TEXT, INTEGER) TO authenticated;

-- ==================== FOCO E REVISÃO ====================

-- Sessões de foco terminadas (o timer do Hub). O id vem do aparelho.
CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 180),
    task_id TEXT,
    task_title TEXT NOT NULL DEFAULT '',
    ended_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE focus_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own focus sessions" ON focus_sessions;
CREATE POLICY "Users can manage their own focus sessions"
    ON focus_sessions FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_date ON focus_sessions(user_id, date);

-- Agenda da revisão espaçada: uma linha por cartão "pergunta :: resposta".
-- O texto do cartão fica na nota; aqui só quando ele volta.
-- id = "<id da nota>:<hash da pergunta>"
CREATE TABLE IF NOT EXISTS review_cards (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
    ease NUMERIC(4,2) NOT NULL DEFAULT 2.5 CHECK (ease >= 1.3),
    reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0),
    due DATE NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE review_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own review cards" ON review_cards;
CREATE POLICY "Users can manage their own review cards"
    ON review_cards FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_review_cards_user_id ON review_cards(user_id);

-- Provas (modo prova). A tag liga a prova às notas e tarefas da matéria.
-- O id vem do aparelho.
CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    date DATE NOT NULL,
    tag TEXT NOT NULL DEFAULT '' CHECK (char_length(tag) <= 40),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE exams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own exams" ON exams;
CREATE POLICY "Users can manage their own exams"
    ON exams FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_exams_user_date ON exams(user_id, date);

-- Grade de aulas: uma linha por aula em cada dia da semana (0 = domingo).
-- A tag liga a aula às notas, tarefas e provas da matéria. O id vem do aparelho.
CREATE TABLE IF NOT EXISTS timetable (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 60),
    tag TEXT NOT NULL DEFAULT '' CHECK (char_length(tag) <= 40),
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    start_time TEXT NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    end_time TEXT NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND end_time > start_time),
    place TEXT NOT NULL DEFAULT '' CHECK (char_length(place) <= 60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE timetable ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own timetable" ON timetable;
CREATE POLICY "Users can manage their own timetable"
    ON timetable FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_timetable_user_weekday ON timetable(user_id, weekday);

-- Documentos (página /docs/): texto em Markdown, separado das notas.
-- O id vem do aparelho; o limite do texto acompanha o do front (shared/documents.js).
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '' CHECK (char_length(title) <= 200),
    content TEXT NOT NULL DEFAULT '' CHECK (char_length(content) <= 200000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own documents" ON documents;
CREATE POLICY "Users can manage their own documents"
    ON documents FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_documents_user_updated ON documents(user_id, updated_at DESC);

-- Vínculos entre notas e documentos (botão "Vincular"). Um vínculo vale nos dois sentidos.
-- O id vem do aparelho. Sem chave estrangeira: a nota pode estar na lixeira e voltar.
CREATE TABLE IF NOT EXISTS links (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    from_kind TEXT NOT NULL CHECK (from_kind IN ('note', 'doc')),
    from_id TEXT NOT NULL CHECK (char_length(from_id) BETWEEN 1 AND 64),
    to_kind TEXT NOT NULL CHECK (to_kind IN ('note', 'doc')),
    to_id TEXT NOT NULL CHECK (char_length(to_id) BETWEEN 1 AND 64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own links" ON links;
CREATE POLICY "Users can manage their own links"
    ON links FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_links_user ON links(user_id);
