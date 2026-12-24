/* ===========================================================
   PORTFOLIO — YAHYA AZZABI
   script.js — Comportements communs à toute la page
   -----------------------------------------------------------
   1. Thème clair / sombre        4. Visionneuse des visuels
   2. Menu mobile                 5. Liens vers les fiches projet
   3. Défilement : barre, lien    6. Apparitions progressives
      actif, progression
   =========================================================== */

(function () {
    'use strict';

    const root = document.documentElement;
    const $ = (id) => document.getElementById(id);
    const t = window.t || ((s) => s);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');


    /* ====== 1. Thème clair / sombre ========================
       Le premier affichage est réglé dans l'en-tête de la page
       (préférence enregistrée, sinon celle du système). */

    const THEME_KEY = 'yahya-portfolio-theme';

    function setTheme(theme) {
        if (theme === 'light') root.setAttribute('data-theme', 'light');
        else root.removeAttribute('data-theme');
        try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* navigation privée */ }
    }

    $('theme-toggle').addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        if (document.startViewTransition && !reduced.matches) document.startViewTransition(() => setTheme(next));
        else setTheme(next);
    });


    /* ====== 2. Menu mobile ================================= */

    const burger = $('nav-burger'), menu = $('nav-menu');

    function setMenu(open) {
        burger.classList.toggle('open', open);
        menu.classList.toggle('open', open);
        burger.setAttribute('aria-expanded', String(open));
    }
    burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('click', (e) => { if (!menu.contains(e.target) && !burger.contains(e.target)) setMenu(false); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); burger.focus(); }
    });


    /* ====== 3. Défilement ================================== */

    const navbar = $('navbar'), links = menu.querySelectorAll('.nav-link'), backToTop = $('back-to-top'), progress = $('progress');
    const sections = Array.from(document.querySelectorAll('section[id]'));

    function onScroll() {
        const y = window.scrollY, max = root.scrollHeight - window.innerHeight;
        navbar.classList.toggle('scrolled', y > 30);
        backToTop.classList.toggle('visible', y > 900 && y < max - 160);
        progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;

        let current = sections[0].id;
        for (const s of sections) if (s.offsetTop - 120 <= y) current = s.id;
        // Tout en bas de page, la dernière section est la section active
        if (y >= max - 4) current = sections[sections.length - 1].id;
        links.forEach((a) => {
            // « Parcours » regroupe plusieurs sections (attribut data-covers)
            const on = (a.dataset.covers || a.getAttribute('href').slice(1)).split(' ').includes(current);
            a.classList.toggle('active', on);
            if (on) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
    }

    let ticking = false;
    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { onScroll(); ticking = false; });
    }, { passive: true });
    onScroll();

    const toTop = () => window.scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
    backToTop.addEventListener('click', toTop);
    $('foot-top').addEventListener('click', toTop);


    /* ====== 4. Visionneuse : agrandir les visuels des projets */

    (function () {
        const images = document.querySelectorAll('.project-media-item img');
        if (!images.length || typeof HTMLDialogElement === 'undefined') return;
        const dialog = document.createElement('dialog');
        dialog.className = 'lightbox';
        dialog.setAttribute('aria-label', t('Visuel agrandi'));
        dialog.innerHTML = `<button type="button" class="lightbox-close" aria-label="${t('Fermer')}">×</button><img alt=""><p class="lightbox-caption"></p>`;
        document.body.appendChild(dialog);
        const big = dialog.querySelector('img'), caption = dialog.querySelector('.lightbox-caption');

        images.forEach((img) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'project-media-zoom';
            btn.title = t('Agrandir');
            img.replaceWith(btn);
            btn.appendChild(img);
            btn.addEventListener('click', () => {
                const text = btn.parentElement.querySelector('figcaption');
                big.src = img.src;
                big.alt = img.alt;
                caption.textContent = text ? text.textContent.trim() : '';
                dialog.showModal();
            });
        });
        dialog.addEventListener('click', (e) => { if (e.target !== big && e.target !== caption) dialog.close(); });
    })();


    /* ====== 5. Liens vers les fiches projet ================ */

    // Sans prise en charge des fiches, le lien mène à la section Projets
    document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[data-open]');
        if (!a || e.defaultPrevented || !window.ouvrirFicheProjet) return;
        e.preventDefault();
        window.ouvrirFicheProjet(a.dataset.open);
    });


    /* ====== 6. Apparitions progressives ==================== */

    const blocks = document.querySelectorAll('.head, .about-text > *:not(.head), .lab-tabs, .xp-scene, .xp-body, .edu-map, .hob, .contact-cta, .contact-list, .term');
    if (!reduced.matches && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            entries.filter((e) => e.isIntersecting).forEach((e, i) => {
                e.target.style.transitionDelay = Math.min(i * 70, 280) + 'ms';
                e.target.classList.add('visible');
                io.unobserve(e.target);
                setTimeout(() => { e.target.classList.remove('reveal', 'visible'); e.target.style.transitionDelay = ''; }, 1200);
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
        blocks.forEach((el) => { el.classList.add('reveal'); io.observe(el); });
    }

    $('year').textContent = new Date().getFullYear();

    console.log('%c> Yahya Azzabi', 'color:#22e6f3;font-weight:bold;font-family:monospace', '\n' + t('Disponible pour un stage dès février 2027 :') + ' yahyaazzabi11@gmail.com');
})();
