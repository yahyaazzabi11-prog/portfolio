/* ===========================================================
   skills.js — Section Compétences : du capteur à l'écran
   -----------------------------------------------------------
   Une même donnée parcourt toute la chaîne :
   distance (mm) → entier → 2 octets big-endian → trame CAN
   (calculée par lab.js) → décodage → courbe sur le moniteur.
   Simulation pédagogique, sans lien avec un montage réel.
   =========================================================== */

(function () {
    'use strict';

    const section = document.getElementById('skills');
    const scene = document.getElementById('sk-scene');
    if (!section || !scene) return;

    const $ = (id) => document.getElementById(id);
    const tr = window.t || ((s) => s);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const items = Array.from(scene.querySelectorAll('.sk-item'));


    /* ====== 1. Donnée transmise ============================ */

    const CAN_ID = 0x321;    // identifiant d'exemple
    const MIN = 50, MAX = 400;

    function encode(mm) {
        const data = [(mm >> 8) & 0xff, mm & 0xff];
        const calc = window.EmbeddedLabCalc;
        return { id: CAN_ID, data, frame: calc ? calc.buildCanFrame(CAN_ID, data) : null };
    }
    const decode = (msg) => (msg.data[0] << 8) | msg.data[1];
    const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');


    /* ====== 2. Compétences et projets associés ============= */

    const PROJECTS = {
        ros2: 'Robot mobile ROS 2', can: 'Réseau de capteurs CAN', shunt: 'Mesure par shunt', amf: 'Actionneur AMF',
        mqtt: 'Robot MQTT', gsm: 'Alarme GSM', meteo: 'Station météo'
    };
    const DOMAINS = [
        {
            code: 'ACQUISITION', title: 'Capteurs et instrumentation',
            text: 'J\'interface des capteurs sur bus I²C et SPI, et je conçois les cartes d\'acquisition, du schéma au routage.',
            badges: ['VL53L0X', 'VL6180X', 'BMP280', 'MPU9250', 'I²C', 'SPI', 'ADC', 'Conditionnement analogique', 'Électronique numérique', 'KiCad', 'LTspice', 'Conception PCB'],
            also: 'Proteus 8, VHDL, convertisseurs statiques',
            projects: [['can', 'VL6180X, HTS221, MPU9250 en I²C'], ['amf', 'Position mesurée par VL53L0X'], ['shunt', 'Carte d\'acquisition, routage PCB']]
        },
        {
            code: 'FIRMWARE', title: 'Programmation STM32',
            text: 'Je développe des firmwares en C pour acquérir, traiter et transmettre les données de capteurs sur microcontrôleurs STM32.',
            badges: ['C', 'C++', 'Cortex-M3 / M4', 'FreeRTOS', 'Interruptions', 'DMA', 'Timers · PWM', 'HAL', 'STM32CubeIDE', 'GDB · JTAG', 'Régulation PI / PID'],
            also: 'assembleur ARM, MPLAB X, commande vectorielle',
            projects: [['ros2', 'FreeRTOS, régulation PI, PWM'], ['can', 'HAL, filtres d\'ID, interruptions RX'], ['amf', 'Régulateur PID, PWM sur TIM1']]
        },
        {
            code: 'COMMUNICATIONS', title: 'Bus et communications',
            text: 'Je fais dialoguer cartes, robots et PC, du bus de terrain aux liaisons sans fil.',
            badges: ['Bus CAN', 'UART', 'SPI', 'I²C', 'MQTT · Mosquitto', 'ROS2 / micro-ROS', 'Bluetooth', 'ZigBee', 'TCP/IP · UDP'],
            also: '',
            projects: [['can', 'Trois nœuds sur bus CAN'], ['mqtt', 'Supervision MQTT, broker Mosquitto'], ['meteo', 'UART, Bluetooth et ZigBee']]
        },
        {
            code: 'INTERFACE ET VISUALISATION', title: 'IHM et visualisation',
            text: 'Je développe les interfaces PC qui décodent, tracent et comparent les mesures.',
            badges: ['Qt / C++', 'Python', 'OpenGL', 'OpenCV', 'MATLAB / Simulink', 'LabVIEW', 'Traitement du signal', 'Visualisation de données', 'Tests automatisés'],
            also: 'Scilab, filtres FIR / IIR, analyse spectrale, Java, SQL',
            projects: [['can', 'Tableau de bord Qt, vue 3D OpenGL'], ['ros2', 'IHM Qt, vision OpenCV'], ['meteo', 'Acquisition automatisée en Python']]
        }
    ];

    const panel = $('sk-panel'), info = $('sk-info'), linked = $('sk-linked'), drop = $('sk-drop');
    const jumps = Array.from(section.querySelectorAll('.sk-jump button'));
    const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18L18 6M8 6h10v10"/></svg>';
    let selected = -1, swap = 0;

    function fillPanel(i) {
        const d = DOMAINS[i];
        info.innerHTML = `<p class="sk-code">0${i + 1} / ${tr(d.code)}</p><h3>${tr(d.title)}</h3><p class="sk-text">${tr(d.text)}</p>
            <ul class="sk-badges">${d.badges.map((b) => `<li>${tr(b)}</li>`).join('')}</ul>${d.also ? `<p class="sk-also">${tr('Aussi :')} ${tr(d.also)}.</p>` : ''}`;
        linked.innerHTML = `<h4>${tr('Projets associés')}</h4><ul class="sk-projects">${d.projects.map(([id, why]) =>
            `<li><a href="#projects" data-open="${id}"><img src="projets/images/${id}.webp" alt="" width="172" height="62" decoding="async"><span><strong>${tr(PROJECTS[id])}</strong><small>${tr(why)}</small></span>${ARROW}</a></li>`).join('')}</ul>`;
    }

    function select(i, instant) {
        if (i === selected) return;
        selected = i;
        items.forEach((el, k) => el.setAttribute('aria-pressed', String(k === i)));
        jumps.forEach((el, k) => el.setAttribute('aria-pressed', String(k === i)));
        placeDrop();
        clearTimeout(swap);
        if (instant || reduced.matches) { fillPanel(i); return; }
        panel.classList.add('is-out');
        swap = setTimeout(() => { fillPanel(i); panel.classList.remove('is-out'); }, 180);
    }

    function placeDrop() {
        const el = items[selected];
        drop.style.left = (el.offsetLeft + el.offsetWidth / 2) / scene.clientWidth * 100 + '%';
    }

    items.forEach((el, i) => {
        el.addEventListener('click', () => {
            select(i);
            // Sur mobile, le panneau est sous la chaîne : on y amène le visiteur
            if (vertical()) panel.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'auto' : 'smooth' });
        });
        el.addEventListener('keydown', (e) => {
            const go = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1 }[e.key];
            if (go === undefined || !items[go]) return;
            e.preventDefault();
            items[go].focus();
            select(go);
        });
    });
    jumps.forEach((b, i) => b.addEventListener('click', () => select(i)));

    // Ouvre la vraie fiche du projet ; sans prise en charge, le lien mène à la section
    linked.addEventListener('click', (e) => {
        const a = e.target.closest('[data-open]');
        if (a && window.ouvrirFicheProjet) { e.preventDefault(); window.ouvrirFicheProjet(a.dataset.open); }
    });


    /* ====== 3. Liaisons lumineuses ========================= */

    const svg = $('sk-links');
    const NS = 'http://www.w3.org/2000/svg';
    const vertical = () => window.matchMedia('(max-width: 820px)').matches;
    const make = (name, attrs, parent) => {
        const n = document.createElementNS(NS, name);
        Object.keys(attrs).forEach((k) => n.setAttribute(k, attrs[k]));
        parent.appendChild(n);
        return n;
    };
    const links = [0, 1, 2].map(() => {
        const g = make('g', {}, svg);
        const l = { wide: make('path', { class: 'l-wide' }, g), halo: make('path', { class: 'l-halo' }, g), core: make('path', { class: 'l-core' }, g), run: make('path', { class: 'l-run' }, g), beads: [], level: 0, length: 0 };
        for (let i = 0; i < 2; i++) l.beads.push(make('circle', { class: 'l-bead', r: 5.5 }, g));
        return l;
    });
    // Impulsions réutilisées (plusieurs mesures peuvent circuler à la fois)
    const pulses = Array.from({ length: 10 }, () => {
        const g = make('g', { 'data-pulse': '' }, svg);
        make('circle', { class: 'l-dot', r: 15 }, g);
        make('circle', { class: 'l-dot', r: 5 }, g);
        return g;
    });
    const gate = $('sk-gate');
    let twist = null;

    // Position d'un point d'une image, mesurée sans les effets 3D
    function anchor(i, x, y) {
        const el = items[i], part = el.querySelector('.sk-part');
        return [el.offsetLeft + part.offsetWidth * x, el.offsetTop + part.offsetTop + part.offsetHeight * y];
    }

    function layout() {
        if (!scene.clientWidth) return;
        const v = vertical();
        let paths;
        if (v) {
            const under = (i) => items[i].offsetTop + items[i].offsetHeight + 6;
            const mid = scene.clientWidth / 2;
            const s = anchor(1, 0.5, 0.06), c = anchor(2, 0.5, 0), m = anchor(3, 0.5, 0);
            paths = [
                `M${mid} ${under(0)} L${mid} ${s[1] - 2}`,
                `M${mid} ${under(1)} L${mid} ${c[1] - 4}`,
                `M${mid} ${under(2)} L${mid} ${m[1] - 4}`
            ];
            gate.style.top = (under(2) + m[1]) / 2 + 'px';
        } else {
            gate.style.top = '';
            const a = anchor(0, 0.49, 0.72), b = anchor(1, 0.035, 0.52), c = anchor(1, 0.985, 0.36), d = anchor(2, 0.0, 0.5), e = anchor(2, 1, 0.5), f = anchor(3, 0.025, 0.42);
            const dip = anchor(0, 0.8, 0.95);
            paths = [
                `M${a[0]} ${a[1]} C${a[0] + (dip[0] - a[0]) * 0.35} ${dip[1] + 12} ${dip[0]} ${dip[1] + 16} ${dip[0] + (b[0] - dip[0]) * 0.5} ${(dip[1] + b[1]) / 2 + 12} S${b[0] - 26} ${b[1]} ${b[0]} ${b[1]}`,
                `M${c[0]} ${c[1]} C${c[0] + 24} ${c[1]} ${d[0] - 26} ${d[1]} ${d[0]} ${d[1]}`,
                `M${e[0]} ${e[1]} L${f[0]} ${f[1]}`
            ];
        }
        links.forEach((l, i) => {
            [l.wide, l.halo, l.core, l.run].forEach((p) => p.setAttribute('d', paths[i]));
            l.length = l.core.getTotalLength();
            l.beads.forEach((b, k) => {
                const p = l.core.getPointAtLength(l.length * (k ? 0.8 : 0.24));
                b.setAttribute('cx', p.x); b.setAttribute('cy', p.y);
            });
        });
        // Paire torsadée, dans l'image du bus CAN
        const t0 = anchor(2, 0.16, 0.48), t1 = anchor(2, 0.84, 0.48);
        twist = { a: t0, b: t1 };
        placeDrop();
        drawChart();
    }

    // Trace lumineuse qui suit l'impulsion
    function runLink(i, k) {
        const l = links[i];
        const tail = l.length * 0.34, head = l.length * k;
        const from = Math.max(0, head - tail);
        l.run.setAttribute('stroke-dasharray', `0 ${from} ${head - from} ${l.length}`);
        l.run.style.opacity = 0.9;
        l.level = 1;
        const p = l.core.getPointAtLength(head);
        return [p.x, p.y];
    }


    /* ====== 4. Graphique du moniteur ======================= */

    const canvas = $('sk-chart'), g = canvas.getContext('2d');
    const POINTS = 25, TE = 0.25;    // 25 mesures, une toutes les 0,25 s simulées
    const first = () => Array.from({ length: POINTS }, (_, i) => {
        const u = i / (POINTS - 1);
        const wave = 195 + 38 * Math.sin(u * 17) + 95 * Math.exp(-Math.pow((u - 0.45) / 0.09, 2));
        const end = clamp((u - 0.78) / 0.22, 0, 1);
        return Math.round(wave + (250 - wave) * end * end * (3 - 2 * end));
    });
    let data = first(), slide = 1, shown = data[POINTS - 1], glow = 0;

    function push(mm) {
        data.push(mm);
        data.shift();
        slide = 0;
        glow = 1;
        shown = mm;
        canvas.setAttribute('aria-label', tr('Courbe de distance simulée, dernière valeur : {n} millimètres', { n: mm }));
    }

    function drawChart() {
        const box = canvas.parentElement;
        const w = canvas.offsetWidth, h = canvas.offsetHeight;
        if (!w || !box) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * 1.25;
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        const u = w / 280;                          // unité : tout suit la taille du moniteur
        const font = Math.max(8.5, 11 * u);
        const L = 14 * u + font * 1.9, R = w - 17 * u, T = 25 * u + font * 1.1, B = h - 12 * u - font * 1.25;
        const Y = (v) => B - v / 450 * (B - T);
        const X = (i) => L + i / (POINTS - 1) * (R - L);
        g.font = `500 ${font}px "IBM Plex Sans", Arial, sans-serif`;
        g.lineWidth = Math.max(0.7, u);
        g.strokeStyle = 'rgba(90,170,200,.26)';
        g.fillStyle = '#d7e6ee';
        g.beginPath();
        g.textAlign = 'right';
        for (let v = 0; v <= 400; v += 100) { g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.fillText(v, L - 6 * u, Y(v) + font * 0.35); }
        const off = (1 - slide) * (X(1) - X(0));
        for (let i = 0; i <= 6; i++) { const x = L + i / 6 * (R - L); g.moveTo(x, T); g.lineTo(x, B); }
        g.stroke();
        g.strokeStyle = 'rgba(225,238,245,.75)';
        g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
        g.textAlign = 'left';
        g.fillText('Distance (mm)', 13 * u, 9 * u + font);
        g.fillText('−' + (POINTS - 1) * TE + ' s', L, B + font * 1.3);
        g.textAlign = 'right';
        g.fillText('t (s)', R, B + font * 1.3);
        g.font = `700 ${font * 1.55}px "IBM Plex Sans", Arial, sans-serif`;
        g.fillStyle = '#fff';
        g.fillText(shown + ' mm', R, 9 * u + font * 1.35);

        // Courbe lissée passant par chaque mesure
        g.save();
        g.beginPath(); g.rect(L, 0, R - L + 9 * u, h); g.clip();
        const line = new Path2D();
        const last = POINTS - 1;
        const val = (i) => (i === last ? data[last - 1] + (data[last] - data[last - 1]) * slide : data[clamp(i, 0, last)]);
        const px = (i) => (i === last ? R : X(i) + off);
        line.moveTo(px(0), Y(val(0)));
        for (let i = 0; i < last; i++) {
            const y0 = Y(val(Math.max(0, i - 1))), y1 = Y(val(i)), y2 = Y(val(i + 1)), y3 = Y(val(Math.min(last, i + 2)));
            const dx = (px(i + 1) - px(i)) / 3, lo = Math.min(y1, y2), hi = Math.max(y1, y2);
            line.bezierCurveTo(px(i) + dx, clamp(y1 + (y2 - y0) / 6, lo, hi), px(i + 1) - dx, clamp(y2 - (y3 - y1) / 6, lo, hi), px(i + 1), y2);
        }
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(24,228,247,.2)'; g.lineWidth = 8 * u; g.stroke(line);
        g.strokeStyle = '#18e4f7'; g.lineWidth = Math.max(1.6, 2.6 * u); g.stroke(line);
        const y = Y(val(last));
        g.fillStyle = `rgba(24,228,247,${0.25 + glow * 0.35})`;
        g.beginPath(); g.arc(R, y, (8 + glow * 7) * u, 0, 7); g.fill();
        g.fillStyle = '#7ef5ff';
        g.beginPath(); g.arc(R, y, 4.6 * u, 0, 7); g.fill();
        g.restore();
    }


    /* ====== 5. Trajet d'une mesure ========================= */

    // Durées en secondes des étapes de la démonstration
    const STEPS = [
        { t: 1.0, say: (p) => tr('1/7 · Le capteur mesure {n} mm', { n: p.mm }) },
        { t: 0.8, say: () => tr('2/7 · La mesure part vers le STM32') },
        { t: 1.0, say: (p) => tr('3/7 · Le STM32 traite la valeur {n}', { n: p.mm }) },
        { t: 1.1, say: (p) => tr('4/7 · Encodage : {n} → {h}', { n: p.mm, h: p.msg.data.map(hex).join(' ') }) },
        { t: 1.5, say: () => tr('5/7 · La trame traverse le bus CAN') },
        { t: 0.8, say: () => tr('6/7 · Passerelle CAN-PC vers le moniteur') },
        { t: 0.9, say: (p) => tr('7/7 · Décodage : {n} mm affichés', { n: decode(p.msg) }) }
    ];
    const RAPID = 0.2;               // une mesure envoyée par le curseur va 5 fois plus vite
    const SCRIPT = [250, 180, 320, 140, 275, 90, 360, 210];

    const range = $('sk-range'), out = $('sk-range-out'), mm = $('sk-mm'), target = $('sk-target');
    const status = $('sk-status'), play = $('sk-play'), pop1 = $('sk-pop-mcu'), pop2 = $('sk-pop-can');
    const beams = Array.from(section.querySelectorAll('[data-beam]')), spots = Array.from(section.querySelectorAll('[data-spot]'));
    const leds = {};
    section.querySelectorAll('[data-led]').forEach((n) => { leds[n.dataset.led] = n; });
    const modeButtons = Array.from(section.querySelectorAll('[data-mode]'));

    let distance = 250, place = 250, mode = reduced.matches ? 'manual' : 'auto', running = false, paused = false;
    let packets = [], script = 0, wait = 0, sinceRapid = 1, clock = 0;
    const fx = { beam: 0, mcu: 0, tx: 0, rx: 0, gate: 0, screen: 0 };
    const idle = () => tr('Simulation pédagogique');

    function setDistance(v, fromSlider) {
        distance = clamp(Math.round(v), MIN, MAX);
        if (!fromSlider) range.value = distance;
        range.style.setProperty('--fill', (distance - MIN) / (MAX - MIN) * 100 + '%');
        range.setAttribute('aria-valuetext', distance + tr(' millimètres'));
        out.textContent = distance + ' mm';
        mm.textContent = distance + ' mm';
    }

    function launch(rapid) {
        packets.push({ mm: distance, rapid, step: 0, k: 0, msg: null });
        wake();
    }

    function setMode(m) {
        mode = m;
        modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    }

    function label() {
        const text = !running ? tr('Animer le signal') : paused ? tr('Reprendre') : tr('Pause');
        play.querySelector('span').textContent = text;
        play.querySelector('path').setAttribute('d', running && !paused ? 'M6 4h4.500v16H6zM13.500 4H18v16h-4.500z' : 'M6 3.500l14 8.500-14 8.500z');
    }

    play.addEventListener('click', () => {
        if (!running) {
            running = true;
            paused = false;
            packets = packets.filter((p) => p.rapid);
            launch(false);
        } else {
            paused = !paused;
            if (paused) status.textContent = tr('En pause');
        }
        label();
        wake();
    });

    function finish() {
        running = false;
        label();
        status.textContent = idle();
    }

    $('sk-reset').addEventListener('click', () => {
        packets = [];
        script = 0;
        wait = 0;
        paused = false;
        Object.keys(fx).forEach((k) => { fx[k] = 0; });
        data = first();
        shown = data[POINTS - 1];
        slide = 1;
        setDistance(250);
        pop1.classList.remove('is-on');
        pop2.classList.remove('is-on');
        finish();
        wake();
    });

    modeButtons.forEach((b) => b.addEventListener('click', () => {
        setMode(b.dataset.mode);
        // En automatique, la démonstration s'enchaîne avec d'autres distances
        if (mode === 'auto' && !running) play.click();
    }));

    range.addEventListener('input', () => {
        setMode('manual');
        setDistance(Number(range.value), true);
        if (paused) { paused = false; label(); }
        if (sinceRapid > 0.16) { sinceRapid = 0; launch(true); }
        wake();
    });
    // La dernière position du curseur est toujours transmise
    range.addEventListener('change', () => launch(true));

    // Avance d'une étape ; renvoie true quand la mesure est arrivée
    function advance(p, dt) {
        const s = STEPS[p.step];
        p.k += dt / (s.t * (p.rapid ? RAPID : 1));
        while (p.k >= 1) {
            p.k -= 1;
            p.step++;
            if (p.step === 2) p.msg = encode(p.mm);
            if (p.step === 3) {
                pop1.innerHTML = `${p.mm}<span>→ ${p.msg.data.map(hex).join(' ')}</span>`;
                pop2.innerHTML = `ID 0x${p.msg.id.toString(16).toUpperCase()}<span>${p.msg.data.map(hex).join(' ')}</span>`;
            }
            if (p.step === 6) push(decode(p.msg));
            if (p.step === STEPS.length) return true;
            if (!p.rapid) status.textContent = STEPS[p.step].say(p);
        }
        return false;
    }

    const ease = (k) => k * k * (3 - 2 * k);

    function paintPackets() {
        links.forEach((l) => { l.run.style.opacity = 0; });
        let n = 0, enc = false, bus = false;
        const spot = (x, y) => {
            const e = pulses[n++];
            if (!e) return;
            e.style.opacity = 1;
            e.setAttribute('transform', `translate(${x} ${y})`);
        };
        packets.forEach((p) => {
            const k = ease(p.k);
            if (p.step === 0) fx.beam = 1;
            else if (p.step === 1) spot(...runLink(0, k));
            else if (p.step === 2) fx.mcu = 1;
            else if (p.step === 3) { fx.mcu = 1; enc = true; bus = true; }
            else if (p.step === 4) {
                bus = true;
                if (p.k < 0.35) spot(...runLink(1, ease(p.k / 0.35)));
                else if (twist) {
                    const u = ease((p.k - 0.35) / 0.65);
                    spot(twist.a[0] + (twist.b[0] - twist.a[0]) * u, twist.a[1] + Math.sin(u * Math.PI * 4) * 5);
                    if (u < 0.45) fx.tx = 1; else fx.rx = 1;
                }
            } else if (p.step === 5) { spot(...runLink(2, k)); fx.rx = 1; if (p.k > 0.3) fx.gate = 1; }
            else fx.screen = 1;
        });
        for (; n < pulses.length; n++) pulses[n].style.opacity = 0;
        pop1.classList.toggle('is-on', enc);
        pop2.classList.toggle('is-on', bus);
    }

    const setLed = (name, level) => { if (leds[name]) leds[name].style.opacity = level; };

    function paintEffects(dt, t) {
        const fade = Math.exp(-dt * 5);
        const flick = (f) => (Math.sin(t * f) > 0 ? 1 : 0.25);
        beams.forEach((b, i) => { b.style.opacity = 0.62 + fx.beam * (0.24 + 0.18 * Math.sin(t * 26 + i * 2)); });
        beams.forEach((b, i) => b.setAttribute('stroke-dashoffset', -t * 34 * (i ? -1 : 1)));
        spots.forEach((s) => { s.style.opacity = 0.55 + fx.beam * 0.45; });
        setLed('power', 1);
        setLed('mcu1', fx.mcu > 0.1 ? flick(31) : 0.18);
        setLed('mcu2', fx.mcu > 0.1 ? flick(23) : 0.18);
        setLed('core', fx.mcu * (0.55 + 0.25 * Math.sin(t * 18)));
        setLed('tx', fx.tx > 0.1 ? flick(38) : 0.2);
        setLed('rx', fx.rx > 0.1 ? flick(34) : 0.2);
        setLed('can1', 1);
        setLed('can2', 1);
        gate.style.filter = fx.gate > 0.05 ? `drop-shadow(0 0 ${10 * fx.gate}px var(--sk-neon))` : '';
        links.forEach((l) => {
            l.halo.style.opacity = 0.2 + l.level * 0.35;
            l.wide.style.opacity = 0.1 + l.level * 0.16;
            l.level *= fade;
        });
        Object.keys(fx).forEach((k) => { fx[k] *= fade; });
        place += (distance - place) * (1 - Math.exp(-dt * 9));
        placeTarget();
        slide = Math.min(1, slide + dt * 4.5);
        glow *= Math.exp(-dt * 2.6);
        drawChart();
    }

    function placeTarget() {
        const u = (place - MIN) / (MAX - MIN);
        target.style.left = 57 + u * 26 + '%';
        const x = (0.57 + u * 0.26) * 315 + 7;
        beams.forEach((b) => b.setAttribute('x2', x));
        spots.forEach((s) => s.setAttribute('cx', x));
    }


    /* ====== 6. Boucle : arrêtée hors écran ================= */

    let visible = false, looping = false, last = 0, quiet = 0;

    function frame(now) {
        if (!visible || document.hidden || live.hidden) { looping = false; return; }
        const dt = Math.min((now - last) / 1000, 0.2);
        last = now;
        if (!paused) {
            clock += dt;
            sinceRapid += dt;
            packets = packets.filter((p) => {
                const done = advance(p, dt);
                if (done && !p.rapid) {
                    if (mode === 'auto') wait = 0.9;
                    else finish();
                }
                return !done;
            });
            if (running && mode === 'auto' && wait > 0) {
                wait -= dt;
                if (wait <= 0) {
                    script = (script + 1) % SCRIPT.length;
                    setDistance(SCRIPT[script]);
                    launch(false);
                    status.textContent = STEPS[0].say(packets[packets.length - 1]);
                }
            } else if (running && !packets.some((p) => !p.rapid)) finish();
            paintPackets();
            paintEffects(dt, clock);
        }
        const active = packets.length || wait > 0 || Math.abs(distance - place) > 0.4 || slide < 1 || glow > 0.02 || fx.beam > 0.02 || fx.mcu > 0.02 || fx.rx > 0.02;
        quiet = active && !paused ? 0 : quiet + dt;
        if (quiet < 0.6) requestAnimationFrame(frame);
        else looping = false;
    }

    function wake() {
        quiet = 0;
        if (looping || !visible) return;
        looping = true;
        last = performance.now();
        requestAnimationFrame(frame);
    }

    const live = $('sk-live'), table = $('sk-list');
    new IntersectionObserver((e) => {
        visible = e[e.length - 1].isIntersecting;
        if (visible) wake();
    }, { threshold: 0.02 }).observe(live);
    document.addEventListener('visibilitychange', wake);

    // Première étape annoncée au lancement
    play.addEventListener('click', () => {
        const p = packets.find((q) => !q.rapid);
        if (running && !paused && p) status.textContent = STEPS[p.step].say(p);
    });


    /* ====== 7. Inclinaison 3D suivant la souris ============ */

    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        items.forEach((el, i) => {
            const part = el.querySelector('.sk-part'), force = i === 1 ? 11 : 6;
            el.addEventListener('pointermove', (e) => {
                if (reduced.matches) return;
                const r = el.getBoundingClientRect();
                part.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * force + 'deg');
                part.style.setProperty('--rx', (0.5 - (e.clientY - r.top) / r.height) * force + 'deg');
            });
            el.addEventListener('pointerleave', () => {
                part.style.removeProperty('--ry');
                part.style.removeProperty('--rx');
            });
        });
    }


    /* ====== 8. Vue interactive ou liste ==================== */

    const views = Array.from(section.querySelectorAll('[data-view]'));
    views.forEach((b) => b.addEventListener('click', () => {
        const list = b.dataset.view === 'list';
        views.forEach((v) => v.setAttribute('aria-pressed', String(v === b)));
        live.hidden = list;
        table.hidden = !list;
        if (!list) { layout(); wake(); }
    }));

    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(scene);
    else window.addEventListener('resize', layout);
    scene.querySelectorAll('img').forEach((im) => { if (!im.complete) im.addEventListener('load', layout); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawChart);

    window.addEventListener('langchange', () => {
        fillPanel(selected);
        label();
        if (!running) status.textContent = idle();
        setDistance(distance);
        drawChart();
    });

    setMode(mode);
    setDistance(250);
    select(1, true);
    layout();
    placeTarget();
    paintEffects(0, 0);

    // Utilisé par les tests automatiques
    window.__skills = { state: () => ({ mode, running, paused, distance, shown, looping, packets: packets.length, last: data[POINTS - 1], selected }), encode, decode };
})();
