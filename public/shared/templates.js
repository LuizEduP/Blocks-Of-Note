/* ============================================
   templates.js — Modelos de nota e de documento
   Os de fábrica (reunião, projeto, viagem...) e os que a pessoa salva
   a partir de uma nota ("Salvar como modelo"), guardados neste aparelho.
   Funções puras e gravação testadas em tests/templates.test.js
   ============================================ */

const Templates = (() => {
    'use strict';

    const KEY = 'commentarium_templates';
    const NAME_MAX = 60;
    const CONTENT_MAX = 50000;

    function fmtDate(date) {
        return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    /** Os de fábrica: `build(date)` dá o título e o texto, com a data de hoje onde faz sentido */
    const BUILT_IN = [
        {
            id: 'reuniao', name: 'Reunião', hint: 'Pauta, decisões e próximos passos',
            build: (d) => ({ title: `Reunião ${fmtDate(d)}`, content: '## Participantes\n- \n\n## Pauta\n- \n\n## Decisões\n- \n\n## Próximos passos\n- [ ] ' }),
        },
        {
            id: 'projeto', name: 'Projeto', hint: 'Objetivo, etapas e prazos',
            build: () => ({ title: 'Projeto', content: '## Objetivo\n\n\n## Etapas\n- [ ] \n- [ ] \n- [ ] \n\n## Prazos\n- \n\n## Links e referências\n- ' }),
        },
        {
            id: 'viagem', name: 'Viagem', hint: 'Roteiro, reservas e o que levar',
            build: () => ({ title: 'Viagem', content: '## Datas\n- Ida: \n- Volta: \n\n## Reservas\n- [ ] Transporte\n- [ ] Hospedagem\n\n## Roteiro\n- \n\n## O que levar\n- [ ] Documentos\n- [ ] Carregador\n- [ ] Remédios' }),
        },
        {
            id: 'receita', name: 'Receita', hint: 'Ingredientes e modo de preparo',
            build: () => ({ title: 'Receita', content: '**Rende:** \n**Tempo:** \n\n## Ingredientes\n- \n\n## Modo de preparo\n1. ' }),
        },
        {
            id: 'compras', name: 'Lista de compras', hint: 'Itens para marcar no mercado',
            build: (d) => ({ title: `Compras ${fmtDate(d)}`, content: '## Mercado\n- [ ] \n\n## Farmácia\n- [ ] \n\n## Outros\n- [ ] ' }),
        },
        {
            id: 'ideias', name: 'Ideias', hint: 'Um problema e as ideias para ele',
            build: () => ({ title: 'Ideias', content: '## O problema\n\n\n## Ideias\n- \n\n## A melhor e por quê\n' }),
        },
    ];

    /**
     * Confere o modelo antes de salvar.
     * @returns {{ value: { name, content } } | { error: string }}
     */
    function validate({ name, content }) {
        const cleanName = String(name ?? '').replace(/\s+/g, ' ').trim();
        const text = String(content ?? '');
        if (!cleanName) return { error: 'Dê um nome para o modelo' };
        if (cleanName.length > NAME_MAX) return { error: `O nome pode ter até ${NAME_MAX} caracteres` };
        if (!text.trim()) return { error: 'O modelo precisa ter algum texto' };
        if (text.length > CONTENT_MAX) return { error: 'O texto é grande demais para um modelo' };
        return { value: { name: cleanName, content: text } };
    }

    function getCustom() {
        return Storage.safeGet(KEY, []);
    }

    /**
     * Salva um modelo da pessoa. Com o mesmo nome, troca o texto do antigo.
     * @returns {{ template } | { error }}
     */
    function save(fields) {
        const result = validate(fields);
        if (result.error) return result;
        const { name, content } = result.value;
        const others = getCustom().filter(t => t.name.toLowerCase() !== name.toLowerCase());
        const template = { id: `meu-${Date.now().toString(36)}`, name, content };
        if (!Storage.safeSet(KEY, [template, ...others])) return { error: 'O navegador não guardou o modelo' };
        return { template };
    }

    function remove(id) {
        Storage.safeSet(KEY, getCustom().filter(t => t.id !== id));
    }

    /** Título e texto da nota ou documento novo feito com o modelo */
    function use(template, date = new Date()) {
        if (template.build) return template.build(date);
        return { title: template.name, content: template.content };
    }

    return { BUILT_IN, NAME_MAX, validate, getCustom, save, remove, use };
})();
