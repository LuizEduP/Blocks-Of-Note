// ============================================
// docs/workspace-block.js — Bloco de workspace dentro do documento
// Mostra a miniatura do quadro (GET /api/rooms/<código>). "Abrir" expande o
// próprio bloco até ocupar a tela, com o Workspace de verdade dentro
// (/workspace/?sala=<código>&embed=1). "Voltar para o documento" recolhe.
// No Markdown o bloco é a linha ![[workspace:CÓDIGO]] (shared/documents.js)
// ============================================

const WorkspaceBlock = (() => {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const EXPAND_MS = 420;
    const ICONS = {
        board: '<rect x="3" y="3" width="8" height="8" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
        open: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
        close: '<path d="m14 10 7-7"/><path d="M20 10h-6V4"/><path d="m3 21 7-7"/><path d="M4 14h6v6"/>',
        remove: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    };

    function icon(name, extra = '') {
        return `<svg class="ui-icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    function svg(tag, attrs) {
        const node = document.createElementNS(SVG_NS, tag);
        for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
        return node;
    }

    /** Desenha a miniatura. Textos entram por textContent: nada do quadro vira HTML */
    function drawPreview(preview) {
        const pad = 24;
        const b = preview.bounds;
        const root = svg('svg', {
            class: 'ws-block-preview',
            viewBox: `${b.x - pad} ${b.y - pad} ${Math.max(b.w, 1) + pad * 2} ${Math.max(b.h, 1) + pad * 2}`,
            preserveAspectRatio: 'xMidYMid meet',
            'aria-hidden': 'true',
        });
        preview.strokes.forEach(s => {
            root.append(svg('polyline', {
                points: s.points.map(p => p.join(',')).join(' '),
                fill: 'none', stroke: s.color || 'currentColor', 'stroke-width': s.size, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
            }));
        });
        preview.arrows.forEach(a => root.append(svg('line', { class: 'ws-block-arrow', x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 })));
        preview.blocks.forEach(block => {
            const group = svg('g', { transform: `translate(${block.x} ${block.y})` });
            if (block.type === 'shape' && typeof Flow !== 'undefined') {
                group.append(svg('path', { class: 'ws-block-shape', d: Flow.shapePath(block.shape, block.w, block.h) }));
            } else {
                group.append(svg('rect', { class: block.type === 'image' ? 'ws-block-image' : 'ws-block-note', width: block.w, height: block.h, rx: 6 }));
            }
            if (block.text) {
                const text = svg('text', { class: 'ws-block-text', x: block.w / 2, y: block.h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
                text.textContent = block.text.length > 28 ? `${block.text.slice(0, 27)}…` : block.text;
                group.append(text);
            }
            root.append(group);
        });
        return root;
    }

    /**
     * Cria o bloco de uma sala.
     * @param {string} code código da sala
     * @param {{ remove: () => void }} actions
     * @returns {{ dom: HTMLElement, destroy: () => void }}
     */
    function view(code, { remove }) {
        const dom = document.createElement('div');
        dom.className = 'ws-block';
        dom.contentEditable = 'false';
        dom.dataset.workspace = code;
        dom.innerHTML = `
            <section class="ws-block-card" aria-label="Workspace">
                <header class="ws-block-head">
                    <span class="ws-block-icon">${icon('board')}</span>
                    <span class="ws-block-title">Carregando o quadro…</span>
                    <span class="ws-block-code ui-mono"></span>
                    <span class="ws-block-count"></span>
                    <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm ui-icon-btn ws-block-remove" aria-label="Tirar o quadro do documento" title="Tirar do documento (o quadro continua existindo)">${icon('remove')}</button>
                    <button type="button" class="ui-btn ui-btn--primary ui-btn--sm ws-block-toggle"><span class="ui-swap">${icon('open', 'ui-swap-a')}${icon('close', 'ui-swap-b')}</span><span class="ws-block-toggle-label">Abrir</span></button>
                </header>
                <div class="ws-block-body"></div>
            </section>`;
        const card = dom.querySelector('.ws-block-card');
        const title = dom.querySelector('.ws-block-title');
        const codeLabel = dom.querySelector('.ws-block-code');
        const count = dom.querySelector('.ws-block-count');
        const toggle = dom.querySelector('.ws-block-toggle');
        const toggleLabel = dom.querySelector('.ws-block-toggle-label');
        const body = dom.querySelector('.ws-block-body');
        codeLabel.textContent = `sala ${code}`;
        let open = false;
        let alive = true;

        function message(text) {
            body.replaceChildren(Object.assign(document.createElement('p'), { className: 'ws-block-empty', textContent: text }));
        }

        async function load() {
            let res;
            try {
                res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
            } catch (err) {
                console.error('Miniatura do quadro não carregou:', err);
                if (alive && !open) message('Sem conexão com o servidor. A miniatura volta quando a internet voltar');
                return;
            }
            if (!alive || open) return;
            if (res.status === 404) {
                title.textContent = 'Quadro não encontrado';
                toggle.disabled = true;
                message('Esta sala não existe mais no servidor. Tire o bloco ou traga outro quadro');
                return;
            }
            if (!res.ok) {
                message('Não deu para carregar a miniatura. Abra o quadro para ver');
                return;
            }
            const data = await res.json();
            title.textContent = data.preview.title || 'Sem título';
            count.textContent = data.count ? `${data.count} na sala` : '';
            toggle.disabled = false;
            if (data.preview.bounds) body.replaceChildren(drawPreview(data.preview));
            else message('Quadro vazio. Abra para desenhar, escrever ou ligar ideias');
        }

        /** Expand the same element: o cartão cresce do lugar dele até a tela toda */
        function expand() {
            const from = card.getBoundingClientRect();
            dom.style.height = `${dom.offsetHeight}px`; // o texto do documento não pula
            open = true;
            card.classList.add('is-open');
            dom.classList.add('is-open');
            document.body.classList.add('has-open-workspace');
            toggleLabel.textContent = 'Voltar para o documento';
            toggle.classList.add('is-swapped');
            const frame = document.createElement('iframe');
            frame.className = 'ws-block-frame';
            frame.title = `Quadro da sala ${code}`;
            frame.src = `/workspace/?sala=${encodeURIComponent(code)}&embed=1`;
            body.replaceChildren(frame);
            card.animate([
                { clipPath: `inset(${from.top}px ${innerWidth - from.right}px ${innerHeight - from.bottom}px ${from.left}px round 16px)` },
                { clipPath: 'inset(0 0 0 0 round 0px)' },
            ], { duration: EXPAND_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
            toggle.focus();
        }

        function collapse() {
            open = false;
            card.classList.remove('is-open');
            dom.classList.remove('is-open');
            document.body.classList.remove('has-open-workspace');
            dom.style.height = '';
            toggleLabel.textContent = 'Abrir';
            toggle.classList.remove('is-swapped');
            // Tirar o iframe desliga o quadro da sala; a miniatura volta com o que mudou
            message('Atualizando a miniatura…');
            load();
            Utils.pulse(card);
            toggle.focus();
        }

        function onKey(e) {
            if (open && e.key === 'Escape') collapse();
        }

        toggle.addEventListener('click', () => (open ? collapse() : expand()));
        dom.querySelector('.ws-block-remove').addEventListener('click', remove);
        window.addEventListener('keydown', onKey);
        load();

        return {
            dom,
            destroy() {
                alive = false;
                if (open) document.body.classList.remove('has-open-workspace');
                window.removeEventListener('keydown', onKey);
            },
        };
    }

    /** Cria uma sala nova no servidor. @returns {Promise<string>} o código */
    async function createRoom() {
        const res = await fetch('/api/rooms', { method: 'POST' });
        if (!res.ok) throw new Error(`Servidor respondeu ${res.status}`);
        return (await res.json()).code;
    }

    /** A sala existe? @returns {Promise<boolean>} */
    async function exists(code) {
        const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
        if (res.status === 404 || res.status === 400) return false;
        if (!res.ok) throw new Error(`Servidor respondeu ${res.status}`);
        return true;
    }

    /** Quadros salvos em "Meus workspaces" (página do Workspace) */
    async function savedBoards() {
        const res = await fetch('/api/workspaces');
        if (!res.ok) throw new Error(`Servidor respondeu ${res.status}`);
        const list = await res.json();
        return list.sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
    }

    return { view, createRoom, exists, savedBoards };
})();
