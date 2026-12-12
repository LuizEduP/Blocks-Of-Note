/* ============================================
   link-panel.js — Área "Vínculos" de uma nota ou documento
   Mostra o que está ligado a este item e o botão Vincular, que se abre
   ali mesmo numa lista para marcar várias notas e documentos de uma vez.
   Os vínculos ficam em shared/links.js; precisa de NotesStorage e DocsStorage
   ============================================ */

const LinkPanel = (() => {
    'use strict';

    const ICONS = {
        note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
        doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    };
    const KIND_NAME = { note: 'Nota', doc: 'Documento' };

    function icon(name) {
        return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    /** Minúsculas e sem acento, para a busca */
    function fold(text) {
        return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    }

    /** Todas as notas e documentos, editados por último primeiro */
    function everything() {
        const notes = NotesStorage.getNotes().map(n => ({ ref: { kind: 'note', id: String(n.id) }, title: n.title || 'Sem título', updatedAt: n.updatedAt || '' }));
        const docs = DocsStorage.getDocs().map(d => ({ ref: { kind: 'doc', id: String(d.id) }, title: d.title || 'Sem título', updatedAt: d.updatedAt || '' }));
        return [...notes, ...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    /**
     * Monta a área dentro de `host`.
     * @param {HTMLElement} host
     * @param {{ open: (ref: { kind, id }) => void }} options open abre um item ligado
     * @returns {{ show: (ref) => void, openPicker: () => void }} show troca o item dono da área (ou esconde com null)
     */
    function create(host, { open }) {
        let self = null;
        const picked = new Set();

        host.classList.add('link-panel');
        host.innerHTML = `
            <div class="link-head">
                <h3 class="link-title">Vínculos</h3>
                <span class="link-count ui-mono"></span>
                <button type="button" class="ui-btn ui-btn--sm link-add" aria-expanded="false">${icon('link')} Vincular</button>
            </div>
            <ul class="link-list" role="list"></ul>
            <p class="link-empty">Ligue a outras notas e documentos para achar tudo junto e ver no mapa</p>
            <div class="link-picker" hidden>
                <div class="link-search">${icon('search')}<input type="search" class="link-search-input" placeholder="Buscar notas e documentos" aria-label="Buscar notas e documentos para vincular" autocomplete="off"></div>
                <ul class="link-options" role="list"></ul>
                <p class="link-none" hidden></p>
                <div class="link-picker-foot">
                    <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm link-cancel">Cancelar</button>
                    <button type="button" class="ui-btn ui-btn--primary ui-btn--sm link-confirm" disabled>Vincular</button>
                </div>
            </div>`;
        const q = (sel) => host.querySelector(sel);
        const el = {
            count: q('.link-count'), add: q('.link-add'), list: q('.link-list'), empty: q('.link-empty'),
            picker: q('.link-picker'), search: q('.link-search-input'), options: q('.link-options'),
            none: q('.link-none'), cancel: q('.link-cancel'), confirm: q('.link-confirm'),
        };

        function titles() {
            return new Map(everything().map(i => [Links.key(i.ref), i]));
        }

        function renderLinked() {
            if (!self) return;
            const known = titles();
            // Vínculo com o que foi apagado (ou ainda não chegou de outro aparelho) não aparece
            const linked = Links.linkedTo(Links.getLinks(), self).map(ref => known.get(Links.key(ref))).filter(Boolean);
            el.count.textContent = linked.length ? String(linked.length) : '';
            el.empty.hidden = linked.length > 0;
            el.list.innerHTML = linked.map(i => `
                <li class="link-chip" data-kind="${i.ref.kind}" data-id="${Utils.escapeHtml(i.ref.id)}">
                    <button type="button" class="link-open" title="Abrir ${KIND_NAME[i.ref.kind].toLowerCase()}">${icon(i.ref.kind)}<span>${Utils.escapeHtml(i.title)}</span></button>
                    <button type="button" class="link-remove" aria-label="Desvincular ${Utils.escapeHtml(i.title)}" title="Desvincular">${icon('x')}</button>
                </li>`).join('');
        }

        function renderOptions() {
            const linked = new Set(Links.linkedTo(Links.getLinks(), self).map(Links.key));
            const query = fold(el.search.value.trim());
            const all = everything().filter(i => !Links.same(i.ref, self) && !linked.has(Links.key(i.ref)));
            const shown = all.filter(i => !query || fold(i.title).includes(query));
            el.options.innerHTML = shown.map(i => {
                const k = Links.key(i.ref);
                return `<li><label class="link-option">
                    <input type="checkbox" value="${Utils.escapeHtml(k)}"${picked.has(k) ? ' checked' : ''}>
                    ${icon(i.ref.kind)}<span class="link-option-title">${Utils.escapeHtml(i.title)}</span>
                    <span class="link-option-kind">${KIND_NAME[i.ref.kind]}</span>
                </label></li>`;
            }).join('');
            el.none.hidden = shown.length > 0;
            el.none.textContent = all.length ? 'Nada com esse nome' : 'Tudo já está vinculado aqui. Crie outra nota ou documento para ligar';
            updateConfirm();
        }

        function updateConfirm() {
            el.confirm.disabled = picked.size === 0;
            el.confirm.textContent = picked.size > 1 ? `Vincular ${picked.size}` : 'Vincular';
        }

        /** Expand the same element: a própria área se abre na lista para escolher */
        function openPicker() {
            picked.clear();
            el.search.value = '';
            el.picker.hidden = false;
            el.add.setAttribute('aria-expanded', 'true');
            renderOptions();
            el.picker.classList.remove('ui-reveal');
            void el.picker.offsetWidth;
            el.picker.classList.add('ui-reveal');
            el.search.focus();
        }

        function closePicker() {
            el.picker.hidden = true;
            el.add.setAttribute('aria-expanded', 'false');
        }

        function confirm() {
            const targets = [...picked].map(k => {
                const at = k.indexOf(':');
                return { kind: k.slice(0, at), id: k.slice(at + 1) };
            });
            const added = Links.add(self, targets);
            closePicker();
            renderLinked();
            el.list.querySelectorAll('.link-chip').forEach(chip => {
                if (picked.has(`${chip.dataset.kind}:${chip.dataset.id}`)) Utils.pulse(chip);
            });
            if (added) Toast.show(added > 1 ? `${added} vínculos feitos` : 'Vínculo feito', { type: 'success', duration: 2000 });
            el.add.focus();
        }

        el.add.addEventListener('click', () => (el.picker.hidden ? openPicker() : closePicker()));
        el.cancel.addEventListener('click', () => { closePicker(); el.add.focus(); });
        el.confirm.addEventListener('click', confirm);
        el.search.addEventListener('input', renderOptions);
        el.search.addEventListener('keydown', (e) => {
            // Enter marca o primeiro da lista; Ctrl+Enter vincula o que está marcado
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (picked.size) confirm(); return; }
            if (e.key === 'Enter') {
                e.preventDefault();
                const first = el.options.querySelector('input[type="checkbox"]');
                if (first) { first.checked = !first.checked; first.dispatchEvent(new Event('change', { bubbles: true })); }
            }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(); el.add.focus(); }
        });
        el.options.addEventListener('change', (e) => {
            const box = e.target.closest('input[type="checkbox"]');
            if (!box) return;
            if (box.checked) picked.add(box.value); else picked.delete(box.value);
            updateConfirm();
        });
        el.list.addEventListener('click', (e) => {
            const chip = e.target.closest('.link-chip');
            if (!chip) return;
            const ref = { kind: chip.dataset.kind, id: chip.dataset.id };
            if (e.target.closest('.link-remove')) {
                chip.classList.add('is-leaving');
                setTimeout(() => Links.remove(self, ref), 160);
            } else if (e.target.closest('.link-open')) {
                open(ref);
            }
        });
        window.addEventListener('links-changed', renderLinked);
        window.addEventListener('notes-synced', renderLinked);
        window.addEventListener('documents-synced', renderLinked);

        return {
            openPicker() { if (self && el.picker.hidden) openPicker(); },
            show(ref) {
                self = ref ? { kind: ref.kind, id: String(ref.id) } : null;
                host.hidden = !self;
                closePicker();
                renderLinked();
            },
        };
    }

    return { create };
})();
