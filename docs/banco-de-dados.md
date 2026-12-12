# Banco de dados — Commentarium

> **Atualizado em:** 06/12/2026
> **Propósito:** Tudo o que o banco vai precisar quando o site terminar de ser ajustado: o que existe hoje, o que está quebrado e o que as próximas funções pedem.
> **Documentos relacionados:** [`roadmap.md`](roadmap.md), [`arquitetura.md`](arquitetura.md)

---

## 1. Como está hoje

- **Supabase** (Postgres, login com Google e tempo real). As tabelas saem de um script só, [`supabase/migration.sql`](../supabase/migration.sql).
- Cada aparelho guarda tudo no **localStorage** e sincroniza **item a item** ([`shared/sync.js`](../public/shared/sync.js)): o `id` nasce no aparelho, cada linha tem `user_id` e `updated_at`, a edição mais recente vence e as exclusões ficam numa fila até o servidor apagar.
- Sem login, tudo fica só no navegador.

| Tabela | Quem usa | Situação |
|---|---|---|
| `notes` | Notas | Em uso |
| `tasks` | Tarefas | Em uso |
| `focus_sessions` | Timer de foco | Em uso |
| `review_cards` | Revisão espaçada (só a agenda; o texto do cartão fica na nota) | Em uso |
| `exams` | Modo prova: nome, data e `#tag` da matéria | Nova (06/12/2026). **Está no script, falta rodar**; até lá as provas ficam só no aparelho |
| `timetable` | Grade de aulas: matéria, `#tag`, dia da semana (0 = domingo), início, fim e local; uma linha por dia | Nova (12/12/2026). **Está no script, falta rodar**; até lá as aulas ficam só no aparelho |
| `documents` | Documentos (`/docs/`): título e texto em Markdown, até 200.000 caracteres | Nova (06/12/2026). **Está no script, falta rodar**; até lá os documentos ficam só no aparelho |
| `links` | Vínculos entre notas e documentos (botão Vincular): `from_kind`/`from_id` e `to_kind`/`to_id`, valem nos dois sentidos. Sem chave estrangeira, porque a nota pode estar na lixeira e voltar | Nova (12/12/2026). **Está no script, falta rodar**; até lá os vínculos ficam só no aparelho |
| `direct_messages` | Chat entre amigos (com tempo real) | Em uso. Imagem vai para o bucket `chat-images` e a mensagem guarda `image:<caminho>` |
| `profiles` | Busca de amigos | Em uso. Cada um lê só o próprio; a busca passa pela função `search_profiles` |
| `workspaces` | Só `/hub/workspace/`, que está pela metade | O Workspace de verdade não usa |
| `workspace_messages` | Ninguém | Fechada ao público. O chat das salas fica na memória do servidor |
| `workspace_rooms`, `workspace_members` | `/hub/workspace/` | **Não existem no script** |

**Dados que hoje não estão no banco:**
- **Amigos e pedidos de amizade:** só no localStorage (`commentarium_friends`, `commentarium_friend_requests`). Somem ao trocar de aparelho.
- **Salas do Workspace** (blocos, setas, traços, chat e título): no disco do servidor, em `data/rooms/<CÓDIGO>.json` (desde 06/12/2026). O `data/workspaces.json` guarda a lista de "Meus workspaces" (código, título, data). No Railway, sem volume em `data/`, os dois somem a cada deploy.
- **Tema** (`commentarium-theme`) e **timer em andamento** (`commentarium_focus_run`): locais de propósito.

---

## 2. Consertos feitos em 06/12/2026

O [`migration.sql`](../supabase/migration.sql) já tem tudo abaixo. **Falta rodar o script no SQL Editor do Supabase**; ele roda num banco novo ou num que já existe, e pode rodar de novo sem erro.

1. **O script não rodava do zero.** `CREATE POLICY IF NOT EXISTS` não existe no Postgres. Agora é `DROP POLICY IF EXISTS` + `CREATE POLICY`, e `CREATE OR REPLACE TRIGGER`.
2. **Imagens do chat chegavam cortadas.** Iam como texto (data URL) dentro da mensagem, que é cortada em 2.000 caracteres. Agora sobem para o bucket privado `chat-images` (`<quem enviou>/<quem recebe>/<arquivo>`, até 2 MB, PNG, JPG, WebP ou GIF), a mensagem guarda `image:<caminho>` e a página pede um link assinado para mostrar. Só quem enviou e quem recebeu veem a imagem. As imagens antigas continuam aparecendo como antes.
3. **O gatilho de `updated_at` atrapalhava a sincronização.** Ele trocava a hora da edição pela hora do servidor, e o `sync.js` decide por esse campo qual versão vence. Saiu de `notes` e `tasks`; o aparelho já manda a hora certa.
4. **E-mail de todo mundo visível.** Agora cada um lê só o próprio perfil. A busca de amigos passa pela função `search_profiles`, que devolve nome e foto e diz só **se** o e-mail digitado bateu (`email_match`), sem devolver o e-mail.
5. **Busca montava o filtro com o texto digitado.** Agora o texto vai como parâmetro da função, `%` e `_` valem como letra, e é preciso digitar pelo menos 2 letras.
6. **`workspace_messages` aceitava leitura e gravação de qualquer um**, até sem login. Ficou sem política pública: quando for usada, só o servidor grava (ver 4.3).
7. **`notes.user_id` e `tasks.user_id` aceitavam nulo.** Agora são obrigatórios. Num banco que já tenha linha sem dono, o script avisa em vez de parar.

**Ordem ao publicar:** rodar o script e subir o site juntos. Site novo com banco antigo: a busca de amigos não acha ninguém e o envio de imagem dá erro. Banco novo com site antigo: a busca de amigos também não acha ninguém.

---

## 3. Regras para toda tabela nova

- `id` gerado no aparelho (UUID, ou `TEXT` quando o id não for UUID), porque o `sync.js` faz upsert por `id`.
- `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` e RLS "só o dono" (`auth.uid() = user_id`).
- `updated_at` mandado pelo aparelho, **sem gatilho** que sobrescreva.
- Arquivos (imagens) no **Storage**, nunca em base64 dentro de uma coluna.
- A chave `service_role` só no servidor (variável de ambiente do Railway), nunca no front.
- Script que pode rodar duas vezes sem erro.

---

## 4. O que as próximas funções pedem

### 4.1 Documentos (fases 2 a 4)
- A fase 1 já usa a tabela `documents` (seção 1). Os documentos ficam **separados das notas**: `[[links]]`, `#tags`, cartões e tarefas escritas não valem dentro deles.
- **Páginas dentro de páginas (fase 2):** `parent_id UUID NULL REFERENCES documents(id)` e `position` (ordem na lateral).
- **Imagens (fase 3):** bucket próprio no Storage, como em 4.2; o texto guarda o caminho.
- **Compartilhar e editar junto (fase 4):** ver 4.6.

### Notas
- O texto continua em Markdown em `notes.content`: links `[[ ]]`, `#tags`, cartões `::`, backlinks e a busca do Ctrl+K leem esse texto. **Tags não precisam de tabela**, saem do texto. O mesmo vale para as **tarefas escritas na nota** (`- [ ] texto @sexta`) e os **cartões de lacuna** (`{{trecho}}`).
- **Páginas dentro de páginas:** `parent_id UUID NULL REFERENCES notes(id)` e `position` (ordem na barra lateral).
- **Tamanho:** `TEXT` não tem limite. O limite hoje é o do front (50.000 caracteres) e o do localStorage (uns 5 MB por site, somando tudo). Definir o novo limite por nota.
- **Modelos:** os prontos vêm no código. Se a pessoa puder salvar os próprios, `is_template BOOLEAN DEFAULT false`.

### 4.2 Imagens (notas e quadro)
- O chat já usa o bucket `chat-images` (seção 2). As notas seguem o mesmo modelo: bucket **privado**, caminho `<user_id>/<nota>/<arquivo>`, política "só o dono" (`(storage.foldername(name))[1] = auth.uid()::text`).
- A nota guarda o **caminho** da imagem no Markdown, e a página troca por um link assinado na hora de mostrar (o link assinado expira, então não pode ficar salvo no texto).
- Limite por arquivo e tipos aceitos (png, jpg, webp, gif).
- Hoje o quadro também guarda a imagem em base64 dentro do bloco (`block.content`). Antes de salvar as salas, as imagens precisam ir para o Storage.
- **Histórico de versões e modelos (12/12/2026):** também ficam **só no aparelho**: as versões no IndexedDB (`commentarium-history`, até 30 por nota ou documento) e os modelos da pessoa no localStorage (`commentarium_templates`). Para irem para outros aparelhos, seriam uma tabela `templates` (`id`, `user_id`, `name`, `content`) e, se valer o espaço, uma `versions` (`kind`, `item_id`, `user_id`, `title`, `content`, `at`).
- **PDF ao lado da nota (06/12/2026):** hoje o PDF fica **só no aparelho**, no IndexedDB (`commentarium-pdfs`, um por nota, até 50 MB). Para aparecer em outro aparelho: um bucket privado `note-pdfs` no mesmo modelo (`<user_id>/<nota>.pdf`, só o dono) e uma tabela `note_pdfs` (`note_id`, `user_id`, `name`, `size`, `path`, `page`, `updated_at`) para lembrar o arquivo e a página. As citações `[p. 12](#page:12)` já estão no texto da nota e não mudam.

### 4.3 Workspace salvo e bloco de workspace dentro da nota
- **Reaproveitar `workspaces`**, com `id` = código da sala (ex.: `5YN2U4`), `title`, `created_by` e uma coluna nova **`board JSONB`** com `{ blocks, arrows, strokes }` (até 500 de cada, como o servidor já limita). Uma linha por sala é mais simples que uma linha por bloco.
- **Quem grava é o servidor:** carrega o `board` quando a sala abre e salva com uma pausa depois das mudanças (alguns segundos) e quando a última pessoa sai. Usa a chave `service_role` do Railway.
- **Hoje (06/12/2026) as salas ficam em `data/rooms/`**, gravadas pelo servidor (`workspace-rooms.js`). Funciona no computador e no Railway com um volume em `data/`; sem volume, somem a cada deploy. A tabela substitui os arquivos: `load`/`schedule` do `createRoomStore` passam a ler e gravar o `board`.
- **Chat da sala:** `workspace_messages` (já existe), com as últimas 200 por sala, `user_id` opcional (dá para entrar sem login) e só o servidor gravando.
- **Bloco no documento (feito nos Documentos):** a linha `![[workspace:5YN2U4]]` no Markdown, sem coluna nova em `documents`. A miniatura vem de `GET /api/rooms/:código`, calculada do quadro, sem coluna extra. Nas notas seria a mesma linha.
- **"Trazer workspace"** lista as salas com `created_by` = você (ou das quais você é membro, se houver `workspace_members`).
- **Acesso:** hoje quem tem o código entra. Se só membros puderem entrar, criar `workspace_members (workspace_id, user_id, role)`.

### 4.4 Amigos
- `friendships (user_id, friend_id, status, created_at)`, com `status` = `pending` ou `accepted` e chave primária `(user_id, friend_id)`. Cada lado vê as linhas em que aparece; só quem recebeu o pedido aceita.
- O chat acha o amigo **pelo nome** (`getFriendId`), o que é frágil. Com a tabela, passa a usar o id.

### 4.5 Tarefas
- **Tags:** `tags TEXT[]` com índice GIN.
- **Lembretes:** `remind_at TIMESTAMPTZ`. A Notification API só avisa com o site aberto. Para avisar com o site fechado, precisa de Web Push: tabela `push_subscriptions (user_id, endpoint, keys)` e o servidor mandando.

### 4.6 Compartilhar e colaborar (fase 4)
- `note_shares (note_id, user_id, role)`, com `role` = `read`, `comment` ou `edit`, e a RLS de `notes` passando a liberar também quem recebeu. O `sync.js` hoje busca só `user_id = eu`: nota compartilhada precisa de outra consulta.
- `note_comments (id, note_id, user_id, anchor, body, resolved, created_at)`.
- `note_versions (id, note_id, title, content, created_at)` para o histórico, guardando as últimas N versões.
- **Editar ao mesmo tempo** exige guardar o estado do Yjs por nota (`BYTEA`) além do Markdown, e muda o modelo de sincronização: "a edição mais recente vence" não serve para duas pessoas no mesmo texto.

### 4.7 Preferências (opcional)
- Tema e idioma acompanhando a pessoa entre aparelhos: `user_settings (user_id, theme, locale)`, só o dono lê. Não em `profiles`, que outras pessoas leem.

---

## 5. Decisões em aberto

- Apagar uma página-mãe apaga as filhas ou sobe elas um nível?
- Workspace salvo: entra quem tem o código ou só membros?
- Sem login: imagens proibidas ou só pequenas?
- Editar ao mesmo tempo (Yjs) entra?
- Por quanto tempo guardar salas sem uso e o chat delas?
- Lixeira (`deleted_at`, dá para desfazer) ou exclusão definitiva (como hoje)?

---

## 6. Ordem sugerida

1. ~~Consertos da seção 2~~ (feito; falta rodar o script no Supabase).
2. `friendships`.
3. Rodar o script também cria `documents` (fase 1 dos Documentos, feita). Depois, `documents.parent_id` e `position` (fase 2).
4. Storage para imagens das notas (fase 3).
5. `workspaces.board`, `workspace_messages` e imagens do quadro no Storage, **antes** do bloco de workspace na nota.
6. Compartilhar, comentários e histórico (fase 4).
