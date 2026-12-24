/* ===========================================================
   experience.js — Section Expériences
   -----------------------------------------------------------
   Une ligne électrique relie les deux stages et s'allume avec
   le défilement. Les scènes sont des illustrations SVG
   originales, les deux démonstrations utilisent des valeurs
   fictives. Rien ne tourne hors écran.
   =========================================================== */

(function () {
    'use strict';

    const section = document.getElementById('experience');
    if (!section) return;
    const $ = (id) => document.getElementById(id);
    const t = window.t || ((s) => s);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    const items = Array.from(section.querySelectorAll('.xp-item'));


    /* ====== 1. Éléments de dessin ========================== */

    const sag = (x1, y1, x2, y2, d) => `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + d * 2} ${x2} ${y2}`;
    // Chaîne d'isolateurs verticale
    const insulator = (x, y, n, w) => `<path class="s-line" d="M${x} ${y - 4}v${n * 6 + 8}"/>` + range(n, (i) => `<rect class="s-glass" x="${x - w}" y="${y + i * 6}" width="${w * 2}" height="3.600" rx="1.800"/>`);
    // Poteau en treillis
    function lattice(x, y, w, h, n) {
        const s = h / n;
        return `<path class="s-steel" d="M${x} ${y}v${h}M${x + w} ${y}v${h}` + range(n, (i) => `M${x} ${y + i * s}l${w} ${s}M${x + w} ${y + i * s}l${-w} ${s}M${x} ${y + i * s}h${w}`) + '"/>';
    }
    const backdrop = (id) => `
        <defs>
            <linearGradient id="${id}-sky" x2="0" y2="1"><stop class="g1"/><stop class="g2" offset=".78"/></linearGradient>
            <radialGradient id="${id}-glow"><stop stop-color="var(--x-glow)" stop-opacity=".55"/><stop offset="1" stop-color="var(--x-glow)" stop-opacity="0"/></radialGradient>
            <linearGradient id="${id}-body" x2="0" y2="1"><stop stop-color="var(--x-b1)"/><stop offset=".55" stop-color="var(--x-b2)"/><stop offset="1" stop-color="var(--x-b3)"/></linearGradient>
        </defs>
        <rect width="760" height="500" fill="url(#${id}-sky)"/>
        <ellipse cx="430" cy="392" rx="470" ry="150" fill="url(#${id}-glow)"/>`;


    /* ====== 2. ONCF : voie ferrée, caténaire, sous-station = */

    function sceneOncf() {
        const windows = (x, n) => range(n, (i) => `<rect class="s-win" x="${x + i * 25}" y="306" width="18" height="19" rx="3"/>`);
        const masts = [70, 262, 454];
        return `<svg viewBox="0 0 760 500" preserveAspectRatio="xMidYMid slice">${backdrop('a')}
        <path class="s-hill2" d="M0 372L90 332l70 22 110-50 96 44 84-26 110 40 90-34 110 30v90H0z"/>
        <path class="s-hill" d="M0 392l130-26 120 14 150-30 140 26 220-22v60H0z"/>
        <g>${lattice(520, 206, 15, 186, 8)}${lattice(722, 206, 15, 186, 8)}<path class="s-steel" d="M514 206h230M514 220h230${range(14, (i) => `M${520 + i * 16} 206l8 14l8-14`)}"/>
            ${[566, 622, 678].map((x) => insulator(x, 226, 5, 6)).join('')}
            <path class="s-wire" d="M566 262C566 272 586 268 588 274M622 262v10M678 262C678 272 654 268 652 274"/>
            ${[588, 620, 652].map((x) => insulator(x, 278, 4, 5)).join('')}
            <rect class="s-tank" x="566" y="306" width="108" height="80" rx="4"/><rect class="s-tank2" x="580" y="292" width="0" height="0"/>
            <path class="s-fin" d="${range(9, (i) => `M${576 + i * 11} 318v56`)}"/>
            <rect class="s-tank2" x="686" y="330" width="34" height="56" rx="3"/><path class="s-fin" d="M692 340h22M692 347h22M692 354h22"/><circle class="s-ok" cx="703" cy="371" r="3"/>
            <path class="s-fence" d="M496 366h264M496 386h264${range(23, (i) => `M${500 + i * 12} 360v32`)}"/></g>
        <path class="s-ground" d="M0 392h760v108H0z"/>
        <path class="s-ballast" d="M0 404l760 0v26H0z"/><path class="s-sleeper" d="${range(32, (i) => `M${i * 24 + 4} 408h14`)}"/><path class="s-rail" d="M0 402h760"/>
        <path class="s-ballast" d="M0 452h760v30H0z"/><path class="s-sleeper" d="${range(24, (i) => `M${i * 33 + 6} 457h20`)}"/><path class="s-rail" d="M0 449h760"/>
        ${masts.map((x) => `<path class="s-mast" d="M${x} 186V404"/><path class="s-steel" d="M${x} 212h66M${x} 250l66-38M${x} 246h72"/><rect class="s-glass" x="${x + 9}" y="208.500" width="17" height="7" rx="3"/><rect class="s-glass" x="${x + 9}" y="242.500" width="17" height="7" rx="3"/>`).join('')}
        <path class="s-wire" d="${sag(-56, 212, 136, 212, 9)}${sag(136, 212, 328, 212, 9)}${sag(328, 212, 520, 212, 9)}M520 212L566 224M-10 248h780" id="a-wire"/>
        <path class="s-wire" d="${range(3, (k) => range(6, (i) => { const u = (i + 1) / 7, x = -56 + k * 192 + u * 192; return `M${x} ${212 + 9 * 4 * u * (1 - u)}V248`; }))}"/>
        <g id="a-train">
            <path class="s-panto" d="M184 284h28M198 284l20-17-24-18M182 249h24"/>
            <rect class="s-under" x="8" y="372" width="524" height="20" rx="6"/>
            <path class="s-coach" fill="url(#a-body)" d="M6 292q0-8 8-8h246v96H12q-6 0-6-6z"/>
            <path class="s-coach" fill="url(#a-body)" d="M266 284h188c42 0 68 34 82 66 6 15 2 30-14 30H266z"/>
            <path class="s-stripe" d="M6 340h254M266 340h264"/>
            ${windows(26, 9)}${windows(284, 6)}
            <path class="s-win" d="M462 300c20 4 34 16 44 32l-34 2q-8 0-10-8z"/>
            <path class="s-door" d="M250 300v74M276 300v74M440 300v74"/>
            <circle class="s-lamp" cx="526" cy="358" r="4"/><path class="s-beam" d="M530 352l130-14v56l-130-28z"/>
            ${[48, 84, 190, 226, 306, 342, 436, 472].map((x) => `<circle class="s-wheel" cx="${x}" cy="391" r="10.500"/><circle class="s-hub" cx="${x}" cy="391" r="4"/>`).join('')}
        </g>
        <path class="s-lead" d="M352 96h140q28 0 28 28v82"/><circle class="s-run" id="a-run" r="4.500"/>
        <g transform="translate(38 28)"><rect class="s-case" width="314" height="138" rx="12"/><rect class="s-lcd" x="14" y="14" width="186" height="92" rx="6"/>
            <path class="s-lcdgrid" d="M14 37h186M14 60h186M14 83h186M60.500 14v92M107 14v92M153.500 14v92"/><path class="s-thr" d="M14 28h186M14 92h186"/>
            <path class="s-trace" id="a-trace"/>
            <text class="s-txt" x="14" y="126">${t('Relais de protection')}</text>
            ${[['Alim.', 0], ['Défaut', 1], ['Déclenché', 2]].map(([l, i]) => `<circle class="s-led" id="a-led${i}" cx="220" cy="${28 + i * 25}" r="5.500"/><text class="s-txt" x="234" y="${32.500 + i * 25}">${t(l)}</text>`).join('')}
            <g class="s-keys"><rect x="214" y="98" width="24" height="16" rx="4"/><rect x="243" y="98" width="24" height="16" rx="4"/><rect x="272" y="98" width="24" height="16" rx="4"/></g>
        </g></svg>`;
    }

    function playOncf(art) {
        const q = (s) => art.querySelector(s);
        const train = q('#a-train'), trace = q('#a-trace'), run = q('#a-run'), lead = q('.s-lead'), leds = [0, 1, 2].map((i) => q('#a-led' + i));
        const len = lead.getTotalLength();
        return (s) => {
            // Le train traverse la scène, puis laisse la voie libre un moment
            const k = (s * 0.052 + 0.44) % 1.35;
            train.setAttribute('transform', `translate(${-560 + k * 1340} 0)`);
            const c = (s + 1) % 11, fault = c > 5 && c < 5.9, trip = c >= 5.9 && c < 8.6;
            let d = '';
            for (let i = 0; i <= 62; i++) {
                const age = (62 - i) / 62 * 1.6, at = c - age;      // l'écran défile
                const on = at > 5 && at < 5.9, cut = at >= 5.9 && at < 8.6;
                const y = Math.sin((s - age) * 15) * (cut ? 0 : on ? 40 : 15);
                d += (i ? 'L' : 'M') + (14 + i * 3) + ' ' + (60 + y).toFixed(1);
            }
            trace.setAttribute('d', d);
            trace.classList.toggle('is-hot', fault);
            leds[0].setAttribute('class', 's-led is-ok');
            leds[1].setAttribute('class', 's-led' + (fault || trip ? ' is-bad' : ''));
            leds[2].setAttribute('class', 's-led' + (trip ? ' is-warn' : ''));
            const u = (c - 5.9) / 0.9, p = lead.getPointAtLength(clamp(u, 0, 1) * len);
            run.style.opacity = u > 0 && u < 1 ? 1 : 0;
            run.setAttribute('cx', p.x); run.setAttribute('cy', p.y);
        };
    }


    /* ====== 3. ONEE : réseau de distribution et mesure ===== */

    function pylon(x, base, h) {
        const w = h * 0.13, top = base - h, a = h * 0.2, y1 = top + h * 0.1, y2 = top + h * 0.25;
        const X = (k, s) => x + s * (w - (w * 0.72) * k);     // jambes resserrées vers le haut
        const lv = [0, 0.2, 0.38, 0.54, 0.68, 0.8, 0.9, 1];
        const Y = (k) => base - h * k;
        return `<path class="s-steel" d="${lv.slice(1).map((k, i) => { const p = lv[i]; return `M${X(p, -1)} ${Y(p)}L${X(k, 1)} ${Y(k)}M${X(p, 1)} ${Y(p)}L${X(k, -1)} ${Y(k)}M${X(k, -1)} ${Y(k)}H${X(k, 1)}`; }).join('')}"/>
            <path class="s-steel2" d="M${X(0, -1)} ${base}L${X(1, -1)} ${top}M${X(0, 1)} ${base}L${X(1, 1)} ${top}M${x - a} ${y1}h${a * 2}l${-a} ${-h * 0.045}zM${x - a * 1.25} ${y2}h${a * 2.5}l${-a * 1.25} ${-h * 0.045}z"/>
            ${[[x - a, y1], [x + a, y1], [x - a * 1.25, y2], [x + a * 1.25, y2]].map(([u, v]) => `<path class="s-glassl" stroke-width="${h * 0.017}" d="M${u} ${v}v${h * 0.045}"/>`).join('')}`;
    }
    const hang = (x, base, h) => { const a = h * 0.2, top = base - h; return [[x - a, top + h * 0.145], [x + a, top + h * 0.145], [x - a * 1.25, top + h * 0.295], [x + a * 1.25, top + h * 0.295]]; };

    function sceneOnee() {
        const P = [[-150, 440, 400], [96, 424, 316], [296, 404, 214], [424, 392, 148]];
        const ends = [[548, 292], [560, 292], [548, 298], [560, 298]];
        const spans = [0, 1, 2, 3].map((k) => P.slice(0, -1).map((p, i) => { const a = hang(...p)[k], b = hang(...P[i + 1])[k]; return sag(a[0], a[1], b[0], b[1], (p[2] + P[i + 1][2]) * 0.028); }).join('') + sag(...hang(...P[3])[k], ...ends[k], 9));
        const house = (x, y, w, h, roof, cols, rows, n) => `<path class="s-house" d="M${x} ${y}v${-h}${roof ? `l${w / 2} ${-roof}l${w / 2} ${roof}` : `h${w}`}v${h}z"/>` + range(rows, (r) => range(cols, (c) => `<rect class="s-pane" data-n="${n}" x="${x + (c + 0.5) * w / cols - 4.500}" y="${y - h + 10 + r * 19}" width="9" height="11" rx="1.500"/>`));
        return `<svg viewBox="0 0 760 500" preserveAspectRatio="xMidYMid slice">${backdrop('b')}
        <path class="s-hill2" d="M0 380l120-54 130 40 120-62 130 52 110-30 150 44v60H0z"/>
        <path class="s-hill" d="M0 408l170-34 170 18 150-26 270 26v50H0z"/>
        ${house(596, 394, 40, 46, 16, 2, 1, 1)}${house(642, 394, 46, 92, 0, 3, 4, 2)}${house(694, 394, 38, 62, 0, 2, 2, 3)}${house(734, 394, 44, 44, 16, 2, 1, 4)}
        <path class="s-ground" d="M0 394q380-22 760 0v106H0z"/>
        <path class="s-road" d="M380 500q60-70 250-102l18 0q-150 34-150 102z"/>
        ${P.slice(1).reverse().map((p) => pylon(...p)).join('')}
        ${spans.map((d, i) => `<path class="s-wire" ${i ? '' : 'id="b-wire"'} d="${d}"/>`).join('')}
        <path class="s-mast" d="M554 268V396"/><path class="s-steel2" d="M538 286h32"/>${insulator(548, 270, 2, 4)}${insulator(560, 270, 2, 4)}
        <rect class="s-tank" x="538" y="306" width="32" height="38" rx="3"/><path class="s-fin" d="M544 313v24M550 313v24M558 313v24M564 313v24"/>
        <path class="s-wire" d="${sag(570, 326, 616, 334, 7)}${sag(616, 334, 665, 304, 6)}${sag(665, 304, 713, 334, 6)}${sag(713, 334, 756, 336, 5)}"/>
        ${range(3, (i) => `<circle class="s-run" data-run="${i}" r="4.500"/>`)}
        <path class="s-lead" d="M554 266v-68"/>
        <g transform="translate(430 26)"><rect class="s-case" width="302" height="172" rx="12"/>
            <rect class="s-pcb" x="14" y="14" width="126" height="118" rx="6"/>
            <path class="s-trk" d="M24 44h26M24 54h20l10 10M24 64h16l14 14M100 52h16v-22M100 62h26M100 72h16l10 10M66 92v18h-30M78 92v26M90 92v12h30"/>
            <rect class="s-chip" x="54" y="44" width="46" height="46" rx="3"/><path class="s-pins" d="${range(6, (i) => `M${59 + i * 7.200} 44v-5M${59 + i * 7.200} 90v5M54 ${49 + i * 7.200}h-5M100 ${49 + i * 7.200}h5`)}"/>
            <text class="s-tiny" x="77" y="70" text-anchor="middle">µC</text>
            ${range(4, (i) => `<circle class="s-pad" cx="${26}" cy="${44 + i * 10}" r="3"/>`)}<rect class="s-chip" x="106" y="22" width="22" height="12" rx="2"/><rect class="s-chip" x="24" y="104" width="16" height="12" rx="2"/>
            <circle class="s-led is-ok" id="b-led" cx="122" cy="116" r="4"/>
            <path class="s-probe" d="M126 82l34 30M126 82l-3-4"/><path class="s-cord" d="M160 112c4 6 2 14 8 14h22"/>
            <rect class="s-lcd" x="156" y="14" width="132" height="92" rx="6"/><path class="s-lcdgrid" d="M156 37h132M156 60h132M156 83h132M189 14v92M222 14v92M255 14v92"/><path class="s-trace" id="b-trace"/>
            <g class="s-keys"><rect x="196" y="116" width="24" height="16" rx="4"/><rect x="226" y="116" width="24" height="16" rx="4"/><circle cx="272" cy="124" r="9"/></g>
            <text class="s-txt" x="14" y="156">${t('Mesure sur carte numérique')}</text>
        </g></svg>`;
    }

    function playOnee(art) {
        const wire = art.querySelector('#b-wire'), runs = Array.from(art.querySelectorAll('[data-run]')), trace = art.querySelector('#b-trace'), led = art.querySelector('#b-led');
        const panes = Array.from(art.querySelectorAll('[data-n]'));
        // Longueur utile : le premier tronçon commence hors de l'image
        const total = wire.getTotalLength(), CYCLE = 9;
        return (s) => {
            const c = s % CYCLE;
            runs.forEach((r, i) => {
                const u = (c - 0.3 - i * 0.16) / 2.6;
                r.style.opacity = u > 0 && u < 1 ? 1 - i * 0.3 : 0;
                const p = wire.getPointAtLength(clamp(u, 0, 1) * total);
                r.setAttribute('cx', p.x); r.setAttribute('cy', p.y);
            });
            // Les bâtiments s'allument l'un après l'autre quand l'énergie arrive
            panes.forEach((p, i) => p.classList.toggle('is-lit', c > 2.9 + p.dataset.n * 0.32 + (i % 3) * 0.12 && c < CYCLE - 0.7 && (i * 7) % 5 !== 1));
            let d = '';
            for (let i = 0; i <= 66; i++) {
                const v = Math.floor((i / 66 * 5.5 + s * 0.8)) % 3 === 1 ? 1 : 0;   // signal numérique
                d += (i ? 'L' : 'M') + (156 + i * 2) + ' ' + (80 - v * 40);
            }
            trace.setAttribute('d', d);
            led.classList.toggle('is-ok', s % 1 < 0.5);
        };
    }


    /* ====== 4. Montage et animation des scènes ============= */

    const SCENES = { oncf: [sceneOncf, playOncf], onee: [sceneOnee, playOnee] };
    const plays = items.map((el, i) => {
        const [draw, play] = SCENES[el.dataset.xp], art = el.querySelector('.xp-art');
        const p = { el, on: false, time: i ? 5 : 3, step: null, build() { art.innerHTML = draw(); p.step = play(art); p.step(p.time); } };
        p.build();
        return p;
    });
    let looping = false, last = 0;
    function frame(now) {
        const live = plays.filter((p) => p.on);
        if (!live.length || document.hidden || reduced.matches) { looping = false; return; }
        if (now - last >= 30) {
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            live.forEach((p) => { p.time += dt; p.step(p.time); });
        }
        requestAnimationFrame(frame);
    }
    function loop() {
        if (looping || reduced.matches) return;
        looping = true;
        last = performance.now();
        requestAnimationFrame(frame);
    }
    const seen = new IntersectionObserver((entries) => {
        entries.forEach((e) => { plays.find((p) => p.el.querySelector('.xp-scene') === e.target).on = e.isIntersecting; });
        loop();
    }, { threshold: 0.15 });
    items.forEach((el) => seen.observe(el.querySelector('.xp-scene')));
    document.addEventListener('visibilitychange', loop);


    /* ====== 5. Ligne de transmission ======================= */

    const box = $('xp-line'), svg = $('xp-wire');
    const off = svg.querySelector('.w-off'), on = svg.querySelector('.w-on'), dot = svg.querySelector('.w-dot');
    let length = 0, marks = [];

    function wire() {
        const w = box.clientWidth, h = box.clientHeight, o = box.getBoundingClientRect();
        if (!w) return;
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        const pts = items.map((el) => { const r = el.querySelector('.xp-node').getBoundingClientRect(); return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top]; });
        const low = items[0].getBoundingClientRect().bottom - o.top;
        const [a, b] = pts;
        const d = Math.abs(a[0] - b[0]) < 2
            ? `M${a[0]} 0V${h}`
            : `M${a[0]} 0V${low - 24}C${a[0]} ${low + 34} ${b[0]} ${low - 8} ${b[0]} ${low + 50}V${h}`;
        off.setAttribute('d', d);
        on.setAttribute('d', d);
        length = on.getTotalLength();
        // Longueur parcourue à la hauteur de chaque poste
        marks = pts.map((p) => { let lo = 0, hi = length; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (on.getPointAtLength(m).y < p[1]) lo = m; else hi = m; } return lo; });
        travel();
    }

    function travel() {
        if (!length) return;
        const r = box.getBoundingClientRect();
        const y = reduced.matches ? r.height : clamp(window.innerHeight * 0.62 - r.top, 0, r.height);
        let lo = 0, hi = length;
        for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (on.getPointAtLength(m).y < y) lo = m; else hi = m; }
        on.style.strokeDasharray = `${lo} ${length + 10}`;
        const p = on.getPointAtLength(lo);
        dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
        dot.style.opacity = lo > 4 && lo < length - 4 ? 1 : 0;
        items.forEach((el, i) => el.classList.toggle('is-live', lo >= marks[i] - 2));
    }
    let queued = false;
    window.addEventListener('scroll', () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; const r = box.getBoundingClientRect(); if (r.bottom > -200 && r.top < window.innerHeight + 200) travel(); });
    }, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(wire).observe(box);
    else window.addEventListener('resize', wire);
    wire();


    /* ====== 6. Détails de chaque expérience ================ */

    items.forEach((el) => {
        const btn = el.querySelector('.xp-open'), more = el.querySelector('.xp-more');
        more.inert = true;
        btn.addEventListener('click', () => {
            const open = btn.getAttribute('aria-expanded') !== 'true';
            btn.setAttribute('aria-expanded', String(open));
            btn.querySelector('span').textContent = open ? t('Réduire') : t('Explorer l\'expérience');
            more.classList.toggle('is-open', open);
            more.inert = !open;
            if (open && el.dataset.xp === 'oncf') drawRelay();
        });
    });

    // --- Relais de protection : surintensité et déclenchement ---
    const cv = $('xp-relay'), say = $('xp-relay-say'), faultBtn = $('xp-fault');
    const SPAN = 3, T0 = 0.9, SEEN = 1.25, OPEN = 1.6, THR = 2.4;       // valeurs relatives
    const current = (x, fault) => Math.sin(x * 21) * (!fault || x < T0 ? 1 : x < OPEN ? Math.min(4, 1 + (x - T0) * 28) : 0);
    let relay = { fault: false, x: SPAN, raf: 0 };

    function drawRelay() {
        const w = cv.clientWidth, h = cv.clientHeight;
        if (!w) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = w * dpr; cv.height = h * dpr;
        const g = cv.getContext('2d');
        g.scale(dpr, dpr);
        const X = (v) => v / SPAN * w, Y = (v) => h / 2 - v / 5 * h / 2;
        g.strokeStyle = 'rgba(120,190,215,.17)';
        g.beginPath();
        for (let i = 1; i < 12; i++) { g.moveTo(i * w / 12, 0); g.lineTo(i * w / 12, h); }
        for (let i = 1; i < 6; i++) { g.moveTo(0, i * h / 6); g.lineTo(w, i * h / 6); }
        g.stroke();
        g.setLineDash([6, 5]);
        g.strokeStyle = '#ff8f8f';
        g.beginPath(); g.moveTo(0, Y(THR)); g.lineTo(w, Y(THR)); g.moveTo(0, Y(-THR)); g.lineTo(w, Y(-THR)); g.stroke();
        g.setLineDash([]);
        g.font = '500 12.5px "IBM Plex Sans", sans-serif';
        g.fillStyle = '#ffb0b0';
        g.fillText(t('Seuil du relais'), 8, Y(THR) - 6);
        if (relay.fault) [[T0, t('Défaut')], [OPEN, t('Ouverture')]].forEach(([v, l]) => {
            if (relay.x < v) return;
            g.strokeStyle = 'rgba(214,230,238,.5)';
            g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), h); g.stroke();
            g.fillStyle = '#d6e6ee';
            g.fillText(l, X(v) + 6, h - 9);
        });
        const path = () => { g.beginPath(); for (let v = 0; v <= relay.x; v += 0.008) g.lineTo(X(v), Y(current(v, relay.fault))); g.stroke(); };
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(34,230,243,.18)'; g.lineWidth = 7; path();
        g.strokeStyle = '#22e6f3'; g.lineWidth = 2; path();
    }
    function relayText() {
        const x = relay.x;
        say.textContent = !relay.fault || x < T0 ? t('Courant normal, sous le seuil du relais.') : x < SEEN ? t('Défaut : le courant dépasse le seuil.') : x < OPEN ? t('Le relais confirme le défaut et envoie l\'ordre d\'ouverture.') : t('Le disjoncteur est ouvert : le courant est coupé, la ligne est protégée.');
    }
    faultBtn.addEventListener('click', () => {
        cancelAnimationFrame(relay.raf);
        relay = { fault: true, x: reduced.matches ? SPAN : 0, raf: 0 };
        let before = performance.now();
        const go = (now) => {
            relay.x = Math.min(SPAN, relay.x + Math.min(0.1, (now - before) / 1000) * 0.62);
            before = now;
            drawRelay();
            relayText();
            if (relay.x < SPAN) relay.raf = requestAnimationFrame(go);
        };
        go(before);
    });
    if ('ResizeObserver' in window) new ResizeObserver(drawRelay).observe(cv.parentElement);

    // --- Réseau : trouver le tronçon coupé en mesurant ---
    const net = $('xp-net'), netSay = $('xp-net-say'), N = 5;
    let cut = 3, tests = {};
    function drawNet() {
        const ok = Object.keys(tests).filter((k) => tests[k]).map(Number), ko = Object.keys(tests).filter((k) => !tests[k]).map(Number);
        const a = ok.length ? Math.max(...ok) : 0, b = ko.length ? Math.min(...ko) : 99, found = b - a === 1;
        net.innerHTML = `<span class="n-src">${t('Poste')}</span>` + range(N, (i) => {
            const k = i + 1, st = k in tests ? (tests[k] ? 'is-ok' : 'is-ko') : '';
            return `<i class="${k <= a ? 'is-ok' : ''} ${found && k === b ? 'is-cut' : ''}"></i><button type="button" class="${st}" data-k="${k}" aria-label="${t('Mesurer au point {n}', { n: k })}">${k}</button>`;
        });
        const n = Object.keys(tests).length;
        netSay.textContent = found
            ? t(n > 1 ? 'Panne localisée {where}, en {n} mesures.' : 'Panne localisée {where}, en une mesure.', { where: a ? t('entre les points {a} et {b}', { a, b }) : t('entre le poste et le point 1'), n })
            : n ? (tests[drawNet.last] ? t('Point {n} : tension présente. La panne est plus loin.', { n: drawNet.last }) : t('Point {n} : pas de tension. La panne est avant.', { n: drawNet.last }))
                : t('Un tronçon est coupé. Mesurez aux points de test pour le trouver.');
    }
    net.addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const k = Number(b.dataset.k);
        tests[k] = k < cut;
        drawNet.last = k;
        drawNet();
        net.querySelector(`[data-k="${k}"]`).focus({ preventScroll: true });
    });
    $('xp-again').addEventListener('click', () => { let c; do c = 1 + Math.floor(Math.random() * N); while (c === cut); cut = c; tests = {}; drawNet(); });
    drawNet();

    window.addEventListener('langchange', () => {
        plays.forEach((p) => p.build());
        items.forEach((el) => { const b = el.querySelector('.xp-open'); b.querySelector('span').textContent = b.getAttribute('aria-expanded') === 'true' ? t('Réduire') : t('Explorer l\'expérience'); });
        relayText(); drawRelay(); drawNet();
    });

    window.__xp = { plays, looping: () => looping, setCut(k) { cut = k; tests = {}; drawNet(); } };
})();
