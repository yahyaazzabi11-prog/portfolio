/* ===========================================================
   hero.js — Accueil : simulation 3D d'Agent Y-1
   -----------------------------------------------------------
   - Modèle : assets/models/Agent-Y1.glb (unités en mètres,
     Y vertical, +Z vers l'avant).
   - Cinématique différentielle : les vitesses des roues gauche
     et droite sont calculées, puis le robot en découle.
   - Trajets : A* sur grille, puis lissage et poursuite.
   - LiDAR : 120°, vrai lancer de rayons sur les obstacles.
   =========================================================== */

(function () {
    'use strict';

    const t_ = window.t || ((s) => s);    // traduction (t désigne souvent un temps ici)
    const num = (v, d) => (document.documentElement.lang === 'en' ? v.toFixed(d) : v.toFixed(d).replace('.', ','));

    const home = document.getElementById('hero');
    const canvas = document.getElementById('home-canvas');
    if (!home || !canvas) return;

    const $ = (id) => document.getElementById(id);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const isLight = () => root.getAttribute('data-theme') === 'light';


    /* ====== 1. Constantes physiques (SI) =================== */

    const WHEEL_R = 0.035;          // rayon des roues du modèle
    const TRACK = 0.138;            // écart entre roues gauche et droite
    const BODY_R = 0.118;           // encombrement au sol
    const V_AUTO = 0.24, V_CLICK = 0.42, V_MANUAL = 0.45;
    const ACCEL = 0.55, BRAKE = 0.8, W_MAX = 2.4;
    const FOV = 120 * Math.PI / 180;
    const RANGE = 0.26;             // portée affichée du LiDAR
    const RAYS = 73;
    const NOSE = 0.094;             // origine du faisceau, à l'avant du robot
    const START = { x: 0, z: 0, yaw: -0.6 };
    const NORTH = 128 + START.yaw * 180 / Math.PI;    // cap 128° au départ

    // Obstacles : centre, côté et rotation (m, rad)
    const BLOCKS = [
        { x: -0.186, z: 0.214, s: 0.047, a: 0.62 },
        { x: 0.184, z: 0.13, s: 0.043, a: 0.5 },
        { x: -0.212, z: -0.04, s: 0.036, a: 0.35 },
        { x: -0.186, z: -0.262, s: 0.038, a: 0.75 },
        { x: 0.236, z: -0.3, s: 0.038, a: 0.3 }
    ];


    /* ====== 2. Géométrie : distances et rayons ============= */

    // Distance signée d'un point au bord d'un bloc (rectangle orienté)
    function toBlock(b, x, z) {
        const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dz = z - b.z;
        const u = dx * c - dz * s, v = dx * s + dz * c, h = b.s / 2;
        const qx = Math.abs(u) - h, qz = Math.abs(v) - h;
        return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
    }
    const clearance = (x, z) => BLOCKS.reduce((m, b) => Math.min(m, toBlock(b, x, z)), 9);

    // Intersection exacte rayon / bloc (méthode des tranches dans le repère du bloc)
    function castRay(x, z, dx, dz, max) {
        let best = max, hit = null;
        for (const b of BLOCKS) {
            const c = Math.cos(b.a), s = Math.sin(b.a), px = x - b.x, pz = z - b.z, h = b.s / 2;
            const ox = px * c - pz * s, oz = px * s + pz * c, rx = dx * c - dz * s, rz = dx * s + dz * c;
            const t1 = (-h - ox) / (rx || 1e-9), t2 = (h - ox) / (rx || 1e-9), t3 = (-h - oz) / (rz || 1e-9), t4 = (h - oz) / (rz || 1e-9);
            const near = Math.max(Math.min(t1, t2), Math.min(t3, t4)), far = Math.min(Math.max(t1, t2), Math.max(t3, t4));
            if (far > 0 && near < far && near > 0 && near < best) { best = near; hit = b; }
        }
        return { d: best, hit };
    }


    /* ====== 3. Zone de circulation et A* =================== */

    const CELL = 0.02, COLS = 76, ROWS = 76, OX = -0.76, OZ = -0.86;
    // free : passage confortable pour A* ; roam : limite stricte du pilotage manuel
    const free = new Uint8Array(COLS * ROWS), roam = new Uint8Array(COLS * ROWS), margin = new Float32Array(COLS * ROWS);
    const cellX = (i) => OX + (i + 0.5) * CELL, cellZ = (j) => OZ + (j + 0.5) * CELL;
    const cellOf = (x, z) => [Math.floor((x - OX) / CELL), Math.floor((z - OZ) / CELL)];
    const within = (mask, x, z) => { const [i, j] = cellOf(x, z); return i >= 0 && j >= 0 && i < COLS && j < ROWS && mask[j * COLS + i] === 1; };
    const isFree = (x, z) => within(free, x, z);

    // Cellule accessible la plus proche d'un point demandé
    function nearest(x, z, reach) {
        let best = null, d = 1e9;
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
            const k = j * COLS + i;
            if (!free[k] || (reach && !reach[k])) continue;
            const e = Math.hypot(cellX(i) - x, cellZ(j) - z);
            if (e < d) { d = e; best = [i, j]; }
        }
        return best;
    }

    const NEXT = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

    function flood(from) {
        const seen = new Uint8Array(COLS * ROWS), stack = [from];
        seen[from[1] * COLS + from[0]] = 1;
        while (stack.length) {
            const [i, j] = stack.pop();
            NEXT.forEach(([a, b]) => {
                const u = i + a, v = j + b, k = v * COLS + u;
                if (u < 0 || v < 0 || u >= COLS || v >= ROWS || seen[k] || !free[k]) return;
                seen[k] = 1;
                stack.push([u, v]);
            });
        }
        return seen;
    }

    function clearLine(a, b) {
        const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.5));
        for (let i = 0; i <= n; i++) if (!isFree(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
        return true;
    }

    function findPath(sx, sz, gx, gz) {
        const s = nearest(sx, sz);
        if (!s) return null;
        const g = nearest(gx, gz, flood(s));
        if (!g) return null;
        const start = s[1] * COLS + s[0], goal = g[1] * COLS + g[0];
        const cost = new Float32Array(COLS * ROWS).fill(1e9), from = new Int32Array(COLS * ROWS).fill(-1), done = new Uint8Array(COLS * ROWS);
        const h = (k) => { const dx = Math.abs(k % COLS - g[0]), dz = Math.abs(Math.floor(k / COLS) - g[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
        const open = [[h(start), start]];
        cost[start] = 0;
        while (open.length) {
            let m = 0;
            for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
            const k = open[m][1];
            open[m] = open[open.length - 1];
            open.pop();
            if (done[k]) continue;
            done[k] = 1;
            if (k === goal) break;
            const i = k % COLS, j = Math.floor(k / COLS);
            for (const [a, b, w] of NEXT) {
                const u = i + a, v = j + b, q = v * COLS + u;
                if (u < 0 || v < 0 || u >= COLS || v >= ROWS || !free[q] || done[q]) continue;
                // Longer un obstacle coûte plus cher : le robot garde ses distances
                const c = cost[k] + w * (1 + clamp(0.05 - margin[q], 0, 0.05) * 30);
                if (c < cost[q]) { cost[q] = c; from[q] = k; open.push([c + h(q), q]); }
            }
        }
        if (from[goal] < 0 && goal !== start) return null;
        let pts = [];
        for (let k = goal; k >= 0; k = from[k]) pts.push({ x: cellX(k % COLS), z: cellZ(Math.floor(k / COLS)) });
        pts.reverse();
        if (isFree(gx, gz)) pts[pts.length - 1] = { x: gx, z: gz };
        pts[0] = { x: sx, z: sz };
        // Supprime les détours inutiles, puis arrondit les angles si le passage reste libre
        const cut = [pts[0]];
        for (let i = 0; i < pts.length - 1;) {
            let j = pts.length - 1;
            while (j > i + 1 && !clearLine(pts[i], pts[j])) j--;
            cut.push(pts[j]);
            i = j;
        }
        let path = cut;
        for (let r = 0; r < 4; r++) {
            const out = [path[0]];
            for (let i = 1; i < path.length - 1; i++) {
                const p = path[i], a = path[i - 1], b = path[i + 1];
                const q1 = { x: p.x + (a.x - p.x) * 0.25, z: p.z + (a.z - p.z) * 0.25 }, q2 = { x: p.x + (b.x - p.x) * 0.25, z: p.z + (b.z - p.z) * 0.25 };
                if (clearLine(q1, q2)) out.push(q1, q2); else out.push(p);
            }
            out.push(path[path.length - 1]);
            path = out;
        }
        // Rééchantillonnage régulier
        const even = [path[0]];
        let rest = 0.01;
        for (let i = 1; i < path.length; i++) {
            const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z);
            while (rest <= l) { even.push({ x: a.x + (b.x - a.x) * rest / l, z: a.z + (b.z - a.z) * rest / l }); rest += 0.01; }
            rest -= l;
        }
        even.push(path[path.length - 1]);
        return even;
    }


    /* ====== 4. Robot : commande et cinématique ============= */

    const bot = { x: START.x, z: START.z, yaw: START.yaw, vl: 0, vr: 0, v: 0, w: 0, wheel: { l: 0, r: 0 }, lidar: 0, hits: [], near: RANGE };
    const keys = { up: false, down: false, left: false, right: false, brake: false };
    let stuck = 0, back = 0, turning = false;
    let mode = 'auto', path = null, progress = 0, cruise = V_AUTO, wait = 2.6, trips = 0, paused = false, showLidar = true;

    function scan() {
        const ox = bot.x + Math.sin(bot.yaw) * NOSE, oz = bot.z + Math.cos(bot.yaw) * NOSE;
        bot.near = RANGE;
        bot.hits = [];
        for (let i = 0; i < RAYS; i++) {
            const a = bot.yaw + (i / (RAYS - 1) - 0.5) * FOV, dx = Math.sin(a), dz = Math.cos(a);
            const r = castRay(ox, oz, dx, dz, RANGE);
            bot.hits.push({ dx, dz, d: r.d, hit: r.hit });
            if (r.d < bot.near) bot.near = r.d;
        }
        bot.ox = ox;
        bot.oz = oz;
    }

    function goTo(x, z, speed) {
        const p = findPath(bot.x, bot.z, x, z);
        if (!p || p.length < 4) return false;
        path = p;
        progress = 0;
        cruise = speed;
        const end = p[p.length - 1];
        if (view) view.target(end.x, end.z, speed === V_CLICK);
        return true;
    }

    function pickAuto() {
        trips++;
        // Un trajet sur trois ramène le robot vers sa position de présentation
        if (trips % 3 === 0 && Math.hypot(bot.x - START.x, bot.z - START.z) > 0.12) return goTo(START.x, START.z, V_AUTO);
        for (let n = 0; n < 40; n++) {
            const x = OX + Math.random() * COLS * CELL, z = OZ + Math.random() * ROWS * CELL, d = Math.hypot(x - bot.x, z - bot.z);
            if (d > 0.16 && d < 0.5 && isFree(x, z) && clearance(x, z) > BODY_R + 0.02 && goTo(x, z, V_AUTO)) return true;
        }
        return false;
    }

    // Consigne (v, w) selon le mode
    function command(dt) {
        if (mode === 'manual') {
            const gas = (keys.up ? 1 : 0) - (keys.down ? 0.7 : 0), turn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
            // Assistance : ralentit à l'approche d'un obstacle
            const limit = gas > 0 ? clamp((bot.near - 0.02) * 5, 0.12, 1) : 1;
            return keys.brake ? { v: 0, w: 0, hard: true } : { v: gas * V_MANUAL * limit, w: turn * W_MAX * 0.75 };
        }
        if (!path) {
            if (mode === 'auto' && (wait -= dt) <= 0) wait = pickAuto() ? 2.2 + Math.random() * 1.8 : 1;
            return { v: 0, w: 0 };
        }
        if (back > 0) {
            // Recule ou avance du côté le plus dégagé
            back -= dt;
            const fx = Math.sin(bot.yaw) * 0.03, fz = Math.cos(bot.yaw) * 0.03;
            const ahead = isFree(bot.x + fx, bot.z + fz) ? 1 : 0, room = clearance(bot.x + fx, bot.z + fz) - clearance(bot.x - fx, bot.z - fz);
            return { v: (room + ahead * 0.01 > 0 ? 1 : -1) * 0.09, w: 0 };
        }
        const last = path.length - 1;
        // Point du trajet le plus proche, sans jamais revenir en arrière
        let d = 1e9;
        for (let i = progress; i < Math.min(last + 1, progress + 14); i++) {
            const e = Math.hypot(path[i].x - bot.x, path[i].z - bot.z);
            if (e < d) { d = e; progress = i; }
        }
        const end = path[last], left = Math.hypot(end.x - bot.x, end.z - bot.z), along = (last - progress) * 0.01;
        if (left < 0.012 || (progress >= last - 1 && left < 0.03)) {
            path = null;
            if (mode === 'goto') { mode = 'auto'; wait = 5; ui(); }
            if (view) view.arrived();
            return { v: 0, w: 0 };
        }
        // Bloqué ou sorti du passage : le robot se dégage, puis recalcule son chemin
        stuck = Math.abs(bot.v) < 0.004 && Math.abs(bot.w) < 0.05 ? stuck + dt : 0;
        if (bot.bump > 0 || stuck > 0.8) {
            stuck = 0;
            if (!goTo(end.x, end.z, cruise)) path = null;
            back = 0.45;
            return { v: 0, w: 0 };
        }
        const aim = path[Math.min(last, progress + (Math.abs(bot.v) > 0.2 ? 5 : 3))];
        const err = wrap(Math.atan2(aim.x - bot.x, aim.z - bot.z) - bot.yaw);
        const stop = Math.sqrt(2 * BRAKE * 0.45 * Math.max(0.0008, Math.max(along, left) - 0.004));
        // Grand écart de cap : pivot sur place avant de repartir
        turning = Math.abs(err) > (turning ? 0.12 : 0.62);
        // Virage à venir : on ralentit pour rester sur la trajectoire
        const next = path[Math.min(last, progress + 14)], bend = Math.abs(wrap(Math.atan2(next.x - aim.x, next.z - aim.z) - bot.yaw));
        const v = turning ? 0 : Math.min(cruise * clamp(1.15 - bend * 0.75, 0.3, 1), stop) * Math.max(0.2, Math.cos(err * 1.6));
        return { v, w: clamp(err * 6, -W_MAX * 0.75, W_MAX * 0.75) };
    }

    function step(dt) {
        const c = command(dt);
        // Vitesses de roues demandées, puis accélération limitée roue par roue
        const goalL = c.v - c.w * TRACK / 2, goalR = c.v + c.w * TRACK / 2;
        const ramp = (cur, goal) => {
            const a = (Math.abs(goal) < Math.abs(cur) || goal * cur < 0 ? (c.hard ? BRAKE * 2.5 : BRAKE) : ACCEL) * dt;
            return cur + clamp(goal - cur, -a, a);
        };
        bot.vl = ramp(bot.vl, goalL);
        bot.vr = ramp(bot.vr, goalR);
        bot.v = (bot.vl + bot.vr) / 2;
        bot.w = (bot.vr - bot.vl) / TRACK;
        const yaw = bot.yaw + bot.w * dt, mid = bot.yaw + bot.w * dt / 2;
        const x = bot.x + Math.sin(mid) * bot.v * dt, z = bot.z + Math.cos(mid) * bot.v * dt;
        bot.yaw = yaw;
        const gap = clearance(x, z), was = clearance(bot.x, bot.z);
        const inside = within(roam, x, z) || !within(roam, bot.x, bot.z);
        // Collision ou bord de zone : translation refusée, moteurs coupés
        if ((gap < BODY_R && gap < was) || (!inside && mode === 'manual')) {
            bot.vl = -bot.w * TRACK / 2;
            bot.vr = bot.w * TRACK / 2;
            bot.v = 0;
            bot.bump = 0.25;
        } else { bot.x = x; bot.z = z; }
        // Rotation des roues = distance réellement parcourue / rayon
        bot.wheel.l += bot.vl * dt / WHEEL_R;
        bot.wheel.r += bot.vr * dt / WHEEL_R;
        bot.bump = Math.max(0, (bot.bump || 0) - dt);
        bot.lidar += dt * 4.2;
    }


    /* ====== 5. Interface =================================== */

    const speedEl = $('home-speed'), capEl = $('home-cap'), rangeEl = $('home-range'), hint = $('home-hint');
    const state = $('home-state'), pauseBtn = $('home-pause'), autoBtn = $('home-auto'), manualBtn = $('home-manual'), beamBtn = $('home-beam');
    const pads = Array.from(home.querySelectorAll('[data-go]'));

    function ui() {
        home.classList.toggle('is-manual', mode === 'manual');
        autoBtn.setAttribute('aria-pressed', String(mode !== 'manual'));
        manualBtn.setAttribute('aria-pressed', String(mode === 'manual'));
        beamBtn.setAttribute('aria-pressed', String(showLidar));
        state.classList.toggle('is-paused', paused);
        pauseBtn.setAttribute('aria-label', paused ? t_('Reprendre la simulation') : t_('Mettre la simulation en pause'));
        pauseBtn.querySelector('path').setAttribute('d', paused ? 'M10 8.500l7 4-7 4z' : 'M9.700 8.500v7M14.300 8.500v7');
        const touch = window.matchMedia('(hover: none)').matches;
        hint.textContent = mode === 'manual' ? (touch ? t_('Pilotez avec les flèches') : t_('Flèches ou ZQSD · Espace : frein · Échap')) : touch ? t_('Touchez le sol pour définir une cible') : t_('Cliquez pour définir une cible');
    }

    function telemetry() {
        speedEl.textContent = num(Math.abs(paused ? 0 : bot.v), 2) + ' m/s';
        const deg = Math.round(((NORTH - bot.yaw * 180 / Math.PI) % 360 + 360) % 360) % 360;
        capEl.textContent = deg + '°';
        rangeEl.textContent = !showLidar ? t_('masqué') : Math.round(FOV * 180 / Math.PI) + '°' + (bot.near < RANGE ? ' · ' + Math.round(bot.near * 100) + ' cm' : '');
    }

    function setMode(m) {
        mode = m;
        Object.keys(keys).forEach((k) => { keys[k] = false; });
        pads.forEach((b) => b.classList.remove('is-down'));
        path = null;
        back = 0;
        wait = 1.2;
        if (view) view.arrived();
        ui();
        start();
    }
    function setPaused(p) { paused = p; ui(); telemetry(); start(); }

    autoBtn.addEventListener('click', () => { setMode('auto'); setPaused(false); });
    manualBtn.addEventListener('click', () => { setMode('manual'); setPaused(false); canvas.focus({ preventScroll: true }); });
    pauseBtn.addEventListener('click', () => setPaused(!paused));
    beamBtn.addEventListener('click', () => { showLidar = !showLidar; ui(); telemetry(); if (view) view.dirty = true; start(); });
    $('home-reset').addEventListener('click', () => {
        Object.assign(bot, { x: START.x, z: START.z, yaw: START.yaw, vl: 0, vr: 0, v: 0, w: 0, bump: 0 });
        trips = 0;
        setMode('auto');
        wait = 2.6;
        paused = false;
        if (view) { view.pull = 0; view.dirty = true; }
        scan();
        ui();
        telemetry();
        start();
    });

    const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', z: 'up', w: 'up', s: 'down', q: 'left', a: 'left', d: 'right', ' ': 'brake' };
    // Clavier actif seulement si la simulation est sélectionnée (canvas ou commande tactile)
    canvas.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Escape' && mode === 'manual') { e.preventDefault(); setMode('auto'); return; }
        const k = KEYMAP[e.key] || KEYMAP[e.key.toLowerCase()];
        if (!k) return;
        e.preventDefault();
        if (mode !== 'manual') setMode('manual');
        if (paused) setPaused(false);
        keys[k] = true;
    });
    canvas.addEventListener('keyup', (e) => { const k = KEYMAP[e.key] || KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false; });
    // Le contour n'apparaît que pour une sélection au clavier (Tab)
    let pointer = false;
    canvas.addEventListener('pointerdown', () => { pointer = true; setTimeout(() => { pointer = false; }, 400); });
    canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible') && mode !== 'manual' && !pointer) home.classList.add('is-focus'); });
    canvas.addEventListener('blur', () => { home.classList.remove('is-focus'); Object.keys(keys).forEach((k) => { keys[k] = false; }); });
    pads.forEach((b) => {
        const set = (on) => { keys[b.dataset.go] = on; b.classList.toggle('is-down', on); };
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (b.setPointerCapture) b.setPointerCapture(e.pointerId); set(true); start(); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, () => set(false)));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    canvas.addEventListener('click', (e) => {
        if (!view) return;
        const r = canvas.getBoundingClientRect(), p = view.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        if (!p) return;
        if (mode === 'manual') setMode('auto');
        if (paused) setPaused(false);
        if (goTo(p.x, p.z, V_CLICK)) mode = 'goto';
        ui();
        start();
    });


    /* ====== 6. Scène Three.js ============================== */

    let view = null, quality = 1.6;

    function build(T, gltf) {
        const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFShadowMap;
        const scene = new T.Scene();
        const pm = new T.PMREMGenerator(renderer);
        scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
        pm.dispose();

        const V3 = T.Vector3;
        const paintable = (w, h, paint, srgb) => {
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            paint(c.getContext('2d'), w, h);
            const t = new T.CanvasTexture(c);
            if (srgb !== false) t.colorSpace = T.SRGBColorSpace;
            t.anisotropy = renderer.capabilities.getMaxAnisotropy();
            return t;
        };
        let seed = 7;
        const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

        // --- Éclairage : principale douce, contre-jour cyan, ambiance ---
        const key = new T.DirectionalLight(0xfff3e4, 3);
        key.position.set(-0.75, 1.5, 0.75);
        key.castShadow = true;
        key.shadow.mapSize.set(2048, 2048);
        key.shadow.radius = 5;
        key.shadow.bias = -0.0002;
        key.shadow.normalBias = 0.002;
        Object.assign(key.shadow.camera, { left: -0.72, right: 0.72, top: 0.72, bottom: -0.72, near: 0.2, far: 4 });
        const rim = new T.DirectionalLight(0x2fd8ff, 3);
        rim.position.set(0.9, 0.75, -1.1);
        const fill = new T.DirectionalLight(0x5f9dff, 0.8);
        fill.position.set(1.2, 0.5, 1);
        const sky = new T.HemisphereLight(0x8cc4ff, 0x04101f, 0.5);
        scene.add(key, key.target, rim, fill, sky);

        // --- Sol : grille technique en diagonale, points lumineux ---
        const floorTex = (light) => paintable(1024, 1024, (g) => {
            g.fillStyle = light ? '#c9d7e2' : '#06152b';
            g.fillRect(0, 0, 1024, 1024);
            for (let i = 0; i < 9000; i++) {
                g.fillStyle = `rgba(${rnd() > 0.5 ? '190,215,240' : '0,0,0'},${rnd() * (light ? 0.05 : 0.045)})`;
                g.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 5, 1 + rnd() * 2);
            }
            const line = light ? 'rgba(20,105,145,' : 'rgba(70,165,235,';
            for (let k = 0; k < 8; k++) {
                const p = k * 128;
                g.setLineDash([5, 11]);
                g.strokeStyle = line + (k % 4 ? '.34)' : '.62)');
                g.lineWidth = k % 4 ? 1.6 : 2.4;
                g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 1024); g.moveTo(0, p); g.lineTo(1024, p); g.stroke();
            }
            g.fillStyle = light ? 'rgba(10,110,150,.75)' : 'rgba(110,205,255,.95)';
            for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 128, j * 128, (i + j) % 2 ? 1.9 : 3, 0, 7); g.fill(); }
        });
        const maps = {};
        const fade = paintable(256, 256, (g) => {
            const k = g.createRadialGradient(128, 128, 20, 128, 128, 127);
            k.addColorStop(0, '#fff'); k.addColorStop(0.34, '#c4c4c4'); k.addColorStop(0.62, '#4a4a4a'); k.addColorStop(1, '#000');
            g.fillStyle = k; g.fillRect(0, 0, 256, 256);
        }, false);
        const floorMat = new T.MeshStandardMaterial({ roughness: 0.74, metalness: 0.05, alphaMap: fade, transparent: true, dithering: true });
        const SIZE = 3.4;
        const floor = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), floorMat);
        // Coordonnées de texture tournées de 38° sans tourner le fondu circulaire
        const uv = floor.geometry.attributes.uv, r0 = 38 * Math.PI / 180;
        void uv;
        floor.rotation.y = r0;
        floor.position.set(0.02, 0, -0.1);
        floor.receiveShadow = true;
        scene.add(floor);

        // --- Obstacles en béton chanfreiné ---
        const rock = paintable(256, 256, (g) => {
            g.fillStyle = '#7f858c'; g.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 12000; i++) { const v = 60 + rnd() * 120; g.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.15 + rnd() * 0.4})`; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2.4, 1 + rnd() * 2.4); }
            for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(20,22,26,${0.3 + rnd() * 0.5})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 0.7 + rnd() * 2.6, 0, 7); g.fill(); }
        });
        const rockMat = new T.MeshStandardMaterial({ color: 0x8b929b, map: rock, bumpMap: rock, bumpScale: 2.4, roughness: 0.9, metalness: 0.04 });
        const soft = paintable(128, 128, (g) => {
            const k = g.createRadialGradient(64, 64, 6, 64, 64, 63);
            k.addColorStop(0, '#fff'); k.addColorStop(0.5, '#8c8c8c'); k.addColorStop(1, '#000');
            g.fillStyle = k; g.fillRect(0, 0, 128, 128);
        }, false);
        const contactMat = new T.MeshBasicMaterial({ color: 0x000208, alphaMap: soft, transparent: true, opacity: 0.8, depthWrite: false });
        const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        const cube = new T.RoundedBoxGeometry(1, 1, 1, 3, 0.035);
        BLOCKS.forEach((b) => {
            const m = new T.Mesh(cube, rockMat);
            m.scale.setScalar(b.s);
            m.position.set(b.x, b.s / 2, b.z);
            m.rotation.y = b.a;
            m.castShadow = m.receiveShadow = true;
            const c = new T.Mesh(flat, contactMat);
            c.scale.set(b.s * 1.9, 1, b.s * 1.9);
            c.position.set(b.x, 0.0006, b.z);
            scene.add(m, c);
        });

        // --- Agent Y-1 ---
        const agent = gltf.scene;
        const part = {}, glowing = [];
        agent.traverse((o) => {
            if (o.name) part[o.name] = part[o.name] || o;
            if (!o.isMesh) return;
            o.castShadow = o.receiveShadow = true;
            const m = o.material;
            if (m.emissive && m.emissive.getHex() && !glowing.some((q) => q.m === m)) glowing.push({ m, name: m.name });
            if (m.name === 'yellow') m.color.setRGB(0.95, 0.4, 0.0);
            if (['graphite', 'edge', 'black'].includes(m.name)) m.envMapIntensity = 1.5;
        });
        glowing.forEach((q) => { q.m.toneMapped = false; });
        const wheels = [['Wheel_FL', 'l'], ['Wheel_RL', 'l'], ['Wheel_FR', 'r'], ['Wheel_RR', 'r']].map(([n, s]) => ({ o: part[n], s }));
        scene.add(agent);
        const under = new T.Mesh(flat, contactMat);
        under.scale.set(0.27, 1, 0.29);
        under.position.y = 0.0008;
        agent.add(under);

        // Reflet discret : même géométrie, vue à travers le sol légèrement translucide
        const mirror = agent.clone(true);
        const mirrorParts = {};
        mirror.traverse((o) => { if (o.name) mirrorParts[o.name] = mirrorParts[o.name] || o; if (o.isMesh) { o.castShadow = o.receiveShadow = false; if (o.material === contactMat) o.visible = false; } });
        mirror.scale.y = -1;
        scene.add(mirror);
        const mirrorWheels = wheels.map((w) => ({ o: mirrorParts[w.o.name], s: w.s }));

        // Halos des LED
        const spriteTex = paintable(64, 64, (g) => {
            const k = g.createRadialGradient(32, 32, 0, 32, 32, 32);
            k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.25, 'rgba(255,255,255,.4)'); k.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = k; g.fillRect(0, 0, 64, 64);
        });
        const halo = (color, x, y, z, s) => {
            const q = new T.Sprite(new T.SpriteMaterial({ map: spriteTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
            q.position.set(x, y, z);
            q.scale.setScalar(s);
            agent.add(q);
            return q;
        };
        const halos = [halo(0x4dff66, 0.043, 0.046, 0.094, 0.022), halo(0x4dff66, -0.043, 0.046, 0.094, 0.022), halo(0x3aa0ff, 0.036, 0.1, 0.03, 0.03)];

        // --- Faisceau LiDAR projeté sur le sol ---
        const lidar = new T.Group();
        lidar.position.y = 0.0022;
        const fanGeo = new T.BufferGeometry(), fanPos = new Float32Array((RAYS + 1) * 3), fanK = new Float32Array(RAYS + 1), idx = [];
        for (let i = 0; i < RAYS - 1; i++) idx.push(0, i + 1, i + 2);
        fanGeo.setAttribute('position', new T.BufferAttribute(fanPos, 3));
        fanGeo.setAttribute('k', new T.BufferAttribute(fanK, 1));
        fanGeo.setIndex(idx);
        const fanMat = new T.ShaderMaterial({
            transparent: true, depthWrite: false, side: T.DoubleSide,
            uniforms: { color: { value: new T.Color(0x12dff0) }, power: { value: 0 } },
            vertexShader: 'attribute float k; varying float d; void main(){ d = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: 'uniform vec3 color; uniform float power; varying float d; void main(){ gl_FragColor = vec4(color, power * mix(0.62, 0.13, smoothstep(0.0, 0.85, d))); }'
        });
        const fan = new T.Mesh(fanGeo, fanMat);
        const RINGS = [0.085, 0.145, 0.205, 0.259], SPOKES = 9;
        const lineMax = (RINGS.length * (RAYS - 1) + SPOKES) * 2;
        const linePos = new Float32Array(lineMax * 3), lineGeo = new T.BufferGeometry();
        lineGeo.setAttribute('position', new T.BufferAttribute(linePos, 3));
        const lineMat = new T.LineBasicMaterial({ color: 0x3ff0ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
        const lines = new T.LineSegments(lineGeo, lineMat);
        // Balayage : fin secteur lumineux synchronisé avec la tourelle
        const sweepGeo = new T.BufferGeometry(), sweepPos = new Float32Array(9), sweepK = new Float32Array([0, 1, 1]);
        sweepGeo.setAttribute('position', new T.BufferAttribute(sweepPos, 3));
        sweepGeo.setAttribute('k', new T.BufferAttribute(sweepK, 1));
        const sweepMat = fanMat.clone();
        const sweep = new T.Mesh(sweepGeo, sweepMat);
        const dotGeo = new T.CircleGeometry(0.0034, 12).rotateX(-Math.PI / 2);
        const dots = new T.InstancedMesh(dotGeo, new T.MeshBasicMaterial({ color: 0xc8fdff, toneMapped: false }), RAYS);
        const dotGlow = new T.InstancedMesh(flat, new T.MeshBasicMaterial({ map: spriteTex, color: 0x18e4f7, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), RAYS);
        [fan, lines, sweep, dots, dotGlow].forEach((o) => { o.frustumCulled = false; lidar.add(o); });
        scene.add(lidar);

        // --- Trajectoire en pointillés et cible ---
        const MAX = 130;
        const trail = new T.InstancedMesh(new T.CircleGeometry(0.0031, 14).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1df0ff, toneMapped: false }), MAX);
        trail.frustumCulled = false;
        trail.position.y = 0.0032;
        const ringMat = (o) => new T.MeshBasicMaterial({ color: 0x1df0ff, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
        const goal = new T.Group();
        const ring = new T.Mesh(new T.RingGeometry(0.0205, 0.0238, 48).rotateX(-Math.PI / 2), ringMat(1));
        const core = new T.Mesh(new T.CircleGeometry(0.0075, 28).rotateX(-Math.PI / 2), ringMat(1));
        const wave = new T.Mesh(new T.RingGeometry(0.0222, 0.0238, 48).rotateX(-Math.PI / 2), ringMat(0));
        goal.add(ring, core, wave);
        goal.position.y = 0.0034;
        goal.visible = false;
        scene.add(trail, goal);

        const o3 = new T.Object3D();
        const cam = new T.PerspectiveCamera(27, 1, 0.05, 12);
        const PITCH = 32 * Math.PI / 180, DIR = new V3(0.0, Math.sin(PITCH), Math.cos(PITCH));
        const look = new V3();
        const ray = new T.Raycaster(), ground = new T.Plane(new V3(0, 1, 0), 0), hitPoint = new V3();
        let W = 1, H = 1, region = [0.44, 0.07, 1, 0.86], goalK = 0, waveK = 1, boot = reduced.matches ? 1 : 0;

        // Place la caméra : pull = 0 (plan serré de la maquette) à 1 (plan large en mouvement)
        function aim(pull) {
            const [x0, y0, x1, y1] = region, rw = x1 - x0, rh = y1 - y0, a = W / H;
            const wide = 0.328 + pull * 0.27, high = 0.285 + pull * 0.17;
            const span = Math.max(high / rh, wide / (rw * a));
            const dist = span / 2 / Math.tan(cam.fov * Math.PI / 360);
            look.set(0.004 + pull * 0.012, 0.05 - pull * 0.02, 0.028 - pull * 0.022);
            cam.position.copy(look).addScaledVector(DIR, dist);
            cam.lookAt(look);
            cam.aspect = a;
            cam.setViewOffset(W, H, (0.5 - (x0 + x1) / 2) * W, (0.5 - (y0 + y1) / 2) * H, W, H);
            cam.updateMatrixWorld();
        }

        const self = {
            pull: 0, dirty: true, renderer,
            layout() {
                const w = canvas.clientWidth, h = canvas.clientHeight;
                if (!w || !h) return;
                W = w; H = h;
                renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality));
                renderer.setSize(w, h, false);
                if (window.innerWidth <= 820) {
                    const stage = home.querySelector('.home-stage');
                    region = [0.0, (stage.offsetTop + 34) / h, 1, (h - 128) / h];
                } else region = [0.425, 74 / h, 0.985, (h - 92) / h];
                // Zone accessible : là où le robot reste entièrement visible à droite du texte
                aim(1);
                const p = new V3(), ok = (x, y, z) => {
                    p.set(x, y, z).project(cam);
                    const u = (p.x + 1) / 2, v = (1 - p.y) / 2;
                    return u > region[0] + 0.012 && u < region[2] - 0.004 && v > region[1] - 0.01 && v < region[3] + 0.03;
                };
                for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
                    const x = cellX(i), z = cellZ(j), k = j * COLS + i, c = clearance(x, z) - BODY_R;
                    margin[k] = c;
                    roam[k] = ok(x - 0.1, 0, z) && ok(x + 0.1, 0, z) && ok(x, 0, z + 0.1) && ok(x, 0.12, z - 0.05) ? 1 : 0;
                    free[k] = roam[k] && c > 0.016 ? 1 : 0;
                }
                // La position de départ reste toujours accessible
                const [si, sj] = cellOf(START.x, START.z);
                for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) free[(sj + b) * COLS + si + a] = roam[(sj + b) * COLS + si + a] = 1;
                if (path) { const e = path[path.length - 1]; if (!goTo(e.x, e.z, cruise)) path = null; }
                self.dirty = true;
            },
            theme() {
                const l = isLight();
                scene.background = new T.Color(l ? 0xdfe8ef : 0x020b1f);
                floorMat.map = maps[l] || (maps[l] = floorTex(l));
                floorMat.map.wrapS = floorMat.map.wrapT = T.RepeatWrapping;
                floorMat.map.repeat.set(SIZE / 0.8, SIZE / 0.8);
                floorMat.opacity = l ? 0.95 : 0.9;
                floorMat.needsUpdate = true;
                scene.environmentIntensity = l ? 0.85 : 0.42;
                key.intensity = l ? 2.7 : 2.3;
                rim.intensity = l ? 1 : 2.9;
                fill.intensity = l ? 0.7 : 0.75;
                sky.intensity = l ? 1.3 : 0.45;
                rockMat.color.set(l ? 0xb9c0c8 : 0x747b85);
                renderer.toneMappingExposure = l ? 1.0 : 1.02;
                const beam = l ? 0x0596ad : 0x12dff0, line = l ? 0x067a90 : 0x3ff0ff;
                fanMat.uniforms.color.value.set(beam);
                sweepMat.uniforms.color.value.set(beam);
                lineMat.color.set(line);
                [trail.material, ring.material, core.material, wave.material].forEach((m) => m.color.set(l ? 0x0585a0 : 0x1df0ff));
                dots.material.color.set(l ? 0x04566a : 0xc8fdff);
                contactMat.opacity = l ? 0.42 : 0.8;
                self.dirty = true;
            },
            pick(u, v) {
                ray.setFromCamera({ x: u * 2 - 1, y: 1 - v * 2 }, cam);
                return ray.ray.intersectPlane(ground, hitPoint) ? { x: hitPoint.x, z: hitPoint.z } : null;
            },
            target(x, z, ripple) {
                goal.position.x = x;
                goal.position.z = z;
                goal.visible = true;
                goalK = 1;
                if (ripple) waveK = 0;
            },
            arrived() { goalK = 0; },
            screen(x, y, z) { const p = new V3(x, y, z).project(cam); return [(p.x + 1) / 2, (1 - p.y) / 2]; },
            mirror(on) { mirror.visible = on; self.dirty = true; },
            draw(dt, t) {
                boot = Math.min(1, boot + dt / 1.5);
                const led = clamp(boot * 2.2, 0, 1), laser = clamp(boot * 2.4 - 0.9, 0, 1);
                // Robot
                const place = (g, list) => {
                    g.position.set(bot.x, 0, bot.z);
                    g.rotation.y = bot.yaw;
                    list.forEach((w) => { w.o.rotation.x = bot.wheel[w.s]; });
                };
                place(agent, wheels);
                place(mirror, mirrorWheels);
                part.Lidar.rotation.y = mirrorParts.Lidar.rotation.y = bot.lidar;
                const blink = 0.72 + 0.28 * Math.sin(t * 4.4);
                glowing.forEach((q) => { q.m.emissiveIntensity = led * (q.name === 'lime' ? blink * 1.6 : 1.25); });
                halos.forEach((h, i) => { h.material.opacity = led * (i < 2 ? blink * 0.95 : 0.75 + 0.25 * Math.sin(t * 9)); });

                // Faisceau
                lidar.visible = showLidar;
                if (showLidar) {
                    const reach = RANGE * laser * (2 - laser);
                    lidar.position.x = bot.ox;
                    lidar.position.z = bot.oz;
                    let n = 0;
                    const seg = (a, da, b, db) => { linePos.set([a.dx * da, 0, a.dz * da, b.dx * db, 0, b.dz * db], n * 3); n += 2; };
                    bot.hits.forEach((h, i) => {
                        const d = Math.min(h.d, reach);
                        fanPos.set([h.dx * d, 0, h.dz * d], (i + 1) * 3);
                        fanK[i + 1] = d / RANGE;
                        const on = h.hit && h.d < reach;
                        o3.rotation.y = 0;
                        o3.position.set(h.dx * d, 0.0016, h.dz * d);
                        o3.scale.setScalar(on && i % 2 === 0 ? 1 : 0.0001);
                        o3.updateMatrix();
                        dots.setMatrixAt(i, o3.matrix);
                        o3.scale.setScalar(on && i % 2 === 0 ? 0.026 : 0.0001);
                        o3.updateMatrix();
                        dotGlow.setMatrixAt(i, o3.matrix);
                        const q = bot.hits[i + 1];
                        if (q) RINGS.forEach((r) => { if (r <= Math.min(h.d, q.d, reach) + 0.001) seg(h, r, q, r); });
                        if (i % ((RAYS - 1) / (SPOKES - 1)) === 0) seg({ dx: h.dx, dz: h.dz }, 0, h, d);
                    });
                    lineGeo.setDrawRange(0, n);
                    [fanGeo.attributes.position, fanGeo.attributes.k, lineGeo.attributes.position, dots.instanceMatrix, dotGlow.instanceMatrix].forEach((a) => { a.needsUpdate = true; });
                    fanMat.uniforms.power.value = laser * (isLight() ? 0.75 : 0.85);
                    lineMat.opacity = laser * 0.72;
                    // La tourelle tourne : l'écho n'est visible que dans le secteur de 120°
                    const u = (bot.lidar % (Math.PI * 2)) / (Math.PI * 2) * 1.35;
                    sweep.visible = u < 1;
                    if (u < 1) {
                        const i = Math.floor(u * (RAYS - 4)), a = bot.hits[i], b = bot.hits[i + 3];
                        const m = Math.min(a.d, b.d, reach);
                        sweepPos.set([0, 0.0004, 0, a.dx * m, 0.0004, a.dz * m, b.dx * m, 0.0004, b.dz * m]);
                        sweepGeo.attributes.position.needsUpdate = true;
                        sweepMat.uniforms.power.value = laser * 0.95 * Math.sin(u * Math.PI);
                    }
                }

                // Trajectoire restante : les points franchis s'effacent
                let c = 0;
                if (path) {
                    const from = progress + 9;
                    for (let i = Math.ceil(from / 1.3); c < MAX && i * 1.3 < path.length - 4; i++) {
                        const f = i * 1.3, p = path[Math.floor(f)], q = path[Math.min(path.length - 1, Math.floor(f) + 1)], k = f % 1;
                        const flow = 0.86 + 0.34 * Math.max(0, Math.sin(i * 0.55 - t * 5));
                        o3.position.set(p.x + (q.x - p.x) * k, 0, p.z + (q.z - p.z) * k);
                        o3.scale.setScalar(clamp((f - progress - 8) / 6, 0.0001, 1) * flow);
                        o3.updateMatrix();
                        trail.setMatrixAt(c++, o3.matrix);
                    }
                }
                trail.count = c;
                trail.instanceMatrix.needsUpdate = true;
                const s = goal.scale.x;
                goal.scale.setScalar(damp(s, goalK ? 1 : 0.001, 8, dt || 1));
                goal.visible = goalK > 0 || s > 0.02;
                core.scale.setScalar(1 + 0.16 * Math.sin(t * 3.6));
                waveK = Math.min(1, waveK + dt * 1.3);
                wave.scale.setScalar(1 + waveK * 2.4);
                wave.material.opacity = 0.9 * (1 - waveK);

                // Plan large pendant l'action, retour doux au plan de présentation
                const away = Math.hypot(bot.x - START.x, bot.z - START.z) > 0.05 || path || mode === 'manual';
                self.pull = damp(self.pull, away ? 1 : 0, away ? 1.3 : 0.8, dt);
                aim(self.pull * self.pull * (3 - 2 * self.pull));
                renderer.render(scene, cam);
                self.dirty = false;
            }
        };
        goal.scale.setScalar(0.001);
        return self;
    }


    /* ====== 7. Boucle, qualité et chargement =============== */

    let visible = true, looping = false, last = 0, clock = 0, slow = 0, level = 0, tick = 0;

    function adapt(gap) {
        if (gap > 400) return;      // fenêtre en arrière-plan : le navigateur ralentit, pas la machine
        slow = gap > 26 ? slow + Math.min(6, gap / 28) : Math.max(0, slow - 0.6);
        if (slow < 60 || level > 3) return;
        slow = 0;
        level++;
        if (level === 1) view.mirror(false);
        else {
            quality = [1, 1, 1, 0.8, 0.6][level];
            if (level === 4) view.renderer.shadowMap.autoUpdate = false;
            view.layout();
        }
    }

    function frame(now) {
        if (!visible || document.hidden || !view) { looping = false; return; }
        const gap = now - last, dt = Math.min(gap / 1000, 0.25);
        last = now;
        if (!paused) {
            adapt(gap);
            clock += dt;
            // Pas fixe maximal : même physique quel que soit l'écran
            for (let left = dt; left > 1e-5;) { const s = Math.min(left, 1 / 90); step(s); left -= s; }
            scan();
        }
        view.draw(paused ? 0.0001 : dt, clock);
        if (++tick % 5 === 0) telemetry();
        if (paused && !view.dirty) { looping = false; return; }
        requestAnimationFrame(frame);
    }
    function start() {
        if (looping || !view || !visible) return;
        looping = true;
        last = performance.now();
        requestAnimationFrame(frame);
    }

    const script = (src) => new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = src; s.onload = ok; s.onerror = ko;
        document.head.appendChild(s);
    });

    function loadModel(T) {
        const loader = new T.GLTFLoader();
        // Ouvert par double-clic (file://), le navigateur interdit de lire un .glb :
        // on passe alors par une copie encodée du même modèle.
        const local = () => script('assets/models/Agent-Y1.local.js').then(() => new Promise((ok, ko) => {
            const raw = atob(window.AGENT_Y1_GLB), bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            window.AGENT_Y1_GLB = null;
            loader.parse(bytes.buffer, '', ok, ko);
        }));
        if (location.protocol === 'file:') return local();
        return new Promise((ok, ko) => loader.load('assets/models/Agent-Y1.glb', ok, undefined, ko));
    }

    // '' : pas de WebGL ; 'soft' : la 3D serait calculée par le processeur ; 'gpu' sinon
    function webgl() {
        try {
            const g = document.createElement('canvas').getContext('webgl2');
            if (!g) return '';
            const info = g.getExtension('WEBGL_debug_renderer_info');
            const name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER));
            const lose = g.getExtension('WEBGL_lose_context');
            if (lose) lose.loseContext();
            return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name) && !/[?&]3d\b/.test(location.search) ? 'soft' : 'gpu';
        } catch (e) { return ''; }
    }

    function boot() {
        const kind = webgl();
        if (!kind) return;         // l'image fixe reste affichée
        if (kind === 'gpu') { launch(); return; }
        // Sans carte graphique, la page resterait lente : la 3D attend un clic
        paused = true;
        home.classList.add('is-idle');
        ui();
        const wake = () => {
            home.classList.remove('is-idle');
            home.querySelector('.home-view').removeEventListener('click', wake);
            pauseBtn.removeEventListener('click', wake, true);
            launch();
        };
        home.querySelector('.home-view').addEventListener('click', wake);
        pauseBtn.addEventListener('click', wake, true);
    }

    function launch() {
        window.__three = window.__three || (window.THREE ? Promise.resolve() : script('projets/vendor/three-lite.js'));
        window.__three.then(() => loadModel(window.THREE)).then((gltf) => {
            view = build(window.THREE, gltf);
            canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); view = null; home.classList.remove('is-live'); });
            paused = reduced.matches;
            view.theme();
            view.layout();
            scan();
            ui();
            telemetry();
            view.draw(0.0001, 0);
            home.classList.add('is-live');
            new ResizeObserver(() => { view && view.layout(); start(); }).observe(canvas);
            new MutationObserver(() => { view && view.theme(); start(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
            new IntersectionObserver((e) => {
                visible = e[e.length - 1].isIntersecting;
                if (!visible && mode === 'manual') setMode('auto');
                start();
            }, { threshold: 0.05 }).observe(home.querySelector('.home-stage'));
            document.addEventListener('visibilitychange', start);
            start();
        }).catch((err) => console.warn('Simulation 3D indisponible, image fixe conservée.', err));
    }
    ui();
    // Le modèle (2 Mo) attend que la page soit affichée ; l'image fixe tient la place
    const later = () => ('requestIdleCallback' in window ? requestIdleCallback(boot, { timeout: 900 }) : setTimeout(boot, 200));
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later);
    window.addEventListener('langchange', () => { ui(); telemetry(); requestAnimationFrame(underline); });


    /* ====== 8. Soulignement animé du menu ================== */

    const menu = $('nav-menu'), ink = $('nav-ink');
    let inked = null;
    function underline() {
        const a = menu.querySelector('.nav-link.active');
        if (!a || !ink || !a.offsetWidth) return;
        const pad = parseFloat(getComputedStyle(a).paddingLeft) - 3;
        const x = a.getBoundingClientRect().left - menu.getBoundingClientRect().left;
        const to = `translateX(${x + pad}px) scaleX(${a.offsetWidth - pad * 2})`;
        if (to !== inked) { inked = to; ink.style.transform = to; }
    }
    new MutationObserver(underline).observe(menu, { subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', underline);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(underline);
    underline();

    // Utilisé par les tests automatiques
    window.__agent = {
        bot, BLOCKS, clearance, isFree, findPath, castRay, BODY_R, WHEEL_R, free,
        get view() { return view; }, get path() { return path; }, get mode() { return mode; },
        state: () => ({ x: bot.x, z: bot.z, yaw: bot.yaw, v: bot.v, w: bot.w, mode, paused, looping, level, near: bot.near, goal: path ? path[path.length - 1] : null }),
        reset() { $('home-reset').click(); }, go(p) { if (goTo(p.x, p.z, V_CLICK)) mode = 'goto'; },
        sim(s) { for (let i = 0; i < s * 90; i++) step(1 / 90); scan(); }
    };
})();
