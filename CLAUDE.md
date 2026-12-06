# Regras do projeto

## Código

1. **KISS (Keep It Simple, Stupid):** Resolva exatamente o problema pedido. Evite abstrações genéricas, padrões complexos ou camadas extras que ninguém solicitou. Prefira código direto, legível e fácil de manter.
2. **YAGNI (You Aren't Gonna Need It):** Não crie funcionalidades, parâmetros, configurações ou arquivos "para o futuro". Implemente apenas o que é necessário agora.
3. **DRY (Don't Repeat Yourself) com bom senso:** Extraia lógica repetida para funções ou componentes claros quando houver duplicação real e estável. Não force abstrações prematuras entre trechos que parecem iguais hoje, mas podem evoluir de forma diferente.
4. **Coesão e responsabilidade única:** Cada função, classe ou módulo deve ter um propósito claro e tamanho enxuto. Quebre blocos longos ou com múltiplas responsabilidades em partes pequenas e nomeadas de forma explícita.
5. **Falha explícita e validação nas bordas:** Valide entradas externas (formulários, APIs, arquivos, banco) e trate erros de forma clara e específica. Nunca engula exceções silenciosamente nem use fallbacks mascarados que escondam bugs.
6. **Segurança e dados sensíveis:** Nunca exponha segredos, chaves, credenciais ou strings de conexão no código. Higienize entradas e previna falhas comuns (injeção, XSS, permissões abertas demais).
7. **Consistência com o projeto:** Siga a linguagem, o estilo, a estrutura de pastas e as convenções já existentes no repositório. Não reescreva código funcional nem altere partes não relacionadas à tarefa.
8. **Clareza e manutenibilidade:** Use nomes descritivos para variáveis, funções e arquivos. Escreva comentários curtos apenas para explicar o *porquê* de decisões não óbvias, nunca o óbvio que o código já mostra.
9. **Testabilidade e verificação:** Escreva código modular fácil de testar e inclua ou atualize testes quando fizer sentido para a mudança. Antes de concluir, revise se tudo compila/roda sem avisos ou pontas soltas.

## Interface e animação

Aplicar somente em tarefas de interface.

- **Pulse to confirm:** confirme uma ação concluída com um pulso curto no próprio elemento.
- **Expand the same element:** ao abrir detalhes, expanda o elemento clicado em vez de surgir outro do nada.
- **Crossfade icons w blur:** ao trocar um ícone, faça transição cruzada com leve desfoque.
- **Rubber band past the edge:** ao arrastar ou rolar além do limite, resista como um elástico e volte.
- **Reveal with masks:** revele conteúdo com máscaras (ex.: `clip-path`).
- **Stage the focus:** dirija a atenção para uma coisa por vez, reduzindo o destaque do resto.
- **Lei de Fitts:** ações principais com alvo grande e perto de onde o usuário já está.
- **Lei de Hick:** poucas opções por vez; agrupe ou esconda o que é secundário.
- **Limiar de Doherty:** dê resposta visual em menos de 400 ms.
