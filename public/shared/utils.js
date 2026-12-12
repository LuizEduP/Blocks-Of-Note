/* ============================================
   utils.js — Funções utilitárias compartilhadas
   Uso: Utils.escapeHtml('texto')
         Utils.formatDate('2026-06-06')
   ============================================ */

const Utils = (() => {
    'use strict';

    /**
     * Sanitiza string para uso seguro em innerHTML
     * @param {string} str Texto a ser sanitizado
     * @returns {string}
     */
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        // Aspas também: o texto vai muitas vezes dentro de atributos (aria-label, data-id, value)
        return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /**
     * Formata data ISO para o padrão brasileiro (DD/MM/AAAA)
     * @param {string} isoString Data em formato ISO ou YYYY-MM-DD
     * @returns {string}
     */
    function formatDate(isoString) {
        if (!isoString) return '';
        const d = new Date(isoString);
        return d.toLocaleDateString('pt-BR');
    }

    /**
     * Formata data relativa (Hoje, Ontem, X dias atrás, ou data completa)
     * @param {string} isoString Data em formato ISO
     * @returns {string}
     */
    function formatRelativeDate(isoString) {
        if (!isoString) return '';
        const d = new Date(isoString);
        const now = new Date();
        const diff = now - d;
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) return 'Hoje';
        if (days === 1) return 'Ontem';
        if (days < 7) return `${days} dias atrás`;
        return d.toLocaleDateString('pt-BR');
    }

    /**
     * Data local no formato YYYY-MM-DD (o mesmo do <input type="date">).
     * toISOString() usa UTC: no Brasil, depois das 21h ele já devolve o dia seguinte.
     * @param {Date} date
     * @returns {string}
     */
    function toDateKey(date) {
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${date.getFullYear()}-${m}-${d}`;
    }

    /**
     * Pulso curto no próprio elemento para confirmar uma ação (ui.css: .ui-pulse)
     * @param {HTMLElement} el
     */
    function pulse(el) {
        if (!el) return;
        el.classList.remove('ui-pulse');
        void el.offsetWidth; // reinicia a animação se o pulso anterior ainda estiver rodando
        el.classList.add('ui-pulse');
        el.addEventListener('animationend', () => el.classList.remove('ui-pulse'), { once: true });
    }

    /**
     * Troca o ícone de um botão (.ui-swap) por alguns instantes, com desfoque
     * @param {HTMLElement} el Elemento que contém o .ui-swap
     * @param {number} ms Quanto tempo o segundo ícone fica visível
     */
    function swapIcon(el, ms = 1400) {
        if (!el) return;
        el.classList.add('is-swapped');
        clearTimeout(el._swapTimer);
        el._swapTimer = setTimeout(() => el.classList.remove('is-swapped'), ms);
    }

    return {
        escapeHtml,
        formatDate,
        formatRelativeDate,
        toDateKey,
        pulse,
        swapIcon,
    };
})();
