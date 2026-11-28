# Visão do Produto — Commentarium

> **Atualizado em:** 28/11/2026
> **Propósito:** Descrever o produto, para quem ele é e o que faz, sem detalhes técnicos.
> **Documentos relacionados:** [`arquitetura.md`](arquitetura.md), [`roadmap.md`](roadmap.md), [`resumo.md`](resumo.md)

---

## 🧠 O que é

O **Commentarium** reúne num só lugar o que um estudante ou uma equipe pequena usa no dia a dia: **notas, tarefas, um quadro colaborativo, chat com amigos e um painel que mostra como o dia está andando**.

Funciona sem login, com os dados no próprio navegador. Quem entra com o Google ganha sincronização na nuvem, amigos e mensagens.

---

## 👥 Para quem

- **Estudantes** que querem anotar, organizar tarefas de estudo e acompanhar o progresso da semana.
- **Equipes pequenas** que precisam rabiscar ideias juntas num quadro e conversar ali mesmo.
- **Quem quer algo simples**: abrir e usar, sem configurar nada.

---

## 📋 O que cada página faz

### Início (`/`)
- Cubo 3D interativo que reage ao mouse.
- Atalhos para Notas, Tarefas, Chat e Workspace.
- Changelog das versões numa barra lateral.

### Notas (`/notes/`)
- Criar, editar, buscar e excluir notas em cards.
- Editor em janela com contador de caracteres; `Esc` fecha.
- Modo remoção para apagar várias notas com cliques.
- Exportar tudo em JSON.

### Tarefas (`/tasks/`)
- Adicionar com `Enter`; a data de hoje já vem preenchida.
- Urgência em quatro níveis (I baixa a IV extra).
- "Mais detalhes" abre hora, local e descrição.
- Filtros Todas / Hoje / Próximas / Concluídas, busca e filtro por urgência.
- Clicar no card conclui ou reabre.

### Hub (`/hub/`)
- Mostrador do dia: o relógio no centro de uma órbita de 24 h, com o tempo que já passou, as tarefas do dia como pontos no horário e a próxima em destaque.
- Calendário do mês marcando os dias com tarefas.
- Lista das próximas tarefas (clicar conclui).
- Anéis de Produtividade, Tempo de Foco, Concluídas e Prioridades (urgência alta ou extra).
- Painel de atividade: média diária, total do dia, tendência, gráfico da semana e mapa de calor do mês. Setas do teclado mudam o dia.

### Workspace (`/workspace/`)
- Sala colaborativa com código de 6 caracteres.
- Blocos de texto e imagem arrastáveis, desenho livre, zoom e pan.
- Chat dentro da sala.

### Chat (`/chat/`)
- Conversa direta com amigos em tempo real, com envio de imagens.
- O mesmo chat aparece como balão flutuante nas outras páginas.

### Em todas as páginas
- Login com Google, perfil e lista de amigos.
- 17 temas de cor; o padrão é verde-escuro com âmbar.
- Funciona no celular.

---

## 🎨 Diferenciais

1. **Tudo junto** — notas, tarefas, quadro e chat conversam entre si (as tarefas alimentam o Hub).
2. **Sem cadastro para começar** — os dados ficam no navegador até a pessoa decidir entrar.
3. **Identidade própria** — logo cursivo, cubo 3D e paleta verde e âmbar.

---

## 🚫 Fora do escopo por enquanto

- Editor com markdown renderizado ou rich text.
- Tags e categorias.
- Lembretes e notificações push.
- App instalável (PWA).
- Salas do Workspace que sobrevivem a um reinício do servidor.
