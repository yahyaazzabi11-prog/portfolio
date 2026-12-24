/* ===========================================================
   projets/projets.js — Section Projets : moteur et commandes
   -----------------------------------------------------------
   - Three.js et les modèles ne sont chargés qu'à l'approche
     de la section ; une image fixe s'affiche en attendant.
   - Un seul contexte WebGL dessine les sept miniatures.
   - Une carte hors écran ne calcule plus rien.
   Les valeurs affichées ici sont simulées.
   =========================================================== */

(function () {
    'use strict';

    const section = document.getElementById('projects');
    const grid = document.getElementById('bento-grid');
    if (!section || !grid) return;

    const BASE = 'projets/';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cards = {};
    Array.from(grid.querySelectorAll('.bento-card')).forEach((el) => {
        cards[el.dataset.project] = {
            id: el.dataset.project, el, canvas: el.querySelector('.bento-view canvas'),
            tags: el.dataset.tags.split(' '), sim: null, visible: false,
            time: 0, last: 0, until: 0, dirty: true, tick: null
        };
    });
    const list = Object.values(cards);
    const $ = (id) => document.getElementById(id);
    const t = window.t || ((s) => s);
    const english = () => document.documentElement.lang === 'en';
    const fr = (v, d) => { const s = v.toFixed(d).replace('-', '−'); return english() ? s : s.replace('.', ','); };
    let paused = reduced.matches;

    // Garde une carte animée pendant s secondes, même en pause
    function wake(card, s) {
        card.until = Math.max(card.until, performance.now() + (s || 2.5) * 1000);
        start();
    }

    function fill(input) {
        const k = (input.value - input.min) / (input.max - input.min) * 100;
        input.style.setProperty('--fill', k + '%');
    }


    /* ====== 1. Moteur de rendu ============================= */

    let renderer = null, factory = null, quality = 1.5, running = false, sheetOpen = false;
    const buffer = { w: 0, h: 0 };

    function loadScript(src) {
        return new Promise((ok, ko) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = ok;
            s.onerror = ko;
            document.head.appendChild(s);
        });
    }

    let loading = null;
    function load() {
        if (loading) return loading;
        window.__three = window.__three || (window.THREE ? Promise.resolve() : loadScript(BASE + 'vendor/three-lite.js'));
        loading = window.__three
            .then(() => loadScript(BASE + 'scenes.js'))
            .then(() => (document.fonts ? document.fonts.ready : null))
            .then(() => {
                const T = window.THREE;
                renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
                renderer.toneMapping = T.ACESFilmicToneMapping;
                renderer.toneMappingExposure = 1.05;
                renderer.shadowMap.enabled = true;
                renderer.shadowMap.type = T.PCFShadowMap;
                renderer.setPixelRatio(1);
                renderer.setScissorTest(true);
                renderer.domElement.addEventListener('webglcontextlost', (e) => {
                    // Retour aux images fixes si la carte graphique lâche
                    e.preventDefault();
                    list.forEach((c) => c.el.classList.remove('is-live'));
                    renderer = null;
                });
                factory = window.createProjectScenes(T, renderer);
                measure();
                buildNext();
            })
            .catch((err) => {
                console.warn('Miniatures 3D indisponibles, images fixes conservées.', err);
                renderer = null;
            });
        return loading;
    }

    // Construit une scène par image, les cartes visibles d'abord
    function buildNext() {
        if (!renderer) return;
        const next = list.find((c) => !c.sim && c.visible) || list.find((c) => !c.sim);
        if (!next) return;
        next.sim = factory[next.id]();
        next.sim.update(0, 0);
        if (next.ready) next.ready(next.sim);
        layout(next);
        start();
        setTimeout(buildNext, 30);
    }

    function layout(card) {
        const cs = getComputedStyle(card.el);
        card.region = ['--x0', '--y0', '--x1', '--y1'].map((k) => parseFloat(cs.getPropertyValue(k)));
        const w = card.el.clientWidth, h = card.el.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(window.devicePixelRatio || 1, quality);
        card.w = Math.round(w * dpr);
        card.h = Math.round(h * dpr);
        if (card.canvas.width !== card.w || card.canvas.height !== card.h) {
            card.canvas.width = card.w;
            card.canvas.height = card.h;
        }
        card.dirty = true;
        if (!card.sim) return;

        // Cadre la scène dans la zone libre de la carte (hors panneau de commandes)
        const [x0, y0, x1, y1] = card.region;
        const cam = card.sim.camera, a = card.w / card.h;
        const d = cam.position.distanceTo(cam.userData.target);
        const vh = Math.max(card.sim.fit.h / (y1 - y0), card.sim.fit.w / ((x1 - x0) * a));
        cam.fov = 2 * Math.atan(vh / 2 / d) * 180 / Math.PI;
        cam.aspect = a;
        cam.setViewOffset(card.w, card.h, (0.5 - (x0 + x1) / 2) * card.w, (0.5 - (y0 + y1) / 2) * card.h, card.w, card.h);
        cam.updateMatrixWorld();
        if (card.sim.anchors && card.place) {
            const out = {};
            Object.keys(card.sim.anchors).forEach((k) => {
                const p = card.sim.anchors[k].clone().project(cam);
                out[k] = { x: (p.x + 1) / 2 * 100, y: (1 - p.y) / 2 * 100 };
            });
            card.place(out);
        }
    }

    function measure() {
        list.forEach(layout);
        if (!renderer) return;
        const w = Math.max.apply(null, list.map((c) => c.w || 1));
        const h = Math.max.apply(null, list.map((c) => c.h || 1));
        if (w > buffer.w || h > buffer.h || w * h < buffer.w * buffer.h * 0.6) {
            buffer.w = w;
            buffer.h = h;
            renderer.setSize(w, h, false);
        }
        start();
    }

    function draw(card) {
        renderer.setViewport(0, 0, card.w, card.h);
        renderer.setScissor(0, 0, card.w, card.h);
        renderer.render(card.sim.scene, card.sim.camera);
        const g = card.canvas.getContext('2d');
        g.drawImage(renderer.domElement, 0, buffer.h - card.h, card.w, card.h, 0, 0, card.w, card.h);
        if (!card.shown) { card.shown = true; card.el.classList.add('is-live'); }
        card.dirty = false;
    }

    // Baisse la définition puis la cadence si l'ordinateur peine
    let lastFrame = 0, slow = 0, ambient = 33;
    function adapt(gap) {
        if (gap > 1500) return;    // retour d'un autre onglet
        slow = gap > 30 ? slow + Math.min(6, gap / 33) : Math.max(0, slow - 0.5);
        if (slow > 60) {
            slow = 0;
            if (quality > 1) { quality = 1; measure(); }
            else if (ambient < 60) ambient = 66;
            else if (quality > 0.7) { quality = 0.7; measure(); }
            // Dernier recours : seules les cartes manipulées s'animent
            else if (gap > 90 && !paused) setPaused(true);
        }
    }

    function frame(now) {
        if (!renderer || sheetOpen || document.hidden) { running = false; return; }
        adapt(now - lastFrame);
        lastFrame = now;
        let alive = false;
        list.forEach((card) => {
            if (!card.sim || !card.visible || !card.w) return;
            const busy = now < card.until || card.hold;
            const animate = busy || !paused;
            if (animate) alive = true;
            if (!animate && !card.dirty) return;
            // 60 images/s pour la carte manipulée, 30 pour les autres
            const gap = now - card.last;
            if (!card.dirty && !busy && gap < ambient - 4) return;
            const dt = animate ? Math.min(Math.max(0, gap) / 1000, 0.25) : 0;
            card.last = now;
            card.time += dt;
            // Pas courts : même comportement à 15 ou 144 images/s
            for (let left = dt; ;) {
                const s = Math.min(left, 1 / 45);
                card.sim.update(s, card.time - left + s);
                if (card.tick) card.tick(s, card.time);
                left -= s;
                if (left <= 0.0005) break;
            }
            draw(card);
        });
        if (alive || list.some((c) => c.sim && c.visible && c.dirty && c.w)) requestAnimationFrame(frame);
        else running = false;
    }

    function start() {
        if (running || !renderer || sheetOpen) return;
        running = true;
        lastFrame = performance.now();
        requestAnimationFrame(frame);
    }

    new IntersectionObserver((entries, o) => {
        if (entries.some((e) => e.isIntersecting)) { o.disconnect(); load(); }
    }, { rootMargin: '700px 0px' }).observe(section);

    const seen = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            const card = cards[e.target.dataset.project];
            card.visible = e.isIntersecting;
            if (card.visible) { card.dirty = true; card.last = performance.now(); }
            else if (card.leave) card.leave();
        });
        start();
    }, { rootMargin: '40px 0px' });
    list.forEach((c) => seen.observe(c.el));

    if ('ResizeObserver' in window) {
        let timer = 0;
        const ro = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(measure, 60); });
        list.forEach((c) => ro.observe(c.el));
    } else window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', start);

    const motion = $('bento-motion');
    function setPaused(value) {
        paused = value;
        motion.querySelector('span').textContent = paused ? t('Relancer les animations') : t('Mettre les animations en pause');
        list.forEach((c) => { c.last = performance.now(); });
        start();
    }
    motion.addEventListener('click', () => setPaused(!paused));
    setPaused(paused);


    /* ====== 2. Robot ROS2 ================================== */

    (function () {
        const c = cards.ros2, btn = $('ros-drive'), hint = $('ros-hint');
        const pads = {};
        c.el.querySelectorAll('[data-dir]').forEach((b) => { pads[b.dataset.dir] = b; });
        let manual = false;

        function setManual(on) {
            if (!c.sim || manual === on) return;
            manual = on;
            c.hold = on;
            c.sim.setManual(on);
            Object.keys(pads).forEach((k) => press(k, false));
            btn.querySelector('span').textContent = on ? t('Quitter') : t('Piloter');
            btn.setAttribute('aria-pressed', String(on));
            hint.textContent = on ? t('Flèches ou ZQSD · Échap pour quitter') : '';
            wake(c, 3);
        }
        function press(dir, on) {
            pads[dir].classList.toggle('is-down', on);
            if (c.sim) c.sim.press(dir, on);
        }
        btn.addEventListener('click', () => setManual(!manual));
        Object.keys(pads).forEach((dir) => {
            const b = pads[dir];
            b.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                b.focus({ preventScroll: true });
                if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
                setManual(true);
                press(dir, true);
            });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, () => press(dir, false)));
            b.addEventListener('contextmenu', (e) => e.preventDefault());
            // Accès clavier au bouton lui-même
            b.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setManual(true); press(dir, true); }
            });
            b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') press(dir, false); });
            b.addEventListener('blur', () => press(dir, false));
        });
        const KEYS = {
            ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
            z: 'up', w: 'up', s: 'down', q: 'left', a: 'left', d: 'right'
        };
        // Clavier capté uniquement pendant le pilotage (aucun conflit avec Agent Y-1)
        document.addEventListener('keydown', (e) => {
            if (!manual || sheetOpen || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'Escape') { setManual(false); return; }
            const dir = KEYS[e.key] || KEYS[e.key.toLowerCase()];
            if (!dir || (e.target.closest && e.target.closest('input, select, textarea'))) return;
            e.preventDefault();
            press(dir, true);
        });
        document.addEventListener('keyup', (e) => {
            const dir = KEYS[e.key] || KEYS[e.key.toLowerCase()];
            if (dir && manual) press(dir, false);
        });
        window.addEventListener('blur', () => Object.keys(pads).forEach((k) => press(k, false)));
        c.leave = () => setManual(false);
    })();


    /* ====== 3. Réseau CAN ================================== */

    (function () {
        const c = cards.can, calc = window.EmbeddedLabCalc;
        const nodes = Array.from(c.el.querySelectorAll('.can-node'));
        const badge = $('can-frame'), info = $('can-info-live');
        const put16 = (v) => { const n = Math.round(v) & 0xffff; return [n >> 8, n & 0xff]; };
        // Mêmes identifiants que le décodeur d'Embedded Lab
        const SOURCES = [
            { id: 0x102, data: () => put16((4 + Math.random() * 6) * 100) },
            { id: 0x101, data: () => put16((20 + Math.random() * 5) * 100) },
            { id: 0x103, data: () => [].concat(put16(Math.random() * 60 - 30), put16(Math.random() * 60 - 30), put16(990 + Math.random() * 20)) }
        ];
        let turn = 0, wait = 0.8, busy = false;

        function send(i) {
            if (!c.sim) return;
            const data = SOURCES[i].data(), id = SOURCES[i].id;
            const f = calc.buildCanFrame(id, data), d = calc.decodeCan(id, data);
            badge.innerHTML = (english() ? 'ID: 0x' : 'ID : 0x') + id.toString(16).toUpperCase() + '<span>DLC ' + data.length + '</span>';
            info.textContent = t('Nœud {n} émet…', { n: i + 1 });
            busy = true;
            wait = 3.4;
            c.sim.send(i, () => {
                busy = false;
                info.textContent = t(d.name) + (english() ? ': ' : ' : ') + d.value + (data.length < 6 ? ' · ' + f.bits.length + ' bits' : '');
            });
        }
        nodes.forEach((b, i) => b.addEventListener('click', () => { wake(c, 3); send(i); turn = i + 1; }));
        c.tick = (dt) => {
            wait -= dt;
            if (wait <= 0 && !busy) send(turn++ % 3);
            if (wait < -3) busy = false;
        };
        c.place = (a) => {
            nodes.forEach((b, i) => { b.style.left = a['n' + i].x + '%'; b.style.top = a['n' + i].y + '%'; });
            badge.style.top = a.bus.y + '%';
        };
    })();


    /* ====== 4. Actionneur AMF ============================== */

    (function () {
        const c = cards.amf, range = $('amf-range'), out = $('amf-out');
        function set(v) {
            range.value = v;
            fill(range);
            range.setAttribute('aria-valuetext', range.value + ' mm');
            if (c.sim) c.sim.set(Number(range.value));
            wake(c, 4);
        }
        range.addEventListener('input', () => set(range.value));
        $('amf-less').addEventListener('click', () => set(Number(range.value) - 1));
        $('amf-more').addEventListener('click', () => set(Number(range.value) + 1));
        c.tick = () => { out.textContent = fr(c.sim.value(), c.sim.moving() ? 1 : 0) + ' mm'; };
        c.ready = () => set(range.value);
        fill(range);
    })();


    /* ====== 5. Mesure par shunt ============================ */

    (function () {
        const c = cards.shunt, range = $('shunt-range'), amp = $('shunt-amp'), volt = $('shunt-volt');
        const plot = $('shunt-plot'), g = plot.getContext('2d');
        const R = 0.010;    // 10 mΩ, marquage « R010 »
        plot.width = 148;
        plot.height = 84;
        function set() {
            fill(range);
            range.setAttribute('aria-valuetext', fr(Number(range.value), 1) + t(' ampères'));
            if (c.sim) c.sim.set(Number(range.value));
            wake(c, 3);
        }
        range.addEventListener('input', set);
        const wave = Array.from({ length: 74 }, (_, k) => 2.4 * (1 + 0.13 * Math.asin(Math.sin(k * 0.32))));
        let acc = 0, phase = 0;
        c.tick = (dt) => {
            const i = c.sim.value();
            amp.textContent = fr(i, 1) + ' A';
            volt.textContent = 'U = ' + fr(i * R * 1000, 1) + ' mV';    // U = R × I
            acc += dt;
            while (acc > 1 / 60) {
                acc -= 1 / 60;
                phase += 0.32;
                // Ondulation de découpage proportionnelle au courant
                wave.push(i * (1 + 0.13 * Math.asin(Math.sin(phase)) + (Math.random() - 0.5) * 0.05));
                wave.shift();
            }
            g.clearRect(0, 0, 148, 84);
            g.strokeStyle = 'rgba(150,205,225,.28)';
            g.lineWidth = 1;
            g.beginPath();
            for (let y = 6; y < 84; y += 24) { g.moveTo(0, y); g.lineTo(148, y); }
            g.stroke();
            g.strokeStyle = '#18e4f7';
            g.lineWidth = 3.4;
            g.lineJoin = 'round';
            g.beginPath();
            wave.forEach((v, k) => g.lineTo(k * 2, 78 - v / 6 * 72));
            g.stroke();
        };
        c.ready = set;
        fill(range);
    })();


    /* ====== 6. Robot MQTT ================================== */

    (function () {
        const c = cards.mqtt, play = $('mqtt-play'), stop = $('mqtt-stop'), log = $('mqtt-log'), lamp = $('mqtt-lamp');
        let order = 0;
        function command(on) {
            if (!c.sim) return;
            const n = ++order;
            wake(c, 6);
            lamp.classList.add('is-busy');
            log.textContent = t('Publié : cmd = {c}', { c: on ? 'start' : 'stop' });
            play.setAttribute('aria-pressed', String(on));
            stop.setAttribute('aria-pressed', String(!on));
            c.sim.publish(() => {
                if (n !== order) return;
                c.sim.run(on);
                c.hold = on;
                c.sim.report(() => {
                    if (n !== order) return;
                    lamp.classList.remove('is-busy');
                    log.textContent = on ? t('Reçu : état = en marche') : t('Reçu : état = arrêté');
                });
            });
        }
        play.addEventListener('click', () => command(true));
        stop.addEventListener('click', () => command(false));
        c.leave = () => { c.hold = false; };
    })();


    /* ====== 7. Alarme GSM ================================== */

    (function () {
        const c = cards.gsm, btn = $('gsm-alarm'), sw = $('gsm-switch'), info = $('gsm-info');
        const TEXT = {
            detect: 'Mouvement détecté par le capteur PIR',
            led: 'Interruption reçue, LED rouge allumée',
            sms: 'Envoi du SMS simulé…',
            recu: 'SMS simulé reçu',
            off: 'GSM désactivé : aucun SMS envoyé'
        };
        const armed = () => sw.getAttribute('aria-checked') === 'true';
        const idle = () => { info.textContent = armed() ? t('Alarme prête') : t('GSM désactivé'); };
        btn.addEventListener('click', () => {
            if (!c.sim) return;
            c.sim.trigger();
            wake(c, 9.5);
        });
        sw.addEventListener('click', () => {
            sw.setAttribute('aria-checked', String(!armed()));
            if (c.sim) { c.sim.arm(armed()); if (!c.sim.busy()) idle(); }
            wake(c, 1.5);
        });
        c.ready = (sim) => { sim.arm(armed()); sim.onStep((s) => { if (TEXT[s]) info.textContent = t(TEXT[s]); else idle(); }); };
    })();


    /* ====== 8. Station météo =============================== */

    (function () {
        const c = cards.meteo, range = $('meteo-range'), now = $('meteo-now'), hold = $('meteo-pause'), swap = $('meteo-swap');
        const plot = $('meteo-plot'), g = plot.getContext('2d');
        // Le BMP280 mesure la température et la pression
        const MODES = {
            temp: { unit: ' °C', digits: 1, min: -10, max: 40, step: 0.5, goal: 22.5, noise: 0.28, span: 6, name: 'Température simulée', next: 'Afficher la pression' },
            pres: { unit: ' hPa', digits: 0, min: 980, max: 1040, step: 1, goal: 1013, noise: 0.5, span: 12, name: 'Pression simulée', next: 'Afficher la température' }
        };
        const N = 61;
        Object.values(MODES).forEach((m) => {
            m.drift = 0;
            m.data = Array.from({ length: N }, (_, i) => m.goal + m.noise * (1.4 * Math.sin(i / 6.2) + 0.8 * Math.sin(i / 2.9 + 1)));
            m.value = m.data[N - 1];
            m.lo = m.goal - m.span / 2;
        });
        let mode = MODES.temp, run = true, acc = 0, clock = 0;

        function sample() {
            clock++;
            Object.values(MODES).forEach((m) => {
                const wave = m.noise * (1.4 * Math.sin((clock + N) / 6.2) + 0.8 * Math.sin((clock + N) / 2.9 + 1));
                m.value += (m.goal + wave - m.value) * 0.3 + (Math.random() - 0.5) * m.noise * 0.3;
                m.data.push(m.value);
                m.data.shift();
            });
            if (c.sim) c.sim.sample();
        }

        function paint(shift) {
            const w = plot.clientWidth, h = plot.clientHeight;
            if (!w) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (plot.width !== Math.round(w * dpr)) plot.width = Math.round(w * dpr);
            if (plot.height !== Math.round(h * dpr)) plot.height = Math.round(h * dpr);
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, w, h);
            const m = mode, left = m === MODES.pres ? 38 : 27, right = w - 7, top = 7, bottom = h - 21;
            const mid = (Math.min.apply(null, m.data) + Math.max.apply(null, m.data)) / 2;
            const span = Math.max(m.span, (Math.max.apply(null, m.data) - Math.min.apply(null, m.data)) * 1.35);
            m.lo += (mid - span / 2 - m.lo) * 0.12;
            m.sp = m.sp ? m.sp + (span - m.sp) * 0.12 : span;
            const Y = (v) => bottom - (v - m.lo) / m.sp * (bottom - top);
            const X = (i) => left + (i - shift) / (N - 1) * (right - left);
            g.font = '500 12px "IBM Plex Sans", Arial, sans-serif';
            g.lineWidth = 1;
            g.strokeStyle = 'rgba(90,160,185,.3)';
            g.fillStyle = '#d5e3ea';
            const step = m.sp > 60 ? 20 : m.sp > 26 ? 10 : m.sp > 13 ? 5 : m.sp > 7 ? 4 : 2;
            g.textAlign = 'right';
            g.beginPath();
            for (let v = Math.ceil(m.lo / step) * step; v <= m.lo + m.sp; v += step) {
                g.moveTo(left, Y(v)); g.lineTo(right, Y(v));
                g.fillText(String(v).replace('-', '−'), left - 6, Y(v) + 4);
            }
            const labels = w > 290 ? ['−1 h', '−45 min', '−30 min', '−15 min', t('Maint.')] : ['−1 h', '', '−30 min', '', t('Maint.')];
            labels.forEach((t, i) => {
                const x = left + i / 4 * (right - left);
                g.moveTo(x, top); g.lineTo(x, bottom);
                g.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center';
                g.fillText(t, i === 0 ? x - 8 : i === 4 ? right + 5 : x, h - 4);
            });
            g.stroke();
            g.strokeStyle = 'rgba(213,227,234,.75)';
            g.strokeRect(left, top, 0.01, bottom - top);
            g.save();
            g.beginPath(); g.rect(left, 0, right - left + 8, bottom); g.clip();
            g.beginPath();
            m.data.forEach((v, i) => g.lineTo(X(i), Y(v)));
            const line = new Path2D();
            m.data.forEach((v, i) => line.lineTo(X(i), Y(v)));
            g.lineTo(X(N - 1), bottom); g.lineTo(left, bottom);
            const k = g.createLinearGradient(0, top, 0, bottom);
            k.addColorStop(0, 'rgba(24,228,247,.28)'); k.addColorStop(1, 'rgba(24,228,247,0)');
            g.fillStyle = k; g.fill();
            g.strokeStyle = '#18e4f7'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke(line);
            g.fillStyle = '#18e4f7';
            g.beginPath(); g.arc(X(N - 1), Y(m.data[N - 1]), 5, 0, 7); g.fill();
            g.restore();
        }

        c.tick = (dt) => {
            if (run) {
                acc += dt * 1.7;    // environ 1,7 minute simulée par seconde
                while (acc >= 1) { acc -= 1; sample(); }
            }
            now.textContent = fr(mode.data[N - 1], mode.digits) + mode.unit;
            c.sim.set(MODES.temp.value);
            paint(run ? acc : 0);
        };
        function sync() {
            range.min = mode.min; range.max = mode.max; range.step = mode.step; range.value = mode.goal;
            range.setAttribute('aria-label', t(mode.name));
            range.setAttribute('aria-valuetext', fr(mode.goal, mode.digits) + mode.unit);
            swap.setAttribute('aria-label', t(mode.next));
            swap.title = t(mode.next);
            fill(range);
        }
        range.addEventListener('input', () => {
            mode.goal = Number(range.value);
            range.setAttribute('aria-valuetext', fr(mode.goal, mode.digits) + mode.unit);
            fill(range);
            if (!run) toggle();
            wake(c, 6);
        });
        function toggle() {
            run = !run;
            hold.setAttribute('aria-label', run ? t('Mettre les mesures en pause') : t('Reprendre les mesures'));
            hold.title = run ? t('Pause') : t('Reprendre');
            hold.classList.toggle('is-stopped', !run);
            hold.querySelector('path').setAttribute('d', run ? 'M7 5h3.4v14H7zM13.6 5H17v14h-3.4z' : 'M8 5l11 7-11 7z');
            wake(c, 2);
        }
        hold.addEventListener('click', toggle);
        swap.addEventListener('click', () => { mode = mode === MODES.temp ? MODES.pres : MODES.temp; sync(); wake(c, 2); });
        sync();
        paint(0);
        window.addEventListener('langchange', () => { sync(); wake(c, 1); });
    })();


    /* ====== 9. Filtres ===================================== */

    (function () {
        const buttons = Array.from(section.querySelectorAll('[data-filter]'));
        const count = $('bento-count');
        const EASE = 'cubic-bezier(.22,.8,.24,1)';
        let job = 0;

        function apply(tag) {
            const shown = list.filter((c) => tag === 'tous' || c.tags.includes(tag));
            list.forEach((c) => { c.el.hidden = !shown.includes(c); c.el.classList.remove('is-wide'); });
            grid.classList.toggle('is-filtered', tag !== 'tous');
            // Nombre impair : la première carte prend toute la largeur
            if (tag !== 'tous' && shown.length % 2) shown[0].el.classList.add('is-wide');
            count.textContent = String(shown.length).padStart(2, '0');
            return shown;
        }

        async function filter(tag) {
            const n = ++job;
            buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === tag)));
            if (reduced.matches || !grid.animate) { apply(tag); measure(); return; }
            const before = new Map(list.filter((c) => !c.el.hidden).map((c) => [c, c.el.getBoundingClientRect()]));
            const leaving = [...before.keys()].filter((c) => tag !== 'tous' && !c.tags.includes(tag));
            const outs = leaving.map((c) => c.el.animate(
                [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }],
                { duration: 170, easing: 'ease-in', fill: 'forwards' }));
            await Promise.all(outs.map((a) => a.finished.catch(() => {})));
            if (n !== job) { outs.forEach((a) => a.cancel()); return; }
            const shown = apply(tag);
            outs.forEach((a) => a.cancel());
            measure();
            shown.forEach((c, i) => {
                const a = before.get(c), b = c.el.getBoundingClientRect();
                if (a && b.width) {
                    c.el.animate([
                        { transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
                        { transformOrigin: '0 0', transform: 'none' }
                    ], { duration: 480, easing: EASE });
                } else {
                    c.el.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }],
                        { duration: 380, delay: 60 + i * 25, easing: EASE, fill: 'backwards' });
                }
            });
        }
        buttons.forEach((b) => b.addEventListener('click', () => filter(b.dataset.filter)));
    })();


    /* ====== 10. Fiches détaillées ========================== */

    (function () {
        const ids = Object.keys(cards);
        const sheets = {};
        ids.forEach((id) => { sheets[id] = $('fiche-' + id); });
        if (typeof HTMLDialogElement === 'undefined') return;
        const EASE = 'cubic-bezier(.2,.85,.25,1)';

        // Position de départ de l'animation : la carte cliquée
        let away = false;
        function fromCard(id) {
            if (away) return { opacity: 0, transformOrigin: '0 0', transform: 'translateY(18px)' };
            const a = cards[id].el.getBoundingClientRect(), b = sheets[id].getBoundingClientRect();
            if (!a.width || !b.width) return { opacity: 0, transform: 'scale(.95)' };
            return {
                opacity: 0.2, transformOrigin: '0 0',
                transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
            };
        }

        function open(id, direct) {
            const d = sheets[id];
            d.querySelectorAll('img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
            sheetOpen = true;
            document.documentElement.classList.add('sheet-open');
            d.showModal();
            d.querySelector('.sheet-scroll').scrollTop = 0;
            if (reduced.matches) return;
            d.animate([direct ? { opacity: 0, transform: 'translateY(18px)' } : fromCard(id), { opacity: 1, transformOrigin: '0 0', transform: 'none' }],
                { duration: direct ? 260 : 430, easing: EASE });
        }

        async function close(id, then) {
            const d = sheets[id];
            if (!d.open || d.dataset.closing) return;
            d.dataset.closing = '1';
            if (!reduced.matches) {
                await d.animate([{ opacity: 1, transformOrigin: '0 0', transform: 'none' }, then ? { opacity: 0, transformOrigin: '0 0', transform: 'none' } : fromCard(id)],
                    { duration: then ? 130 : 280, easing: 'ease-in' }).finished.catch(() => {});
            }
            d.close();
            delete d.dataset.closing;
            if (then) { open(then, true); return; }
            resume();
        }

        function resume() {
            sheetOpen = false;
            document.documentElement.classList.remove('sheet-open');
            list.forEach((c) => { c.dirty = true; c.last = performance.now(); });
            start();
        }

        // Ouverture depuis une autre section (Compétences)
        window.ouvrirFicheProjet = (id) => { if (sheets[id]) { away = true; open(id, true); } };

        ids.forEach((id, i) => {
            const d = sheets[id];
            cards[id].el.querySelector('.bento-open').addEventListener('click', () => { away = false; open(id); });
            d.querySelector('.sheet-close').addEventListener('click', () => close(id));
            d.addEventListener('cancel', (e) => { if (e.target === d) { e.preventDefault(); close(id); } });
            // Fermeture forcée par le navigateur (deux fois Échap, geste retour)
            d.addEventListener('close', (e) => { if (e.target === d && !document.querySelector('.sheet[open]') && !d.dataset.closing) resume(); });
            d.addEventListener('click', (e) => { if (e.target === d) close(id); });
            d.querySelector('[data-prev]').addEventListener('click', () => close(id, ids[(i + ids.length - 1) % ids.length]));
            d.querySelector('[data-next]').addEventListener('click', () => close(id, ids[(i + 1) % ids.length]));
        });
    })();

    // Utilisé par les tests automatiques
    window.__projets = { cards, state: () => ({ running, quality, ambient, paused }) };
})();
