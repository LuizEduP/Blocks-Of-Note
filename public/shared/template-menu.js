/* ============================================
   template-menu.js — Menu "Modelos" ao lado de Nova nota / Novo documento
   Abre embaixo do botão com os modelos de fábrica e os seus.
   Os modelos ficam em shared/templates.js
   ============================================ */

const TemplateMenu = (() => {
    'use strict';

    const X = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

    /**
     * @param {HTMLButtonElement} button o botão que abre o menu
     * @param {(made: { title, content }) => void} onPick recebe o título e o texto do modelo escolhido
     */
    function attach(button, onPick) {
        const menu = document.createElement('div');
        menu.className = 'tpl-menu tpl-templates';
        menu.setAttribute('role', 'menu');
        menu.hidden = true;
        document.body.appendChild(menu);
        button.setAttribute('aria-haspopup', 'menu');
        button.setAttribute('aria-expanded', 'false');

        function item(t, mine) {
            return `<div class="tpl-row">
                <button type="button" class="tpl-item" role="menuitem" data-id="${Utils.escapeHtml(t.id)}">
                    <span class="tpl-name">${Utils.escapeHtml(t.name)}</span>
                    <span class="tpl-hint">${Utils.escapeHtml(mine ? 'Seu modelo' : t.hint)}</span>
                </button>
                ${mine ? `<button type="button" class="tpl-delete" data-delete="${Utils.escapeHtml(t.id)}" aria-label="Apagar o modelo ${Utils.escapeHtml(t.name)}" title="Apagar modelo">${X}</button>` : ''}
            </div>`;
        }

        function render() {
            const mine = Templates.getCustom();
            menu.innerHTML = `<p class="tpl-group">Modelos</p>${Templates.BUILT_IN.map(t => item(t, false)).join('')}`
                + (mine.length ? `<p class="tpl-group">Seus modelos</p>${mine.map(t => item(t, true)).join('')}` : '')
                + '<p class="tpl-tip">Abra uma nota e use "Salvar como modelo" para ter os seus aqui</p>';
        }

        function place() {
            const r = button.getBoundingClientRect();
            const left = Math.max(8, Math.min(r.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8));
            menu.style.left = `${left + window.scrollX}px`;
            menu.style.top = `${r.bottom + 6 + window.scrollY}px`;
        }

        function open() {
            render();
            menu.hidden = false;
            button.setAttribute('aria-expanded', 'true');
            place();
            menu.classList.remove('ui-reveal');
            void menu.offsetWidth;
            menu.classList.add('ui-reveal');
            menu.querySelector('.tpl-item')?.focus();
        }

        function close() {
            if (menu.hidden) return;
            menu.hidden = true;
            button.setAttribute('aria-expanded', 'false');
        }

        button.addEventListener('click', () => (menu.hidden ? open() : close()));
        menu.addEventListener('click', (e) => {
            const del = e.target.closest('[data-delete]');
            if (del) {
                Templates.remove(del.dataset.delete);
                render();
                place();
                return;
            }
            const pick = e.target.closest('.tpl-item');
            if (!pick) return;
            const template = [...Templates.BUILT_IN, ...Templates.getCustom()].find(t => t.id === pick.dataset.id);
            close();
            if (template) onPick(Templates.use(template));
        });
        menu.addEventListener('keydown', (e) => {
            const items = [...menu.querySelectorAll('.tpl-item')];
            const at = items.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); items[(at + 1) % items.length].focus(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); button.focus(); }
        });
        document.addEventListener('mousedown', (e) => {
            if (!menu.contains(e.target) && !button.contains(e.target)) close();
        });
        window.addEventListener('resize', close);
    }

    return { attach };
})();
