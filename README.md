<p align="center">
  <img src="https://img.shields.io/badge/status-active-success?style=flat-square" alt="Status">
  <img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square" alt="PRs Welcome">
</p>

# Commentarium

> **Anotações inteligentes, tarefas organizadas, colaboração em tempo real e dashboard de produtividade — tudo em um só lugar.**

**Commentarium** é uma aplicação web full-stack de produtividade pessoal e colaboração. Combina notas, gerenciador de tarefas, workspace colaborativo com desenho livre e chat em tempo real, dashboard de atividade com métricas e heatmaps — com autenticação Google, sincronização na nuvem via Supabase e design moderno com tema claro/escuro.

---

## 🎨 Nova Identidade Visual (v2.0)

A partir de julho/2026, o projeto adota uma paleta de cores unificada e sofisticada:

| Papel | Cor | Hex |
|---|---|---|
| Background | Verde-escuro | `#004643` |
| Headline / Texto | Off-white | `#fffffe` |
| Paragraph / Secundário | Menta | `#abd1c6` |
| Destaque / Botões | Âmbar | `#f9bc60` |
| Texto sobre âmbar | Verde-escuro | `#001e1d` |
| Terciário / Erro | Coral | `#e16162` |

A paleta é aplicada consistentemente em **todas** as páginas via CSS custom properties em `base.css`.

---

## ✨ Funcionalidades

### 🏠 Hub
- **Relógio do dia** no alto: órbita elíptica inclinada de 24 h, com o arco do tempo que já passou, os compromissos da rotina de hoje como faixas, as tarefas com horário como pontos e a próxima em âmbar. **Focar** e **Focar junto** ficam no centro do relógio
- **Hoje**: compromissos e tarefas do dia numa lista só, pela hora (o de agora em destaque, as que passaram mais apagadas), concluir com um clique, "+ tarefa para hoje", as atrasadas num link para a Semana e o botão **Nota do dia**
- **Rotina da semana** dentro do cartão Hoje: o que se repete toda semana (aula, academia, trabalho) e o formulário que põe o mesmo compromisso em vários dias
- **Calendário** do mês: clicar num dia abre os prazos e as tarefas dele; dias de prazo marcados. Embaixo, os **prazos** com a contagem
- **Sua semana**: foco de hoje contra a meta de 4 h, foco na semana, cartões revisados, atrasadas e foco por assunto (a `#tag` da tarefa focada)

### 📝 Notas
- CRUD completo com editor modal
- Grid de cards responsivo com busca por título e conteúdo
- Exportar tudo em .md (um .zip que abre no Obsidian) e importar arquivos .md como notas
- Lixeira: o que é apagado fica 30 dias, com Restaurar
- Modelos (reunião, projeto, viagem, receita, compras, ideias) e "Salvar como modelo"
- Vincular: liga várias notas e documentos de uma vez; o mapa mostra tudo, e entra no documento com `/mapa`
- Sincronização automática com Supabase PostgreSQL

### ✅ Tarefas
- Quick-add com Enter, seletor de urgência inline (I–IV)
- Formulário expandido: data, hora, local, descrição
- Filtros: Todas / Hoje / Próximas / Concluídas
- Busca textual por título, descrição e local
- Filtro por nível de urgência
- Estatísticas em tempo real
- Sincronização automática com Supabase

### 🎨 Workspace Colaborativo
- Lousa infinita com grade de pontos, zoom/pan (Ctrl+scroll, Ctrl+arraste)
- Giz em quatro cores do tema + cor livre
- Blocos de texto arrastáveis com snap, redimensionáveis
- Blocos de imagem com lightbox e zoom
- Formas de fluxograma (processo, início/fim, decisão, entrada/saída, conector) com texto dentro
- Setas entre blocos: arraste um ponto da borda até outro bloco; a seta acompanha quando o bloco se move
- Desenho livre (pincel com cor e espessura ajustáveis)
- Chat da sala em painel ao lado do quadro, com contador de não lidas
- Presença ao vivo (quantas pessoas estão na sala)
- Código de 6 caracteres para compartilhar
- Salas efêmeras (WebSocket, sem persistir no banco)
- Workspaces salvos para reentrar depois
- Suporte a touch (mobile/tablet)

### 💬 Chat em Tempo Real
- Conversas diretas entre usuários logados
- Envio de imagens (PNG, JPG, WebP ou GIF até 2MB, guardadas num bucket privado do Supabase Storage)
- Notificações visuais no widget flutuante
- Sidebar de amigos na página dedicada
- Tempo real via Supabase Realtime (PostgreSQL LISTEN/NOTIFY)

### 👤 Perfil e Amigos
- Login com Google (OAuth 2.0 via Supabase)
- Avatar, nome e email no painel lateral
- Busca de usuários no Supabase para adicionar como amigo
- Solicitações pendentes (aceitar/recusar)
- Acesso rápido ao chat por amigo

### 🎨 Interface
- Tema claro/escuro com alternância e persistência
- Design moderno com Space Grotesk + Inter
- Totalmente responsivo (desktop e mobile)
- Acessibilidade: `focus-visible`, `prefers-reduced-motion`, roles ARIA
- Notificações toast não-intrusivas
- Changelog modal interativo na homepage

---

## 🛠 Stack Tecnológica

| Camada | Tecnologia |
|--------|-----------|
| **Frontend** | HTML5 + CSS3 + JavaScript (Vanilla, zero frameworks) |
| **CSS** | CSS custom properties (design system) + `shared/ui.css` (botões e micro-interações do Hub e do Workspace) |
| **3D** | Three.js (cubo da homepage) |
| **Animação** | GSAP (hover effects, fade transitions) |
| **Servidor** | Node.js (`node:http` nativo + `ws` para WebSocket) |
| **Banco de dados** | PostgreSQL via [Supabase](https://supabase.com) |
| **Autenticação** | Supabase Auth (Google OAuth 2.0) |
| **Tempo real** | Supabase Realtime + WebSocket (workspace) |
| **Fontes** | Space Grotesk + Inter (Google Fonts) |
| **Testes** | Vitest (unitários) + Playwright (E2E) |

---

## 🚀 Como rodar localmente

### Pré-requisitos
- [Node.js](https://nodejs.org) v18+
- Conta gratuita no [Supabase](https://supabase.com)

### 1. Clone o repositório

```bash
git clone https://github.com/LuizEduP/Blocks-Of-Note.git
cd Blocks-Of-Note-docs-refactor
```

### 2. Configure o Supabase

1. Crie um projeto no Supabase
2. Vá no **SQL Editor** e execute o conteúdo de `supabase/migration.sql` (cria tabelas, políticas, a função de busca de amigos e o bucket `chat-images`; pode rodar de novo a cada atualização)
3. Vá em **Authentication** → **Providers** → habilite **Google** e configure seu Client ID/Secret
4. Copie a `URL` e a `anon key` do seu projeto (em Settings → API)

### 3. Configure as variáveis

Edite `public/shared/supabase.js`:

```js
const SUPABASE_URL = 'https://SEU_PROJETO.supabase.co';
const SUPABASE_ANON_KEY = 'sua_anon_key';
```

### 4. Habilite o Realtime

No **SQL Editor** do Supabase, execute:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE direct_messages;
```

### 5. Instale e rode

```bash
npm install
npm start
```

Acesse **http://localhost:3000** 🚀

### 6. Testes

```bash
npm test                          # unitários (Vitest)
npx playwright install chromium   # só na primeira vez
npx playwright test               # E2E (sobe o servidor na porta 3000 sozinho)
```

---

## 📁 Estrutura do Projeto

```
Commentarium/
├── server.js                            # Servidor HTTP + WebSocket
├── focus-rooms.js                       # Salas do Focar junto (Hub)
├── package.json
├── public/                              # Frontend estático
│   ├── index.html                       # Homepage com cubo 3D (Three.js)
│   ├── style.css                        # Estilos da homepage
│   ├── homepage.js                      # Lógica da homepage (cubo, GSAP, changelog)
│   ├── shared/                          # Módulos compartilhados
│   │   ├── base.css                     # Design system (variáveis, componentes, navbar)
│   │   ├── storage.js                   # localStorage seguro (safeGet/Set/Remove)
│   │   ├── supabase.js                  # Cliente Supabase singleton
│   │   ├── auth-supabase.js             # Autenticação Google via Supabase
│   │   ├── auth.css                     # Estilos do login/dropdown
│   │   ├── toast.js / toast.css         # Sistema de notificações
│   │   ├── utils.js                     # escapeHtml, formatDate, etc.
│   │   ├── theme.js                     # Alternância claro/escuro
│   │   ├── friends.js                   # Gerenciamento de amigos
│   │   ├── profiles-sync.js             # Sync de perfil com Supabase
│   │   ├── chat-widget.js               # Widget de chat flutuante
│   │   ├── chat-storage-supabase.js     # Mensagens + imagens via Supabase
│   │   ├── notes-storage-supabase.js    # Notas: localStorage + sync Supabase
│   │   └── tasks-storage-supabase.js    # Tarefas: localStorage + sync Supabase
│   ├── hub/                             # 🆕 Dashboard de produtividade
│   │   ├── index.html                   # Layout: calendário | mostrador do dia | progresso + anéis, e painel de atividade
│   │   ├── style.css                    # Estilos do hub
│   │   └── app.js                       # Lógica: relógio, mostrador em SVG, calendário, métricas, atividade
│   ├── notes/                           # Página de notas
│   ├── tasks/                           # Página de tarefas (/taskboard redireciona para cá)
│   ├── workspace/                       # Workspace colaborativo (board + desenho + chat)
│   └── chat/                            # Página de chat com sidebar de amigos
├── supabase/
│   └── migration.sql                    # Schema do banco (tabelas, RLS, busca de amigos e bucket do chat)
├── tests/                               # Testes unitários (Vitest)
├── e2e/                                 # Testes end-to-end (Playwright)
└── docs/                                # Documentação
    ├── visão.md                         # Visão do produto
    ├── specs.md                         # Especificações técnicas
    ├── arquitetura.md                   # Decisões arquiteturais
    ├── roadmap.md                       # Plano de evolução
    └── resumo.md                        # Resumo completo do sistema
```

---

## 🧠 Princípios de Design

| Princípio | Descrição |
|-----------|-----------|
| **KISS** | Vanilla JS, zero frameworks, sem build step |
| **Module Pattern** | Cada módulo em classes com Data/UI/Controller layers |
| **Offline-first** | localStorage como fonte primária, Supabase como sync |
| **Acessibilidade** | ARIA, keyboard nav, `prefers-reduced-motion` |
| **CSS modular** | Design system em `base.css` + `ui.css` + estilos por página |
| **Paleta unificada** | Mesmas cores em todos os temas (claro/escuro) via CSS custom properties |

---

## 🚢 Deploy no Railway

1. Conecte o repositório no [Railway](https://railway.app)
2. Adicione a variável `PORT=3000`
3. O Railway detecta `npm start` automaticamente
4. Veja [RAILWAY_SETUP.md](RAILWAY_SETUP.md) para detalhes sobre OAuth redirect

---

## 📋 Changelog

### 12/12/2026 — Quadro nas Tarefas
- Nova aba **Quadro** nas Tarefas: as pendentes em quatro colunas, da urgência I (baixa) à IV (extra)
- Arrastar um cartão para outra coluna troca a urgência; `/tasks/?quadro` abre direto no quadro
- As tarefas escritas nas notas aparecem no quadro, mas mudam na nota

### 12/12/2026 — Histórico de versões
- O botão de relógio na nota e no documento abre o **Histórico**: como o texto estava ao abrir e como ficou a cada vez que você editou
- Escolha uma versão para ver formatada e **Restaurar**; a versão de agora continua no histórico, então dá para voltar atrás
- Fica neste aparelho (IndexedDB), até 30 versões por nota ou documento

### 12/12/2026 — Leitura: caixas de destaque, prévia do link, palavras e sumário
- Caixas de destaque nas notas: `> [!nota]`, `> [!dica]`, `> [!atenção]` e `> [!importante]` viram uma caixa colorida com título no modo leitura
- Passar o mouse num `[[link]]` mostra o começo da nota, sem precisar abrir
- Notas e documentos mostram quantas palavras têm e o tempo de leitura
- Nos Documentos, o sumário com os títulos fica na lateral e leva até cada um

### 12/12/2026 — Exportar e importar .md
- **Arquivos > Exportar tudo em .md** baixa um .zip com as notas (`Notas/`) e os documentos (`Documentos/`), um arquivo .md cada, que abre no Obsidian ou em qualquer editor
- **Arquivos > Importar arquivos .md**: cada arquivo vira uma nota, com o nome do arquivo como título
- Nos Documentos, o botão de baixar dá o documento aberto em .md
- O .zip é montado no próprio navegador, sem biblioteca de fora (`shared/md-files.js`)

### 12/12/2026 — Modelos
- A setinha ao lado de **Nova nota** e de **Novo documento** abre os modelos: Reunião, Projeto, Viagem, Receita, Lista de compras e Ideias
- **Salvar como modelo** no editor da nota guarda a nota como modelo seu (neste aparelho), que aparece em "Seus modelos" e sai pelo ×

### 12/12/2026 — Vínculos e o mapa dentro do documento
- Botão **Vincular** nas notas e nos documentos: abre uma lista para marcar várias notas e documentos e ligar tudo de uma vez, sem escrever `[[título]]` no texto
- A área **Vínculos** mostra o que está ligado (nos dois sentidos), abre com um clique e desvincula no ×
- O **Mapa das notas** agora mostra os documentos (quadradinhos) e os vínculos; nos Documentos, `/mapa` põe o mapa dentro do texto e `/vincular` abre a escolha
- O `[[título]]` no texto continua funcionando como antes

### 12/12/2026 — Lixeira
- Nota ou documento apagado vai para a **Lixeira** e fica 30 dias, com **Restaurar** e **Apagar de vez**
- O aviso de apagar tem **Desfazer**; o botão "Lixeira · N" fica no pé das Notas e da lista de Documentos, e no Ctrl+K
- A lixeira fica neste aparelho; restaurar devolve o item, que sobe de novo na sincronização

### 12/12/2026 — Para qualquer pessoa, não só para estudar
- A linguagem deixou de falar só com estudante: **Provas** viraram **Prazos** (prova, entrega, viagem, consulta), a **Grade de aulas** virou **Rotina da semana** (aula, academia, trabalho) e "matéria" virou "assunto"
- Página inicial, lousa e Notas sem "estudar" nos textos; o Ctrl+K abre a rotina com `/hub/#rotina`
- Nada muda nos dados: as tabelas `exams` e `timetable` continuam as mesmas

### 12/12/2026 — Hub mais calmo
- O Hub ficou com três partes embaixo do relógio: **Hoje** (aulas e tarefas do dia juntas, pela hora), o **calendário com as provas** e **Sua semana** (poucos números)
- Saíram o que repetia informação: os quatro anéis, o cartão Progresso, o painel Atividade (média, tendência, barras e mapa do mês), a lista "Próximas tarefas" e os botões Nova tarefa, Nova nota e Workspaces (estão na barra de cima e no Ctrl+K)
- "+ tarefa para hoje" cria a tarefa direto no cartão Hoje; a grade de aulas abre dentro dele

### 12/12/2026 — Grade de aulas
- Grade de aulas no Hub: "Pôr uma aula na grade" pede a matéria, a `#tag`, os dias, o início, o fim e o local. A mesma aula entra em vários dias de uma vez
- O Hub mostra a aula de agora em destaque e as aulas de cada dia da semana
- As aulas de hoje aparecem como faixas no anel do relógio; a de agora fica em âmbar
- A Semana das Tarefas mostra as aulas de cada dia numa linha acima das tarefas
- "Grade de aulas" no Ctrl+K leva direto para as aulas no Hub
- As aulas sincronizam com o login (tabela `timetable` no `supabase/migration.sql`)

### 06/12/2026 — Estudo e agenda
- Captura rápida no Ctrl+K: `> texto` cria uma tarefa para hoje e `+ texto` cria uma nota, sem sair da página
- Cartões de lacuna: `A mitocôndria produz {{ATP}}` vira um cartão que esconde o trecho entre chaves; cada lacuna da linha é um cartão, e na nota o trecho aparece marcado
- Tarefas no calendário: "Levar para o calendário" baixa um `.ics` com as tarefas pendentes que têm data, que abre no Google Agenda, Outlook ou no celular
- Tarefas escritas na nota: `- [ ] entregar a lista @sexta` aparece em Tarefas e no Hub com o nome da nota; marcar como feita muda o texto da nota. Vale `@hoje`, `@amanhã`, dias da semana, `@7/12` e `@7/12/2027`; ao fechar a nota, `@amanhã` vira a data fixa
- Nota do dia: botão no Hub (e "Nota do dia" no Ctrl+K) abre a nota "Dia DD/MM/AAAA", que nasce com as tarefas de hoje, as atrasadas e o foco até agora
- Modo prova: marque provas no Hub (nome, data e a `#tag` da matéria) e veja a contagem. Na semana da prova, os cartões das notas com a tag entram na revisão todo dia e vêm primeiro, e as tarefas com a tag sobem em Tarefas com o selo "prova em N dias"
- Relatório da semana no Hub: foco dos últimos 7 dias no total e por matéria (a `#tag` da tarefa focada), cartões revisados e tarefas atrasadas
- Mapa das notas: o botão "Mapa" (ou "Mapa das notas" no Ctrl+K) desenha as notas e os `[[links]]` entre elas. Apontar uma nota destaca as ligadas a ela, e clicar abre a nota
- Focar junto: o botão ao lado de "Focar" no Hub cria uma sala com código e convite. Cada um foca na sua tarefa e grava a sua sessão, e a sala mostra o nome, a tarefa e quanto falta de cada um
- PDF ao lado da nota: o botão "PDF" do editor abre um PDF ao lado do texto e lembra a página em que você parou. "Citar página" escreve `[p. 12]` na nota, e no modo leitura esse link leva o PDF de volta à página. O PDF fica só neste aparelho
- Editar e remarcar tarefa: clicar numa tarefa pendente abre a edição no próprio cartão (título, data, hora, urgência, local e descrição), com atalhos Hoje, Amanhã, Daqui a 1 semana e Sem data. Concluir continua no círculo; as tarefas das notas seguem concluindo com o clique
- Semana em Tarefas: os 7 dias com as tarefas e as provas de cada um, as atrasadas no topo, "+" para criar tarefa num dia e arrastar uma tarefa para outro dia para remarcar. Também no Ctrl+K como "Semana"
- Documentos: aba nova para textos longos, com o texto já formatado enquanto você digita. Digite `/` para inserir títulos, listas, checklist, citação, código, divisor ou tabela; selecione um trecho para negrito, itálico, tachado, código ou link. Os atalhos de Markdown (`#`, `-`, `[ ]`, `>`) continuam valendo, salva sozinho e sincroniza com o login
- Workspace dentro do documento: no menu `/`, "Novo workspace" cria um quadro ali mesmo e "Trazer workspace" traz um quadro salvo ou pelo código da sala. O bloco mostra a miniatura (formas, setas e traços), e "Abrir" expande o próprio bloco até a tela toda com o Workspace de verdade; "Voltar para o documento" (ou Esc) recolhe. No Markdown o bloco é a linha `![[workspace:CÓDIGO]]`
- Salas do Workspace salvas em disco: o quadro (blocos, setas, traços, chat e título) não some mais quando o servidor reinicia. Fica em `data/rooms/<CÓDIGO>.json`
- Dia no calendário do Hub: clicar num dia abre, dentro do calendário, as provas e as tarefas dele (concluir com um clique) e um campo para criar tarefa naquele dia. Dias de prova ganham um traço âmbar

### 06/12/2026 — Banco de dados mais seguro
- `supabase/migration.sql` roda do zero e pode rodar de novo sem erro (antes parava no primeiro `CREATE POLICY`)
- Imagens do chat vão para um bucket privado do Supabase Storage; antes iam como texto dentro da mensagem e chegavam cortadas
- E-mails dos outros usuários deixam de ser visíveis: a busca de amigos passa pela função `search_profiles`, que acha pelo nome ou pelo e-mail exato
- A hora da edição das notas e tarefas não é mais trocada pela hora do servidor, então a edição mais recente vence de verdade
- Chat das salas do Workspace fechado ao público no banco

### 29/11/2026 — Fluxograma no Workspace
- Ferramenta Forma (`F`): processo (retângulo), início ou fim (pílula), decisão (losango), entrada ou saída (paralelogramo) e conector (círculo); a forma nasce com o texto em edição e dois cliques voltam a editar
- Setas: cada bloco mostra pontos na borda; arrastar um deles até outro bloco cria a seta, que acompanha os blocos quando eles se movem ou mudam de tamanho
- Clicar numa seta seleciona; o × no meio dela ou a tecla Delete apaga. Apagar um bloco leva as setas dele junto
- Formas e setas aparecem para todos na sala

### 28/11/2026 — Links entre notas
- `[[Nota]]` e `[[Nota|texto]]` ligam notas pelo título; no modo leitura o link abre a nota, e um link para nota que não existe aparece tracejado e cria a nota ao clicar
- Ao digitar `[[`, uma lista sugere as notas existentes (setas escolhem, Enter ou Tab completam)
- Embaixo de cada nota, "Mencionada em" mostra as notas que apontam para ela, com a linha do link
- Renomear uma nota atualiza os links nas outras

### 28/11/2026 — Sincronização confiável e notas em Markdown
- Sincronização item a item (`shared/sync.js`): o que é apagado não volta mais, e a edição mais recente de cada nota ou tarefa vence (antes o último aparelho a sincronizar sobrescrevia tudo)
- Notas em Markdown: modo leitura com títulos, listas, código, citações e links; checkboxes `- [ ]` clicáveis; Enter continua listas; Ctrl+B/I/K formata, Ctrl+E alterna ler/escrever, Ctrl+S salva; aviso de "Não salvo"
- HTML da nota passa pelo DOMPurify antes de aparecer (sem XSS)
- Limite da nota subiu de 5.000 para 50.000 caracteres

### 28/11/2026 — Chat e página inicial repaginados
- Página inicial: o nome numa linha só, frase que diz o que o produto faz, sumário numerado no lugar dos cards (que ficavam invisíveis até o JS revelar), cubo com fundo transparente e células que acendem em âmbar
- Chat: avatar com a cor de giz de cada amigo, bolhas discretas, ícones no lugar de 💬 e 📎; no celular a lista de amigos não cobre mais a conversa
- `.btn` do `base.css`: hover legível e botão principal com contraste em qualquer tema

### 28/11/2026 — Notas e Tarefas repaginadas
- Notas: fichas sem tremor no modo remoção (borda e ícone de lixeira), editor que abre a partir da ficha clicada, contador de caracteres funcionando, busca vazia com mensagem própria
- Tarefas: filtros numa lateral com contagem, urgência como barras de sinal I a IV (alta em coral, extra em âmbar), detalhes que abrem dentro do campo de nova tarefa, tarefas atrasadas marcadas, mais urgentes no topo
- Toast discreto em todas as páginas (antes: fonte mono em negrito e borda de 3 px)

### 28/11/2026 — Hub e Workspace repaginados
- Hub: mostrador do dia em SVG no lugar das pílulas giradas; números e gráficos sem pesos 800, sem caixa alta e sem emojis; mapa do mês em degraus de âmbar
- Workspace: lobby com prévia da sala; lousa com grade de pontos, barra de ferramentas flutuante, giz em 4 cores, chat ao lado e presença ao vivo
- Micro-interações: pulso ao confirmar, ícone que troca com desfoque, chat que abre a partir do botão, zoom que cede no limite
- Correções: bloco de texto nascia ~100 px abaixo do clique; "Meus workspaces" só carregava depois de sair de uma sala; suas mensagens não apareciam como suas no chat
- Tailwind removido do Hub

### 28/11/2026 — Correções
- Hub passa a mostrar as tarefas reais da página de Tarefas
- Datas de tarefas no fuso local (antes viravam o dia depois das 21h)
- Link do Hub em todas as navbars; botão "Workspaces" do Hub abre o Workspace
- "Mais detalhes" na página de Tarefas voltou a abrir
- Fonte do changelog corrigida
- Testes reescritos para as páginas atuais; arquivos legados removidos

### 14/07/2026 — Dashboard & Nova Paleta
- Hub Dashboard completo com relógio + órbita elíptica + calendário + métricas + painel de atividade
- Nova paleta de cores unificada: verde `#004643`, âmbar `#f9bc60`, texto `#fffffe`
- Design system (`base.css`) refatorado com a nova identidade visual
- Cubo 3D da homepage adaptado à nova paleta
- Redirect `/hub` → `/hub/` para evitar 404 em recursos CSS/JS
- Correções de contraste em botões e avatares

### 07/07/2026 — Abyss Theme & 3D Cube
- Cubo 3D interativo (Three.js) no hero com grid de cubinhos reativos ao mouse
- Tema escuro Abyss Theme do VSCode
- Logo "m" cursivo (Journalistic) com hover reveal
- Changelog modal com TheBoldFont
- Mensagem de versão abaixo do cubo

### Anterior
- Unificação de tarefas + taskboard
- Workspace colaborativo com board modular, drag & drop e desenho
- Chat widget flutuante estilo messenger com envio de imagens
- Perfil e sistema de amigos com Supabase
- Sincronização completa (notas, tarefas, chat, perfil) via Supabase

---

## 📄 Licença

MIT — sinta-se livre para usar, modificar e contribuir.

---

<p align="center">
  <sub>Feito por <a href="https://github.com/LuizEduP">Luiz Eduardo</a></sub>
</p>
