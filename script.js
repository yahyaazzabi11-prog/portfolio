/* ===========================================================
   PORTFOLIO — YAHYA AZZABI
   script.js
   -----------------------------------------------------------
   - Toggle thème clair / sombre (avec persistance)
   - Menu mobile (burger)
   - Barre de navigation : effet de scroll + lien actif
   - Bouton "retour en haut"
   - Apparitions progressives au scroll (IntersectionObserver)
   =========================================================== */

(function () {
    'use strict';

    /* -------------------------------------------------------
       1. THÈME CLAIR / SOMBRE
       Stocké dans localStorage. Respecte la préférence système
       au premier chargement si rien n'est encore enregistré.
       ------------------------------------------------------- */

    const THEME_KEY = 'yahya-portfolio-theme';
    const themeToggle = document.getElementById('theme-toggle');
    const root = document.documentElement;

    function getInitialTheme() {
        const stored = localStorage.getItem(THEME_KEY);
        if (stored === 'light' || stored === 'dark') return stored;

        // Fallback : préférence système
        return window.matchMedia('(prefers-color-scheme: light)').matches
            ? 'light'
            : 'dark';
    }

    function applyTheme(theme) {
        if (theme === 'light') {
            root.setAttribute('data-theme', 'light');
        } else {
            root.removeAttribute('data-theme');
        }
        localStorage.setItem(THEME_KEY, theme);
    }

    applyTheme(getInitialTheme());

    themeToggle.addEventListener('click', () => {
        const current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        applyTheme(current === 'light' ? 'dark' : 'light');
    });


    /* -------------------------------------------------------
       2. MENU MOBILE
       Burger + fermeture automatique au clic sur un lien.
       ------------------------------------------------------- */

    const burger  = document.getElementById('nav-burger');
    const navMenu = document.getElementById('nav-menu');

    burger.addEventListener('click', () => {
        burger.classList.toggle('open');
        navMenu.classList.toggle('open');
    });

    // Fermer le menu en cliquant sur un lien
    navMenu.querySelectorAll('.nav-link').forEach((link) => {
        link.addEventListener('click', () => {
            burger.classList.remove('open');
            navMenu.classList.remove('open');
        });
    });

    // Fermer si l'utilisateur clique en dehors
    document.addEventListener('click', (e) => {
        if (!navMenu.contains(e.target) && !burger.contains(e.target)) {
            burger.classList.remove('open');
            navMenu.classList.remove('open');
        }
    });


    /* -------------------------------------------------------
       3. NAVBAR : effet "scrolled" + lien actif
       ------------------------------------------------------- */

    const navbar      = document.getElementById('navbar');
    const navLinks    = navMenu.querySelectorAll('.nav-link');
    const backToTop   = document.getElementById('back-to-top');

    // Sections suivies pour le surlignage du lien actif
    const sections = Array.from(document.querySelectorAll('section[id]'));

    function onScroll() {
        const y = window.scrollY;

        // Effet de fond / ombre quand on quitte le haut
        navbar.classList.toggle('scrolled', y > 30);

        // Bouton retour en haut visible après 400px
        backToTop.classList.toggle('visible', y > 400);

        // Lien actif : on cherche la section la plus proche du haut
        // (avec une marge pour la navbar fixe)
        const offset = 120;
        let current = sections[0].id;

        for (const section of sections) {
            if (section.offsetTop - offset <= y) {
                current = section.id;
            }
        }

        navLinks.forEach((link) => {
            const target = link.getAttribute('href').slice(1);
            link.classList.toggle('active', target === current);
        });
    }

    // Throttle léger via requestAnimationFrame
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                onScroll();
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });

    // État initial au chargement
    onScroll();


    /* -------------------------------------------------------
       4. BOUTON "RETOUR EN HAUT"
       ------------------------------------------------------- */

    backToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });


    /* -------------------------------------------------------
       5. APPARITIONS AU SCROLL (IntersectionObserver)
       On marque les blocs à révéler, puis on les observe.
       ------------------------------------------------------- */

    // Sélecteurs des blocs à animer
    const revealSelectors = [
        '.section-header',
        '.about-text > p',
        '.about-facts',
        '.skill-category',
        '.timeline-item',
        '.exp-card',
        '.project-card',
        '.interest-card',
        '.contact-intro',
        '.contact-card'
    ];

    const revealEls = document.querySelectorAll(revealSelectors.join(','));
    revealEls.forEach((el) => el.classList.add('reveal'));

    // Si l'utilisateur a demandé "reduced motion", on affiche tout
    // immédiatement et on n'utilise pas d'observer
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion || !('IntersectionObserver' in window)) {
        revealEls.forEach((el) => el.classList.add('visible'));
    } else {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry, idx) => {
                if (entry.isIntersecting) {
                    // Léger décalage entre éléments d'un même bloc
                    const siblings = entry.target.parentElement
                        ? Array.from(entry.target.parentElement.children).filter((c) =>
                              c.classList.contains('reveal')
                          )
                        : [];
                    const position = Math.max(siblings.indexOf(entry.target), 0);
                    entry.target.style.transitionDelay = `${Math.min(position * 80, 400)}ms`;

                    entry.target.classList.add('visible');
                    io.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.12,
            rootMargin: '0px 0px -40px 0px'
        });

        revealEls.forEach((el) => io.observe(el));
    }


    /* -------------------------------------------------------
       6. DEFENSE LÉGÈRE : log discret en console
       Sympa pour les recruteurs un peu curieux qui ouvrent
       les outils de développement (vu plusieurs fois sur des
       portfolios d'ingés que j'admire).
       ------------------------------------------------------- */

    if (typeof console !== 'undefined' && console.log) {
        console.log(
            '%c> Yahya AZZABI ',
            'color:#22d3ee; font-weight:bold; font-family:monospace;',
            '\nDispo pour un échange : yahyaazzabi11@gmail.com'
        );
        console.log(
            '%c[HINT]%c Try clicking anywhere in the hero — Agent Y-1 will navigate to your waypoint 🤖',
            'color:#f59e0b; font-family:monospace;',
            'color:#a3b1c6; font-family:monospace;'
        );
    }


    /* -------------------------------------------------------
       7. AGENT ROBOTIQUE Y-1 (Hero)
       -------------------------------------------------------
       Un robot autonome évolue dans le Hero :
         - Émet un lidar 120° (24 rayons, portée 220 px)
         - Détecte les blocs de texte comme obstacles
         - Navigue autonomement vers des waypoints aléatoires
         - Clic dans le Hero → nouveau waypoint utilisateur
       Respect de prefers-reduced-motion : image statique.
       ------------------------------------------------------- */

    (function initRobot() {
        const canvas = document.getElementById('scope-canvas');
        if (!canvas) return;

        const heroSection = document.getElementById('hero');
        const ctx = canvas.getContext('2d');
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // ---- Configuration ----
        const CFG = {
            radius: 9,
            maxSpeed: 1.35,
            rayCount: 24,
            raySpread: Math.PI * (120 / 180),  // 120°
            rayMax: 220,
            trailMax: 45,
            arriveDist: 22,
            avoidDist: 82
        };

        // ---- État robot ----
        const robot = {
            x: 100, y: 100,
            vx: 0, vy: 0,
            heading: 0,
            target: null,
            rayHits: [],
            trail: [],
            detected: 0,
            userGuided: false,   // vrai brièvement après clic utilisateur
            userGuidedTimer: 0
        };

        let W = 0, H = 0, DPR = 1;
        let obstacles = [];

        function resize() {
            const rect = heroSection.getBoundingClientRect();
            W = rect.width;
            H = rect.height;
            DPR = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width  = W * DPR;
            canvas.height = H * DPR;
            canvas.style.width  = W + 'px';
            canvas.style.height = H + 'px';
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

            // Position initiale : coin haut-gauche libre
            if (robot.x === 100 && robot.y === 100) {
                robot.x = Math.min(80, W * 0.10);
                robot.y = Math.min(140, H * 0.20);
            }
            updateObstacles();
        }

        function updateObstacles() {
            const selectors = [
                '.hero-status',
                '.hero-title',
                '.hero-subtitle',
                '.hero-tags',
                '.hero-description',
                '.hero-actions',
                '.hero-card',
                '.scroll-indicator',
                '.scope-status',
                '.scope-measure',
                '.scope-controls'
            ];
            const heroRect = heroSection.getBoundingClientRect();
            obstacles = [];
            selectors.forEach((sel) => {
                const el = heroSection.querySelector(sel);
                if (!el) return;
                const r = el.getBoundingClientRect();
                if (r.width < 4 || r.height < 4) return;
                const pad = 8;
                obstacles.push({
                    x: r.left - heroRect.left - pad,
                    y: r.top  - heroRect.top  - pad,
                    w: r.width  + pad * 2,
                    h: r.height + pad * 2
                });
            });
        }

        // Slab method : distance du rayon (rx,ry)+(dx,dy) au rectangle
        function rayRectDist(rx, ry, dx, dy, x, y, w, h) {
            const invDx = dx === 0 ? 1e10 : 1 / dx;
            const invDy = dy === 0 ? 1e10 : 1 / dy;
            let t1 = (x - rx) * invDx;
            let t2 = (x + w - rx) * invDx;
            let t3 = (y - ry) * invDy;
            let t4 = (y + h - ry) * invDy;
            const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
            const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
            if (tmax < 0 || tmin > tmax) return Infinity;
            return tmin > 0 ? tmin : Infinity;
        }

        function raycast(rx, ry, dx, dy, maxDist) {
            let closest = maxDist;
            for (const o of obstacles) {
                const d = rayRectDist(rx, ry, dx, dy, o.x, o.y, o.w, o.h);
                if (d < closest) closest = d;
            }
            return closest;
        }

        function pointInObstacles(px, py) {
            for (const o of obstacles) {
                if (px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h) return true;
            }
            return false;
        }

        function pickRandomTarget() {
            for (let i = 0; i < 40; i++) {
                const x = 30 + Math.random() * (W - 60);
                const y = 30 + Math.random() * (H - 60);
                if (!pointInObstacles(x, y)) return { x, y };
            }
            return { x: W * 0.10, y: H * 0.85 };
        }

        function lerpAngle(a, b, t) {
            let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            return a + diff * t;
        }

        function step() {
            // Cible : nouvelle si atteinte ou inexistante
            if (!robot.target ||
                Math.hypot(robot.target.x - robot.x, robot.target.y - robot.y) < CFG.arriveDist) {
                robot.target = pickRandomTarget();
                if (robot.userGuidedTimer > 0) robot.userGuidedTimer = 0;
            }

            // Décrémenter timer de guidage utilisateur
            if (robot.userGuidedTimer > 0) {
                robot.userGuidedTimer--;
                if (robot.userGuidedTimer === 0) robot.userGuided = false;
            }

            // Lancer les rayons lidar
            robot.rayHits = [];
            let detectedCount = 0;
            const half = CFG.raySpread / 2;
            for (let i = 0; i < CFG.rayCount; i++) {
                const t = i / (CFG.rayCount - 1);
                const angle = robot.heading - half + t * CFG.raySpread;
                const dx = Math.cos(angle);
                const dy = Math.sin(angle);
                const dist = raycast(robot.x, robot.y, dx, dy, CFG.rayMax);
                robot.rayHits.push({
                    angle, dist,
                    x: robot.x + dx * dist,
                    y: robot.y + dy * dist,
                    hit: dist < CFG.rayMax
                });
                if (dist < CFG.rayMax * 0.7) detectedCount++;
            }
            robot.detected = detectedCount;

            // Force attractive vers la cible (normalisée)
            let ax = robot.target.x - robot.x;
            let ay = robot.target.y - robot.y;
            const am = Math.hypot(ax, ay) || 1;
            ax /= am; ay /= am;

            // Force répulsive : somme des rayons proches
            let rx = 0, ry = 0;
            for (const r of robot.rayHits) {
                if (r.dist < CFG.avoidDist) {
                    const s = (CFG.avoidDist - r.dist) / CFG.avoidDist;
                    rx -= Math.cos(r.angle) * s * s;
                    ry -= Math.sin(r.angle) * s * s;
                }
            }

            // Mélange
            const fx = ax * 0.7 + rx * 1.8;
            const fy = ay * 0.7 + ry * 1.8;
            const desired = Math.atan2(fy, fx);
            robot.heading = lerpAngle(robot.heading, desired, 0.09);

            // Vitesse : ralentit près des obstacles
            const repelMag = Math.min(Math.hypot(rx, ry), 1);
            const speed = Math.max(0.35, CFG.maxSpeed * (1 - repelMag * 0.5));
            robot.vx = Math.cos(robot.heading) * speed;
            robot.vy = Math.sin(robot.heading) * speed;

            // Position tentative
            let nx = robot.x + robot.vx;
            let ny = robot.y + robot.vy;

            // Anti-blocage : si dans un obstacle, on rebrousse doucement
            if (pointInObstacles(nx, ny)) {
                robot.heading += (Math.random() - 0.5) * 0.9;
                nx = robot.x - robot.vx * 0.6;
                ny = robot.y - robot.vy * 0.6;
                robot.target = pickRandomTarget();
            }

            // Rebond sur bords
            const m = 12;
            if (nx < m)         { nx = m;     robot.heading = Math.PI - robot.heading; }
            if (nx > W - m)     { nx = W - m; robot.heading = Math.PI - robot.heading; }
            if (ny < m)         { ny = m;     robot.heading = -robot.heading; }
            if (ny > H - m)     { ny = H - m; robot.heading = -robot.heading; }

            robot.x = nx;
            robot.y = ny;

            // Trace
            robot.trail.push({ x: robot.x, y: robot.y });
            if (robot.trail.length > CFG.trailMax) robot.trail.shift();
        }

        function themeColors() {
            const light = document.documentElement.getAttribute('data-theme') === 'light';
            return light ? {
                grid:      'rgba(15, 23, 41, 0.05)',
                gridStrong:'rgba(15, 23, 41, 0.10)',
                body:      '#0891b2',
                bodyHalo:  'rgba(8, 145, 178, 0.35)',
                ray:       'rgba(8, 145, 178, 0.10)',
                rayLine:   'rgba(8, 145, 178, 0.28)',
                hit:       '#0891b2',
                trail:     'rgba(8, 145, 178, 0.6)',
                target:    '#f59e0b',
                userTarget:'#22d3ee'
            } : {
                grid:      'rgba(255, 255, 255, 0.035)',
                gridStrong:'rgba(255, 255, 255, 0.075)',
                body:      '#22d3ee',
                bodyHalo:  'rgba(34, 211, 238, 0.55)',
                ray:       'rgba(34, 211, 238, 0.09)',
                rayLine:   'rgba(34, 211, 238, 0.22)',
                hit:       '#22d3ee',
                trail:     'rgba(34, 211, 238, 0.55)',
                target:    '#f59e0b',
                userTarget:'#22d3ee'
            };
        }

        function drawGrid(c) {
            const s = 48;
            ctx.strokeStyle = c.grid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = 0; x <= W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
            for (let y = 0; y <= H; y += s) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
            ctx.stroke();
        }

        function drawLidarCone(c) {
            // Remplissage cône lidar
            ctx.fillStyle = c.ray;
            ctx.beginPath();
            ctx.moveTo(robot.x, robot.y);
            for (const r of robot.rayHits) ctx.lineTo(r.x, r.y);
            ctx.closePath();
            ctx.fill();

            // Traits fins des rayons touchés
            ctx.strokeStyle = c.rayLine;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            for (const r of robot.rayHits) {
                if (r.hit) {
                    ctx.moveTo(robot.x, robot.y);
                    ctx.lineTo(r.x, r.y);
                }
            }
            ctx.stroke();

            // Points d'impact
            ctx.fillStyle = c.hit;
            for (const r of robot.rayHits) {
                if (r.hit) {
                    ctx.beginPath();
                    ctx.arc(r.x, r.y, 1.7, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        function drawTrail(c) {
            ctx.strokeStyle = c.trail;
            ctx.lineWidth = 1;
            ctx.lineCap = 'round';
            for (let i = 1; i < robot.trail.length; i++) {
                const alpha = i / robot.trail.length;
                ctx.globalAlpha = alpha * 0.55;
                ctx.beginPath();
                ctx.moveTo(robot.trail[i - 1].x, robot.trail[i - 1].y);
                ctx.lineTo(robot.trail[i].x, robot.trail[i].y);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        function drawTarget(c) {
            if (!robot.target) return;
            const color = robot.userGuided ? c.userTarget : c.target;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;
            ctx.setLineDash([2, 3]);
            ctx.beginPath();
            ctx.arc(robot.target.x, robot.target.y, 9, 0, Math.PI * 2);
            ctx.moveTo(robot.target.x - 13, robot.target.y);
            ctx.lineTo(robot.target.x + 13, robot.target.y);
            ctx.moveTo(robot.target.x, robot.target.y - 13);
            ctx.lineTo(robot.target.x, robot.target.y + 13);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        function drawRobot(c, t) {
            // Halo pulsant
            const pulse = 0.5 + Math.sin(t * 0.006) * 0.5;
            ctx.fillStyle = c.bodyHalo;
            ctx.globalAlpha = 0.25 * pulse;
            ctx.beginPath();
            ctx.arc(robot.x, robot.y, CFG.radius + 5 + pulse * 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            // Corps
            ctx.fillStyle = c.body;
            ctx.strokeStyle = c.bodyHalo;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(robot.x, robot.y, CFG.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Indicateur de direction
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(robot.x, robot.y);
            ctx.lineTo(
                robot.x + Math.cos(robot.heading) * (CFG.radius - 1),
                robot.y + Math.sin(robot.heading) * (CFG.radius - 1)
            );
            ctx.stroke();
        }

        // Refs HUD
        const posEl  = document.getElementById('scope-pos');
        const hdgEl  = document.getElementById('scope-hdg');
        const velEl  = document.getElementById('scope-vel');
        const obstEl = document.getElementById('scope-obst');
        const modeLbl = document.getElementById('scope-mode-label');

        let hudTick = 0;
        function updateHUD() {
            if (posEl)  posEl.textContent  = '(' + robot.x.toFixed(0) + ', ' + robot.y.toFixed(0) + ')';
            const deg = ((robot.heading * 180 / Math.PI) % 360 + 360) % 360;
            if (hdgEl)  hdgEl.textContent  = deg.toFixed(0) + '°';
            const v = Math.hypot(robot.vx, robot.vy);
            if (velEl)  velEl.textContent  = v.toFixed(2) + ' m/s';
            if (obstEl) obstEl.textContent = robot.detected + ' detected';
            if (modeLbl) {
                modeLbl.textContent = robot.userGuided
                    ? 'MODE: MANUAL · WAYPOINT SET'
                    : 'MODE: AUTO · LIDAR 120°';
            }
        }

        function frame(t) {
            step();
            const c = themeColors();
            ctx.clearRect(0, 0, W, H);
            drawGrid(c);
            drawLidarCone(c);
            drawTrail(c);
            drawTarget(c);
            drawRobot(c, t);

            hudTick++;
            if (hudTick % 5 === 0) updateHUD();

            requestAnimationFrame(frame);
        }

        // === Clic dans le Hero : nouveau waypoint ===
        heroSection.addEventListener('click', (e) => {
            // On ignore les clics sur les éléments interactifs (boutons, liens)
            let el = e.target;
            while (el && el !== heroSection) {
                const tag = el.tagName;
                if (tag === 'A' || tag === 'BUTTON') return;
                if (el.classList && (el.classList.contains('scope-status')
                                  || el.classList.contains('scope-measure')
                                  || el.classList.contains('scope-controls'))) return;
                el = el.parentNode;
            }
            const rect = heroSection.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            if (pointInObstacles(x, y)) return;
            robot.target = { x, y };
            robot.userGuided = true;
            robot.userGuidedTimer = 600;  // ~10 s
        });

        // === Bootstrap ===
        resize();
        window.addEventListener('resize', () => resize(), { passive: true });
        window.addEventListener('load', () => setTimeout(resize, 60), { once: true });

        if (prefersReduced) {
            step();
            const c = themeColors();
            drawGrid(c); drawLidarCone(c); drawTarget(c); drawRobot(c, 0);
            updateHUD();
        } else {
            requestAnimationFrame(frame);
        }
    })();


    /* -------------------------------------------------------
       8. PROJETS : DÉTAILS AU CLIC (accordion)
       -------------------------------------------------------
       - Chaque carte projet démarre en mode résumé
       - Clic sur une carte -> affiche les blocs détaillés
       - Une seule carte ouverte à la fois pour garder la lisibilité
       ------------------------------------------------------- */

    (function initProjectCardsAccordion() {
        const cards = Array.from(document.querySelectorAll('.project-card'));
        if (!cards.length) return;

        function setCardState(card, isOpen) {
            card.classList.toggle('open', isOpen);
            card.setAttribute('aria-expanded', String(isOpen));
            const btn = card.querySelector('.project-toggle');
            if (btn) btn.textContent = isOpen ? 'Masquer details' : 'Voir details';
        }

        function closeOtherCards(current) {
            cards.forEach((card) => {
                if (card !== current) setCardState(card, false);
            });
        }

        cards.forEach((card) => {
            if (!card.querySelector('.project-block')) return;

            card.classList.add('project-collapsible');
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');

            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'project-toggle';
            toggle.textContent = 'Voir details';
            toggle.setAttribute('aria-label', 'Afficher les details du projet');
            card.appendChild(toggle);

            setCardState(card, false);

            function toggleCard() {
                const willOpen = !card.classList.contains('open');
                closeOtherCards(card);
                setCardState(card, willOpen);
            }

            card.addEventListener('click', (e) => {
                // Evite de casser les futurs liens internes d'une carte
                if (e.target.closest('a, input, textarea, select, label')) return;
                // Evite de refermer la carte quand on interagit avec le contenu détaillé
                if (e.target.closest('.project-block') && !e.target.closest('.project-toggle')) return;
                if (window.getSelection && window.getSelection().toString().trim()) return;
                toggleCard();
            });

            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleCard();
                }
            });
        });
    })();


    /* -------------------------------------------------------
       9. MINI-RADAR PERSISTANT + SECTIONS SCANNÉES
       -------------------------------------------------------
       - HUD flottant en bas-gauche visible partout
       - Radar circulaire avec sweep + blips aléatoires
       - Affiche la section courante + % de zone explorée
       - Marque chaque .section-header comme "SCANNED" à l'entrée
       ------------------------------------------------------- */

    (function initMissionHUD() {
        const hud = document.getElementById('mission-hud');
        const radar = document.getElementById('mission-radar');
        if (!hud || !radar) return;

        const rctx = radar.getContext('2d');
        const SIZE = radar.width;   // 72 (ou 52 sur mobile via CSS scale)
        const cx = SIZE / 2, cy = SIZE / 2;
        const R  = SIZE / 2 - 4;

        const sectorEl = document.getElementById('mission-sector');
        const progEl   = document.getElementById('mission-progress');
        const barEl    = document.getElementById('mission-bar-fill');

        const NAMES = {
            hero: 'HERO',
            about: 'À PROPOS',
            skills: 'COMPÉTENCES',
            education: 'FORMATION',
            experience: 'EXPÉRIENCES',
            projects: 'PROJETS',
            interests: 'INTÉRÊTS',
            contact: 'CONTACT'
        };

        let sweep = 0;
        let blips = [];

        function themeC() {
            const light = document.documentElement.getAttribute('data-theme') === 'light';
            return light ? {
                bg: 'rgba(15, 23, 41, 0.04)',
                grid: 'rgba(15, 23, 41, 0.14)',
                sweepFill: 'rgba(8, 145, 178, 0.28)',
                sweepEdge: '#0891b2',
                blip: '#0891b2'
            } : {
                bg: 'rgba(255, 255, 255, 0.02)',
                grid: 'rgba(255, 255, 255, 0.10)',
                sweepFill: 'rgba(34, 211, 238, 0.28)',
                sweepEdge: '#22d3ee',
                blip: '#22d3ee'
            };
        }

        function drawRadar() {
            const c = themeC();
            rctx.clearRect(0, 0, SIZE, SIZE);

            // Disque de fond
            rctx.fillStyle = c.bg;
            rctx.beginPath();
            rctx.arc(cx, cy, R, 0, Math.PI * 2);
            rctx.fill();

            // Anneaux
            rctx.strokeStyle = c.grid;
            rctx.lineWidth = 1;
            [R * 0.33, R * 0.66, R].forEach((r) => {
                rctx.beginPath();
                rctx.arc(cx, cy, r, 0, Math.PI * 2);
                rctx.stroke();
            });
            // Croix
            rctx.beginPath();
            rctx.moveTo(cx - R, cy); rctx.lineTo(cx + R, cy);
            rctx.moveTo(cx, cy - R); rctx.lineTo(cx, cy + R);
            rctx.stroke();

            // Balayage sweep
            sweep += 0.028;
            const sweepWidth = Math.PI * 0.32;
            rctx.fillStyle = c.sweepFill;
            rctx.beginPath();
            rctx.moveTo(cx, cy);
            rctx.arc(cx, cy, R, sweep - sweepWidth, sweep);
            rctx.closePath();
            rctx.fill();

            // Ligne principale du sweep
            rctx.strokeStyle = c.sweepEdge;
            rctx.lineWidth = 1.3;
            rctx.beginPath();
            rctx.moveTo(cx, cy);
            rctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
            rctx.stroke();

            // Blips aléatoires
            if (Math.random() < 0.025) {
                blips.push({
                    angle: Math.random() * Math.PI * 2,
                    dist: R * (0.28 + Math.random() * 0.65),
                    life: 1
                });
            }
            blips = blips.filter((b) => {
                b.life -= 0.012;
                if (b.life <= 0) return false;
                rctx.fillStyle = c.blip;
                rctx.globalAlpha = b.life;
                rctx.beginPath();
                rctx.arc(cx + Math.cos(b.angle) * b.dist,
                         cy + Math.sin(b.angle) * b.dist,
                         1.7, 0, Math.PI * 2);
                rctx.fill();
                rctx.globalAlpha = 1;
                return true;
            });

            requestAnimationFrame(drawRadar);
        }

        // Section actuelle + progression
        function updateSector() {
            const active = document.querySelector('.nav-link.active');
            if (active) {
                const id = active.getAttribute('href').slice(1);
                const name = NAMES[id] || id.toUpperCase();
                if (sectorEl.textContent !== name) sectorEl.textContent = name;
            }
            const scrollMax = document.documentElement.scrollHeight - window.innerHeight;
            const pct = scrollMax > 0
                ? Math.min(100, Math.round((window.scrollY / scrollMax) * 100))
                : 0;
            progEl.textContent = pct + '%';
            barEl.style.width = pct + '%';
        }

        window.addEventListener('scroll', updateSector, { passive: true });
        updateSector();

        // Apparition différée
        setTimeout(() => hud.classList.add('visible'), 900);

        // === SCANNED : marque chaque section-header au passage ===
        const headers = document.querySelectorAll('.section-header');
        if ('IntersectionObserver' in window && headers.length) {
            const scanObs = new IntersectionObserver((entries) => {
                entries.forEach((e) => {
                    if (e.isIntersecting) {
                        e.target.classList.add('scanned');
                    }
                });
            }, { threshold: 0.35 });
            headers.forEach((h) => scanObs.observe(h));
        }

        drawRadar();
    })();

})();
