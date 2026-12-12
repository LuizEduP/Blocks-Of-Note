# Arquitetura — Commentarium

> **Atualizado em:** 06/12/2026
> **Propósito:** Descrever como o sistema está montado hoje: stack, pastas, servidor, front, dados e testes.
> **Documentos relacionados:** [`visão.md`](visão.md), [`roadmap.md`](roadmap.md), [`resumo.md`](resumo.md)

---

## 🛠 Stack

| Camada | Tecnologia | Onde |
|--------|-----------|------|
| **Front** | HTML + CSS + JavaScript puro, sem build | `public/` |
| **Servidor** | Node.js (`node:http`) + `ws` | `server.js` |
| **Banco / Auth / Realtime** | Supabase (Postgres com RLS, login Google, Realtime) | `public/shared/supabase.js`, `supabase/migration.sql` |
| **Bibliotecas via CDN** | Supabase JS v2, Three.js r128 + GSAP 3.12 (homepage) | `<script>` em cada página |
| **Fontes** | Space Grotesk + Inter (Google Fonts), JetBrains Mono (Hub e Workspace), Journalistic e TheBoldFont (locais) | `public/fonts/` |
| **Testes** | Vitest (unitários) + Playwright (E2E) | `tests/`, `e2e/` |

---

## 📁 Estrutura de pastas

```
├── server.js                  # HTTP estático + API /api/workspaces + WebSocket
├── focus-rooms.js             # Salas do Focar junto (usado pelo server.js)
├── workspace-rooms.js         # Salas do Workspace em disco e miniatura (usado pelo server.js)
├── data/rooms/                # Uma sala do Workspace por arquivo (<CÓDIGO>.json, fora do git)
├── data/workspaces.json       # Workspaces salvos pelo lobby do /workspace/
├── supabase/migration.sql     # Tabelas e políticas RLS
├── public/                    # Tudo que o navegador recebe
│   ├── index.html, homepage.js, style.css   # Homepage com cubo 3D e changelog
│   ├── colors.js              # 17 paletas de tema (window._CommentariumThemes)
│   ├── fonts/                 # Journalistic.ttf, THEBOLDFONT-FREEVERSION.ttf
│   ├── shared/                # Módulos usados por várias páginas
│   ├── notes/                 # Notas
│   ├── docs/                  # Documentos (editor TipTap)
│   ├── tasks/                 # Tarefas
│   ├── workspace/             # Quadro colaborativo (WebSocket)
│   ├── chat/                  # Mensagens diretas
│   └── hub/                   # Dashboard de produtividade
│       └── workspace/         # Gerenciador de workspaces (inacabado, ver roadmap)
├── tests/                     # Vitest
├── e2e/                       # Playwright
└── docs/
```

Cada página tem o trio `index.html` + `app.js` + `style.css`.

---

## 🖥 Servidor (`server.js`)

- **Arquivos estáticos** de `public/`. `/pasta` redireciona para `/pasta/` para os caminhos relativos funcionarem; `/taskboard` redireciona para `/tasks/` (página antiga).
- **API** `GET/POST /api/workspaces` e `DELETE /api/workspaces/:code`, gravando em `data/workspaces.json`.
- **API das salas** (bloco de workspace dos Documentos): `POST /api/rooms` cria uma sala vazia e responde `201 { code, title }`; `GET /api/rooms/:código` responde `{ code, count, preview }` (miniatura: blocos com texto curto, imagens só como retângulo, setas entre centros, traços com até ~60 pontos e cor conferida, e os limites), `404` se a sala não existe e `400` se o código não é só letras maiúsculas e números.
- **WebSocket** do quadro colaborativo. As salas ficam na memória (`Map<código, sala>`, até 500 blocos, 500 setas, 500 traços e 200 mensagens por sala) e são gravadas em `data/rooms/<CÓDIGO>.json` 1,5 s depois da última mudança e ao desligar (`workspace-rooms.js`). Uma sala que não está na memória é lida do disco quando alguém entra. No Railway, o disco só dura entre deploys com um volume montado em `data/`.
- Mensagens do protocolo (JSON com `type`): `create-room`, `join-room`, `doc-title`, `block-create`, `block-update`, `block-move`, `block-delete`, `blocks-sync`, `arrow-create`, `arrow-delete`, `draw-stroke`, `draw-clear`, `draw-undo`, `send-message`. O servidor responde com `room-created` e `room-joined` (com `count` de pessoas e as `arrows` da sala), `user-joined`, `user-left`, `draw-sync`, `new-message` (com `userId` para o cliente reconhecer as próprias mensagens) e `error`.
- **Focar junto** (`focus-rooms.js`): salas de foco do Hub no mesmo WebSocket, separadas das salas do quadro. Também só na memória, até 12 pessoas, e a sala some quando a última sai. O cliente manda `focus-create`, `focus-join` (com `code`), `focus-status` e `focus-leave`, sempre com `name` e `status` (`{ state: idle | running | paused, taskTitle, remainingMs }`, conferido e cortado no servidor). O servidor responde `focus-room` (com `you`, o id desta conexão), `focus-members` para todos da sala e `focus-error`. O fim do foco é guardado pelo relógio do servidor, então quem entra depois vê o tempo certo. Cada um grava a própria sessão pelo `Focus`; a sala não grava nada
- **Setas** (`{ id, from, to }`) ligam dois blocos pelo id. O servidor só aceita seta entre blocos que existem na sala, ignora seta repetida e, ao apagar um bloco, apaga as setas dele.

---

## 🧩 Front

### Módulos compartilhados (`public/shared/`)

Cada arquivo cria **um global** com o padrão IIFE (`const Nome = (() => { ... })();`).

| Global | Arquivo | Função |
|--------|---------|--------|
| `Storage` | `storage.js` | `safeGet/safeSet/safeRemove` no localStorage com `try/catch` |
| `Toast` | `toast.js` | Notificações (`success`, `error`, `info`, `warning`) |
| `Utils` | `utils.js` | `escapeHtml`, `formatDate`, `formatRelativeDate`, `toDateKey` |
| `Theme` | `theme.js` | Aplica uma paleta de `colors.js` como variáveis CSS e guarda a escolha |
| `SupabaseClient` | `supabase.js` | Cliente Supabase único (chave *publishable*, feita para o navegador) |
| `Auth` | `auth-supabase.js` | Login Google, sessão, botão da navbar |
| `SyncEngine` | `sync.js` | Sincronização item a item localStorage ↔ Supabase (ver "Dados") |
| `Documents` | `documents.js` | Regras dos Documentos: limites (título 200, texto 200.000), trecho da lista e o menu "/" (`slashQuery`, `filterSlash`) |
| `DocsStorage` | `documents-storage-supabase.js` | CRUD dos documentos (`commentarium_documents`); sincroniza a tabela `documents` pelo `SyncEngine` |
| `NotesStorage` | `notes-storage-supabase.js` | CRUD de notas; sincroniza a tabela `notes` pelo `SyncEngine` |
| `TasksStorage` | `tasks-storage-supabase.js` | CRUD de tarefas; sincroniza a tabela `tasks` pelo `SyncEngine` |
| `Markdown` | `markdown.js` | Renderiza notas (marked + DOMPurify) e funções de texto: prévia sem marcação, marcar checkbox, continuar lista, formatar seleção e links entre notas (`wikiLinks`, `linkify`, `renameLinks`, `linkQueryAt`). Os `[[Título]]` viram `<a href="#note:Título">` e são ligados pelo título, sem diferença de maiúsculas |
| `Palette` | `palette.js` | Busca rápida (Ctrl+K) em notas, tarefas, páginas e ações. `> texto` cria tarefa e `+ texto` cria nota pelo `TasksStorage`/`NotesStorage`, por isso as páginas com a busca carregam os dois |
| `Focus` | `focus.js` | Timer de foco; sessões em `commentarium_focus_sessions`, sincronizadas com `focus_sessions` |
| `Review` | `review.js` | Revisão espaçada (SM-2) dos cartões `pergunta :: resposta` e `{{lacuna}}` das notas; agenda em `commentarium_review_cards`, sincronizada com `review_cards` |
| `NoteTasks` | `note-tasks.js` | Tarefas escritas nas notas: checkbox com `@data` (`@hoje`, `@amanhã`, dia da semana, `@7/12`). Não têm tabela: saem do texto da nota, e concluir usa `Markdown.toggleTask`. Tarefas e Hub juntam essas com as do `TasksStorage` |
| `DailyNote` | `daily-note.js` | Nota do dia ("Dia DD/MM/AAAA"), achada pelo título; a página de Notas a abre com `?today=1` |
| `Exams` | `exams.js` | Prazos (antes Provas, do modo prova; `commentarium_exams`, sincronizadas com `exams`). Na semana da prova (7 dias), `Review.dueCards` recebe as notas da `#tag` e Tarefas ordena a matéria primeiro |
| `Timetable` | `timetable.js` | Rotina da semana, antes Grade de aulas (`commentarium_timetable`, sincronizada com `timetable`): uma aula por dia da semana, com matéria, `#tag`, início, fim e local. `Agenda.byDay` põe as aulas na Semana das Tarefas e `Agenda.timeline` no cartão Hoje do Hub. No Hub, `hub/lessons.js` (`HubLessons`) desenha a grade e `Dashboard._dialLessons` as faixas no anel |
| `TaskBoard` | `task-board.js` | Quadro das Tarefas: `columns(tasks)` separa as pendentes por urgência (com data primeiro) e `canMove(task, urgency)` diz se o cartão pode trocar de coluna (as de nota, não) |
| `VersionHistory` / `HistoryView` | `history.js`, `history-view.js` | Histórico de versões no IndexedDB (`commentarium-history`). `addVersion` junta as gravações da mesma abertura (`session`) numa versão só e guarda até 30. `HistoryView.open(ref, onRestore)` mostra a lista, a prévia e Restaurar |
| `Markdown.calloutify` / `readingLabel` | `markdown.js` | Caixas de destaque (`> [!dica]` vira `blockquote.callout`, depois do DOMPurify e só com classes fixas) e a contagem de palavras com o tempo de leitura (200 palavras por minuto) |
| `MdFiles` | `md-files.js` | Arquivos .md: `exportFiles` (nomes seguros, sem repetir), `fromFile` (o nome do arquivo vira o título), `zip` (zip sem compressão, com CRC32 e nomes em UTF-8) e `download` |
| `Templates` / `TemplateMenu` | `templates.js`, `template-menu.js` | Modelos de nota e documento: os de fábrica (`BUILT_IN`, com `build(date)`) e os da pessoa (`commentarium_templates`, só neste aparelho). `TemplateMenu.attach(botão, onPick)` abre o menu da setinha ao lado de Nova nota / Novo documento |
| `GraphView` | `graph-view.js` | Desenha o mapa em SVG (nota é bolinha, documento quadradinho) para a janela das Notas e o bloco `![[mapa]]` dos Documentos (`docs/map-block.js`). `NoteGraph.build(notes, docs, links)` junta `[[links]]` e vínculos |
| `Links` / `LinkPanel` | `links.js`, `link-panel.js` | Vínculos entre notas e documentos (`commentarium_links`, sincronizados com `links`): cada vínculo tem `from` e `to` (`{ kind: 'note'\|'doc', id }`) e vale nos dois sentidos (`linkedTo`). `LinkPanel` é a área Vínculos com o botão Vincular (lista com busca e caixas para marcar vários) |
| `Trash` / `TrashView` | `trash.js`, `trash-view.js` | Lixeira local (`commentarium_trash`): `NotesStorage.deleteNoteById` e `DocsStorage.deleteDocById` põem o item aqui (menos o vazio que some ao fechar); `restoreNote`/`restoreDoc` devolvem com `updatedAt` novo e tiram o id da fila de apagar (`SyncEngine.unmarkDeleted`). `TrashView` é a janela (`<dialog>`) |
| `WeekReport` | `week-report.js` | Relatório dos últimos 7 dias no Hub: foco no total e pela primeira `#tag` da tarefa focada, cartões revisados (pelo `updatedAt` da agenda) e atrasadas. Só lê o que já existe |
| `NoteGraph` | `note-graph.js` | Mapa das notas: liga as notas pelos `[[links]]` (`Markdown.wikiLinks`) e calcula as posições por forças, sempre igual para o mesmo grafo. A janela fica em `notes/note-map.js` |
| `PdfStore` | `pdf-store.js` | PDF de cada nota no IndexedDB, só neste aparelho; confere o começo `%PDF-` e o limite de 50 MB antes de guardar. A janela fica em `notes/pdf-pane.js`, que baixa o pdf.js do CDN só ao abrir um PDF |
| `Agenda` | `agenda.js` | Datas da agenda: confere a tarefa editada (`cleanTask`), atalhos de remarcar, semana de domingo a sábado e tarefas e provas por dia. A Semana de Tarefas e o dia do calendário do Hub usam |
| `Ics` | `ics.js` | Monta o arquivo de calendário (.ics) com as tarefas pendentes que têm data |
| `ChatStorage` | `chat-storage-supabase.js` | Mensagens diretas + Realtime |
| `Friends` | `friends.js` | Amigos e solicitações |
| `ProfilesSync` | `profiles-sync.js` | Publica o perfil em `profiles` e busca usuários |
| `ChatWidget` | `chat-widget.js` | Chat flutuante |

**Ordem dos scripts importa:** SDK do Supabase → `colors.js` → `theme.js` → `storage.js` → `toast.js` → `utils.js` → `supabase.js` → `auth-supabase.js` → `sync.js` → módulos de dados → `app.js` da página. A página de Notas também carrega marked 12.0.2 e DOMPurify 3.1.6 (cdnjs) e `markdown.js`. A de Documentos importa o TipTap 3.35.1 do esm.sh (`docs/editor.js`), com todos os pacotes na mesma versão para não duplicar o ProseMirror. Cada página inicia os módulos num `DOMContentLoaded` inline no fim do HTML.

### Páginas

| Rota | Código | Estilo |
|------|--------|--------|
| `/` | `homepage.js` | IIFE + Three.js/GSAP |
| `/notes/` | `NotesApp` | IIFE (state, elements, UI, controller) |
| `/docs/` | `DocsApp` + `DocEditor` | IIFE. `DocsApp` cuida da lista e do salvar sozinho; `DocEditor` do TipTap, do menu "/" e da barra de seleção. O texto é guardado em Markdown (`@tiptap/markdown`). O bloco de workspace (`docs/workspace-block.js`) é um nó do TipTap salvo como `![[workspace:CÓDIGO]]`; aberto, mostra `/workspace/?sala=CÓDIGO&embed=1` num iframe (`embed=1` esconde a navegação e o chat do site, `sala` entra direto na sala) |
| `/tasks/` | `TaskApp` | IIFE |
| `/workspace/` | classe `Workspace` | Canvas para desenho + blocos DOM (texto, imagem e formas de fluxograma), setas num SVG entre o desenho e os blocos, zoom/pan, reconexão. A geometria das formas e das setas fica em `workspace/flow.js` (global `Flow`) |
| `/chat/` | IIFE | Usa `ChatStorage` e `Friends` |
| `/hub/` | classe `Dashboard` | Lê `TasksStorage` e recarrega no evento `tasks-synced`. O mostrador do dia é um SVG gerado em JS (`_renderDial`); o cartão Hoje junta aulas e tarefas com `Agenda.timeline` (`_renderToday`); Sua semana usa `WeekReport`. A grade de aulas fica em `hub/lessons.js` e o Focar junto em `hub/focus-room.js` |
| `/hub/workspace/` | classe `WorkspaceInternal` | Só localStorage hoje; nenhuma página aponta para ela |

### CSS

1. `shared/base.css` — reset, variáveis (`--color-*`, `--font-*`), componentes (`.btn`, `.input`, `.card`, navbar), acessibilidade.
2. `shared/toast.css`, `shared/auth.css` — componentes compartilhados.
3. `shared/ui.css` — usado por todas as páginas, menos `/hub/workspace/`: tokens de movimento (`--ui-ease`), passos de superfície derivados do tema (`--ui-raised`, `--ui-hair`), botões `.ui-btn`, keycaps `.ui-kbd`, o ponto âmbar do "agora" (`.ui-now-dot`) e as micro-interações das regras do projeto (`.ui-pulse`, `.ui-swap`, `.ui-reveal`, `.ui-rubber`). Em JS: `Utils.pulse(el)` e `Utils.swapIcon(el)`.
4. `<página>/style.css` — estilos da página.

As cores vêm de `theme.js`, que gera as variáveis a partir da paleta escolhida (padrão: `verde-esmeralda-dourado`, fundo `#004643` e destaque `#f9bc60`).

---

## 💾 Dados

### Estratégia

O **localStorage é a fonte imediata**; o Supabase é a cópia na nuvem quando há usuário logado. A sincronização fica em `shared/sync.js`:

- Toda escrita grava local e agenda uma sincronização (800 ms depois da última edição). Também roda 1 s depois de abrir a página, a cada 30 s e quando a rede volta.
- Cada rodada: (1) apaga no servidor o que está na fila de exclusões (`<chave>_pending_deletes`); (2) lê o servidor; (3) junta item a item com `SyncEngine.merge`; (4) envia só o que mudou aqui.
- Regras do merge: vence o `updatedAt` mais recente de cada item; item local com `_synced` que sumiu do servidor foi apagado em outro aparelho; item sem `_synced` é novo e sobe.
- Se o usuário editar durante a rodada, o resultado é descartado e outra rodada é agendada, para não sobrescrever a edição.
- Quando algo muda, dispara `notes-synced` ou `tasks-synced` em `window`. Notas, Tarefas e Hub se atualizam com esses eventos.

### Chaves do localStorage

| Chave | Conteúdo |
|-------|----------|
| `my_3d_notes` | Notas `{ id, title, content, createdAt, updatedAt, _synced? }`; `content` é Markdown |
| `my_3d_tasks` | Tarefas `{ id, title, date, time, location, description, urgency, done, createdAt, updatedAt, _synced? }` |
| `my_3d_notes_pending_deletes`, `my_3d_tasks_pending_deletes` | Ids apagados aqui que ainda faltam apagar no servidor |
| `commentarium_exams` | Provas `{ id, title, date, tag, createdAt, updatedAt }` |
| `commentarium-theme` | ID da paleta |
| `commentarium_user_profile`, `commentarium_supabase_auth` | Perfil e sessão |
| `commentarium_friends`, `commentarium_friend_requests` | Amigos |
| `blocks-chat-username` | Nome usado no quadro colaborativo e no Focar junto (texto puro) |

Fora do localStorage, o **IndexedDB** `commentarium-pdfs` guarda o PDF de cada nota (`{ noteId, name, size, blob, page, addedAt }`), só neste aparelho.

Datas de tarefa são `YYYY-MM-DD` **no fuso local**. Use `Utils.toDateKey(new Date())` para "hoje": `toISOString()` está em UTC e no Brasil vira o dia seguinte depois das 21h.

### Supabase (`supabase/migration.sql`)

| Tabela | Uso | RLS |
|--------|-----|-----|
| `notes` | Notas | Só o dono |
| `tasks` | Tarefas (`urgency` em `low/medium/high/extra`) | Só o dono |
| `workspaces` | Prevista para workspaces; só o `/hub/workspace/` usa | Leitura pública |
| `workspace_messages` | Prevista para o chat das salas; o front não usa | Sem acesso público (só o servidor, com `service_role`) |
| `direct_messages` | Chat entre amigos (Realtime). Imagem é `image:<caminho>` no bucket privado `chat-images` | Remetente ou destinatário |
| `profiles` | Perfil de quem está logado | Cada um lê e escreve só o próprio |
| `focus_sessions`, `review_cards`, `exams` | Timer de foco, agenda da revisão e provas | Só o dono |

A busca de amigos chama a função `search_profiles(q)`: nome que contém o texto ou e-mail exato, sem devolver o e-mail dos outros. O que o banco ainda vai precisar está em [`banco-de-dados.md`](banco-de-dados.md).

---

## 🧪 Testes

| Comando | O que roda |
|---------|-----------|
| `npm test` | Vitest em `tests/`. Os testes leem os arquivos de `public/shared/` e fazem `eval`, trocando `const X =` por `globalThis.X =`. `Auth` e `SupabaseClient` são mocks offline. |
| `npx playwright test` | Playwright em `e2e/`. Sobe o `npm start` sozinho (porta 3000) e testa a página inicial, Notas, Tarefas, Hub, Workspace (com duas páginas na mesma sala) e a navbar. Precisa de `npx playwright install chromium` na primeira vez. |

---

## 📋 Decisões

| Decisão | Por quê |
|---------|---------|
| Sem framework e sem build | Projeto pequeno; abrir o arquivo e editar já basta |
| Módulos IIFE globais em vez de ES Modules | Os scripts são carregados em sequência por `<script>` e compartilham globais |
| localStorage primeiro, Supabase depois | A página funciona sem login e sem rede |
| Salas do quadro só na memória do servidor | Simplicidade; o custo é perder as salas ao reiniciar |
| Chave do Supabase no front | É a chave *publishable*; quem protege os dados é o RLS |
