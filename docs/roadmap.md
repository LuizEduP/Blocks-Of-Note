# Roadmap — Commentarium

> **Atualizado em:** 12/12/2026
> **Propósito:** O que já foi feito e o que falta, em ordem de prioridade.
> **Documentos relacionados:** [`arquitetura.md`](arquitetura.md), [`visão.md`](visão.md), [`banco-de-dados.md`](banco-de-dados.md)

---

## ✅ Feito

| Quando | O quê |
|--------|-------|
| Jun/2026 | Interface flat no lugar dos cubos 3D; design system em `base.css`; testes Vitest e Playwright |
| Jun–Jul/2026 | Servidor Node com WebSocket; Workspace colaborativo; login Google, sync e chat via Supabase; amigos |
| 07/07/2026 | Cubo 3D na homepage, logo cursivo, changelog |
| 14/07/2026 | Hub (relógio, órbita, calendário, métricas, atividade); paleta verde e âmbar; 17 temas |
| 28/11/2026 | Hub passou a ler as tarefas reais (antes lia uma chave vazia); datas no fuso local; link do Hub nas navbars; "Mais detalhes" das Tarefas voltou a abrir; fonte do changelog corrigida; testes reescritos para as páginas atuais; repositório Git criado; arquivos legados removidos |
| 28/11/2026 | Todas as páginas repaginadas (direção "mesa de estudo à noite", `shared/ui.css`) |
| 28/11/2026 | Sincronização item a item (`sync.js`): exclusões não voltam mais e a edição mais recente vence. Notas em Markdown com modo leitura, checkboxes clicáveis, Enter que continua listas e atalhos (Ctrl B/I/K/E/S) |
| 28/11/2026 | Links entre notas `[[Nota]]` e `[[Nota\|texto]]`: abrem a nota ou a criam, sugestões ao digitar `[[`, seção "Mencionada em" com os backlinks e links atualizados quando a nota muda de título |
| 29/11/2026 | Fluxograma no Workspace: ferramenta Forma (processo, início/fim, decisão, entrada/saída, conector) e setas que ligam blocos, sincronizadas na sala |
| 03/12/2026 | Notas salvam sozinhas 700 ms depois da última tecla ("Salvo às HH:MM"); Esc e "Pronto" fecham mantendo o texto; "Desfazer alterações" volta ao texto de quando a nota abriu; nota vazia some ao fechar |
| 05/12/2026 | Busca rápida com Ctrl+K (`shared/palette.js`) em notas, tarefas, páginas e ações, sem ligar para acentos |
| 05/12/2026 | Tags nas notas: `#tag` no texto cria a tag; fichas mostram as tags, barra filtra por tag e o editor sugere as existentes |
| 05/12/2026 | Timer de foco no Hub (`shared/focus.js`), ligado às tarefas: 25 ou 50 min, selo na navbar fora do Hub, botão de focar em cada tarefa. O anel "Tempo de foco" passou a mostrar os minutos gravados (antes estimava 30 min por tarefa) |
| 05/12/2026 | Revisão espaçada (`shared/review.js`): linha `pergunta :: resposta` numa nota vira cartão; agenda SM-2 com Errei/Difícil/Bom/Fácil |
| 05/12/2026 | Sessões de foco e agenda da revisão sincronizadas com o Supabase (tabelas `focus_sessions` e `review_cards`) |
| 06/12/2026 | Banco: `migration.sql` roda do zero e de novo sem erro; imagens do chat no Storage (antes chegavam cortadas); e-mails dos outros deixam de ser visíveis e a busca de amigos passa pela função `search_profiles`; `updated_at` das notas e tarefas não é mais trocado pelo servidor; chat das salas fechado ao público |
| 06/12/2026 | Captura rápida no Ctrl+K: `> texto` cria tarefa para hoje e `+ texto` cria nota, de qualquer página |
| 06/12/2026 | Cartões de lacuna na revisão: `{{trecho}}` numa linha esconde o trecho na pergunta |
| 06/12/2026 | Tarefas para o calendário: arquivo `.ics` com as pendentes que têm data (com hora vira evento de 1 h; sem hora, dia inteiro) |
| 06/12/2026 | Tarefas escritas na nota (`- [ ] texto @sexta`) aparecem em Tarefas, no Hub e no `.ics`; concluir em qualquer lugar muda a nota |
| 06/12/2026 | Nota do dia: botão no Hub e ação no Ctrl+K; a nota nasce com as tarefas de hoje, as atrasadas e o foco |
| 06/12/2026 | Modo prova: provas no Hub com contagem; na semana da prova, cartões e tarefas da `#tag` vêm primeiro (tabela `exams`) |
| 06/12/2026 | Relatório da semana no Hub: foco por matéria, cartões revisados e atrasadas, sem tabela nova |
| 06/12/2026 | Mapa das notas: grafo dos `[[links]]` na página de Notas, com a nota apontada e as vizinhas em destaque |
| 06/12/2026 | Focar junto: salas de foco no Hub pelo WebSocket (código e convite `/hub/?sala=`), cada um com o seu timer e a sua sessão |
| 06/12/2026 | PDF ao lado da nota: leitor pdf.js no editor, PDF no IndexedDB do aparelho e citações `[p. N]` que voltam à página |
| 06/12/2026 | Tarefas: editar e remarcar no próprio cartão; filtro "Semana" com os 7 dias, provas, atrasadas, "+" por dia e arrastar para remarcar (`shared/agenda.js`) |
| 06/12/2026 | Documentos (`/docs/`), fase 1: aba própria com o texto já formatado ao digitar (TipTap), menu "/", barra ao selecionar, checklist, tabela e código; salva sozinho em Markdown e sincroniza na tabela `documents` |
| 06/12/2026 | Bloco de workspace nos Documentos: "Novo workspace" e "Trazer workspace" no menu "/", miniatura do quadro e "Abrir" expandindo o próprio bloco com o Workspace de verdade (`/workspace/?sala=CÓDIGO&embed=1`). Salas salvas em `data/rooms/` (`workspace-rooms.js`), com `POST /api/rooms` e `GET /api/rooms/:código` |
| 06/12/2026 | Hub: clicar num dia do calendário abre o dia (provas, tarefas, "+ tarefa neste dia"); dias de prova marcados no calendário |
| 12/12/2026 | Grade de aulas (`shared/timetable.js`, `hub/lessons.js`): aula de agora e próxima no Hub, aulas por dia da semana, faixas no anel do relógio e as aulas na Semana das Tarefas; tabela `timetable` |
| 12/12/2026 | Linguagem para qualquer pessoa: Provas viraram Prazos, Grade de aulas virou Rotina da semana, matéria virou assunto; textos da página inicial, lousa e Notas sem "estudar". Dados e tabelas iguais |
| 12/12/2026 | Hub mais calmo: relógio no alto e embaixo só Hoje (aulas e tarefas pela hora, `Agenda.timeline`), calendário com provas e Sua semana. Saíram anéis, Progresso, Atividade, Próximas tarefas e os botões de atalho |
| 12/12/2026 | Lixeira (`shared/trash.js`, `shared/trash-view.js`): notas e documentos apagados ficam 30 dias, com Restaurar, Apagar de vez e Desfazer no aviso |
| 12/12/2026 | Vínculos (`shared/links.js`, `shared/link-panel.js`): botão Vincular liga várias notas e documentos de uma vez, nos dois sentidos; mapa com documentos (`shared/graph-view.js`) e bloco `![[mapa]]` nos Documentos (`docs/map-block.js`); tabela `links` |
| 12/12/2026 | Modelos (`shared/templates.js`, `shared/template-menu.js`): seis de fábrica e os da pessoa ("Salvar como modelo"), nas Notas e nos Documentos |
| 12/12/2026 | Exportar e importar `.md` (`shared/md-files.js`): .zip com Notas/ e Documentos/, importar .md vira nota, baixar o documento aberto. Substitui o export em JSON |
| 12/12/2026 | Leitura: caixas de destaque (`> [!dica]`), prévia do `[[link]]` ao passar o mouse, palavras e tempo de leitura, e sumário lateral nos Documentos |
| 12/12/2026 | Histórico de versões (`shared/history.js`, `shared/history-view.js`): versões ao abrir e a cada edição, prévia formatada e Restaurar, nas Notas e nos Documentos |
| 12/12/2026 | Quadro nas Tarefas (`shared/task-board.js`): colunas por urgência I–IV, arrastar troca a urgência |

---

## 🔴 Próximo

### 0. Notas no nível do Obsidian
Feito: links `[[Nota]]` com backlinks, salvar sozinho, busca com Ctrl+K, tags, timer de foco e revisão espaçada. Feito também: exportar e importar `.md`. Falta: **PWA offline**.

### 1. Rodar o `supabase/migration.sql` no Supabase
O script foi consertado (ver [`banco-de-dados.md`](banco-de-dados.md), seção 2) e ganhou as tabelas `exams`, `documents` e `timetable`, mas ainda precisa rodar no SQL Editor, junto com a publicação do site.

### 2. Cores de sucesso e erro trocadas
Em `theme.js`, `success` usa a cor terciária e `error` usa a secundária. No tema padrão isso deixa o sucesso **coral** e o erro **menta**, o contrário do que o README descreve.

### 3. Decidir o futuro de `/hub/workspace/`
A página está pela metade: o cliente Supabase nunca é ligado (usa `window.supabaseClient`, que não existe), não há lista de workspaces, o convite é simulado e as salas não abrem o quadro de verdade. Hoje nenhuma página leva até ela; o botão "Workspaces" do Hub abre o `/workspace/`.

---

## 🟡 Curto prazo

- **Testes do Chat**: os E2E cobrem Início, Notas, Tarefas, Hub, Workspace, busca Ctrl+K, foco e revisão. O chat entre amigos (`/chat/`, Supabase) não tem testes.
- **`/hub/workspace/` no visual antigo**: é a única página que não segue a direção nova (ver "Próximo", item 3).

---

## 🟢 Médio prazo

- Salas do Workspace no banco: hoje ficam em `data/rooms/` no disco do servidor, que no Railway só dura entre deploys com um volume montado em `data/` (ver [`banco-de-dados.md`](banco-de-dados.md), 4.3).

---

## 🔵 Ideias

| Ideia | Valor |
|-------|-------|
| Documentos, próximas fases: páginas dentro de páginas e sumário (2), imagens e exportar `.md`/PDF (3), compartilhar e editar junto (4). Ver [`banco-de-dados.md`](banco-de-dados.md), 4.1 | Alto |
| Bloco de workspace também dentro da nota (nos Documentos já existe) | Médio |
| Tags nas tarefas (as notas já têm) | Alto |
| Lembretes de tarefas (Notification API) | Alto |
| PWA instalável | Médio |
| Inglês e espanhol | Médio |
