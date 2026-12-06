# Roadmap — Commentarium

> **Atualizado em:** 29/11/2026
> **Propósito:** O que já foi feito e o que falta, em ordem de prioridade.
> **Documentos relacionados:** [`arquitetura.md`](arquitetura.md), [`visão.md`](visão.md)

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

---

## 🔴 Próximo

### 0. Notas no nível do Obsidian
Feito: links `[[Nota]]` com backlinks, sugestões e renomeação. Na ordem, falta: **salvar sozinho** enquanto escreve (hoje é Salvar ou Ctrl+S, e Esc descarta); **busca com Ctrl+K** em notas, tarefas e páginas; **tags ou pastas**; **exportar e importar `.md`**; **PWA offline**. Depois disso, os diferenciais: timer de foco ligado às tarefas e revisão espaçada a partir das notas.

### 1. `supabase/migration.sql` não roda
`CREATE POLICY IF NOT EXISTS` não existe no PostgreSQL, então o script para no primeiro `CREATE POLICY`. Trocar por `DROP POLICY IF EXISTS ...;` seguido de `CREATE POLICY ...`. Os `CREATE TRIGGER` também falham se o script rodar duas vezes (usar `CREATE OR REPLACE TRIGGER`).

### 2. Cores de sucesso e erro trocadas
Em `theme.js`, `success` usa a cor terciária e `error` usa a secundária. No tema padrão isso deixa o sucesso **coral** e o erro **menta**, o contrário do que o README descreve.

### 3. Decidir o futuro de `/hub/workspace/`
A página está pela metade: o cliente Supabase nunca é ligado (usa `window.supabaseClient`, que não existe), não há lista de workspaces, o convite é simulado e as salas não abrem o quadro de verdade. Hoje nenhuma página leva até ela; o botão "Workspaces" do Hub abre o `/workspace/`.

---

## 🟡 Curto prazo

- **"Tempo de Foco" do Hub é estimado**: nada grava `commentarium_focus_time`, então o valor é *tarefas concluídas × 30 min*. Ou criar um timer de foco, ou trocar o anel por outra métrica.
- **Testes do Chat**: os E2E cobrem Notas, Tarefas, Hub, Workspace e navbar. O chat entre amigos (`/chat/`, Supabase) não tem testes.
- **`/hub/workspace/` no visual antigo**: é a única página que não segue a direção nova (ver "Próximo", item 3).

---

## 🟢 Médio prazo

- Salas do Workspace persistentes (hoje somem quando o servidor reinicia).
- Editar uma tarefa existente (hoje só dá para concluir ou excluir).

---

## 🔵 Ideias

| Ideia | Valor |
|-------|-------|
| Tags para notas e tarefas | Alto |
| Lembretes de tarefas (Notification API) | Alto |
| PWA instalável | Médio |
| Inglês e espanhol | Médio |
