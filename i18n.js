/* ===========================================================
   i18n.js — Version française et anglaise
   -----------------------------------------------------------
   Le français est écrit dans la page et dans les scripts.
   L'anglais est centralisé dans i18n-en.js : chaque phrase
   française y a sa traduction (clé = phrase française).
   Phrase qui contient des balises : data-i18n="clé", et la
   traduction HTML est rangée sous "@clé".
   Dans un script : t('Phrase {n}', { n: 3 }).
   =========================================================== */

(function () {
    'use strict';

    const EN = window.I18N_EN || {};
    const KEY = 'yahya-portfolio-lang';
    const root = document.documentElement;
    const ATTRS = ['aria-label', 'title', 'alt', 'placeholder', 'aria-valuetext'];
    const SKIP = 'script, style, noscript, pre, code, [data-no-i18n]';
    const missing = new Set();
    const back = {};      // anglais → français, pour les textes écrits par les scripts
    Object.keys(EN).forEach((fr) => { if (!(EN[fr] in back)) back[EN[fr]] = fr; });
    let lang = root.lang === 'en' ? 'en' : 'fr';

    const clean = (s) => s.replace(/\s+/g, ' ').trim();

    function t(fr, vars) {
        let s = fr;
        if (lang === 'en') {
            if (fr in EN) s = EN[fr];
            else if (/[a-zà-ÿ]{3}/i.test(fr)) missing.add(fr);
        }
        return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
    }

    // Mémorise la version française de chaque texte traduit
    const texts = new WeakMap(), attrs = new WeakMap(), blocks = new WeakMap();

    function one(store, key, now) {
        const seen = store.get(key);
        const src = seen && seen.shown === now ? seen.fr : (lang === 'fr' && back[now]) || now;
        const shown = t(src);
        store.set(key, { fr: src, shown });
        return shown;
    }

    function apply(scope) {
        const el = scope || document.body;
        el.querySelectorAll('[data-i18n]').forEach((n) => {
            if (!blocks.has(n)) blocks.set(n, n.innerHTML);
            const en = EN['@' + n.dataset.i18n];
            if (lang === 'en' && !en) missing.add('@' + n.dataset.i18n);
            n.innerHTML = lang === 'en' && en ? en : blocks.get(n);
        });
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
            acceptNode: (n) => (!n.data.trim() || n.parentElement.closest(SKIP) || n.parentElement.closest('[data-i18n]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
        });
        while (walk.nextNode()) {
            const n = walk.currentNode, now = clean(n.data), next = one(texts, n, now);
            if (next !== now) n.data = n.data.match(/^\s*/)[0] + next + n.data.match(/\s*$/)[0];
        }
        el.querySelectorAll(ATTRS.map((a) => '[' + a + ']').join(',')).forEach((n) => {
            if (n.closest('[data-no-i18n]')) return;
            if (!attrs.has(n)) attrs.set(n, new Map());
            const m = attrs.get(n);
            ATTRS.forEach((a) => {
                const now = n.getAttribute(a);
                if (!now) return;
                const next = one(m, a, now);
                if (next !== now) n.setAttribute(a, next);
            });
        });
    }

    const head = { title: document.title, description: document.querySelector('meta[name="description"]').content };

    function refresh() {
        root.lang = lang;
        document.title = t(head.title);
        document.querySelector('meta[name="description"]').content = t(head.description);
        document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
        apply();
    }

    function set(next) {
        if (next === lang) return;
        lang = next;
        try { localStorage.setItem(KEY, lang); } catch (e) { /* navigation privée */ }
        refresh();
        window.dispatchEvent(new Event('langchange'));
    }

    document.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-lang]');
        if (b) set(b.dataset.lang);
    });

    window.t = t;
    window.I18N = { set, apply, missing, get lang() { return lang; } };
    if (lang === 'en') refresh();
})();
