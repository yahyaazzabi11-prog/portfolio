/* ===========================================================
   PORTFOLIO — YAHYA AZZABI
   lab.js — Embedded Lab : oscilloscope PWM, bus CAN, PID
   -----------------------------------------------------------
   La première partie contient les calculs (sans affichage),
   la seconde relie ces calculs à la page.
   =========================================================== */

(function () {
    'use strict';

    /* ====== 1. PWM ======================================== */

    const TIMER_CLK = 100e6;      // horloge timer du STM32F411
    const RC_TAU = 1e3 * 1e-6;    // filtre RC : 1 kΩ · 1 µF

    // Registres d'un timer 16 bits pour une fréquence et un rapport cyclique
    function pwmRegisters(freq, duty) {
        const psc = Math.ceil(TIMER_CLK / (freq * 65535)) - 1;
        const ticks = Math.round(TIMER_CLK / ((psc + 1) * freq));
        return { psc, arr: ticks - 1, ccr: Math.round(duty * ticks) };
    }

    // Sortie du filtre RC en régime établi, à l'instant t
    function rcOutput(t, freq, amp, duty) {
        const T = 1 / freq;
        const ton = duty * T;
        const p = ((t % T) + T) % T;
        const vmax = amp * (1 - Math.exp(-ton / RC_TAU)) / (1 - Math.exp(-T / RC_TAU));
        const vmin = vmax * Math.exp(-(T - ton) / RC_TAU);
        return p < ton
            ? amp - (amp - vmin) * Math.exp(-p / RC_TAU)
            : vmax * Math.exp(-(p - ton) / RC_TAU);
    }


    /* ====== 2. Bus CAN ===================================== */

    function toBits(value, n) {
        const out = [];
        for (let i = n - 1; i >= 0; i--) out.push((value >> i) & 1);
        return out;
    }

    // CRC-15 du bus CAN (polynôme 0x4599)
    function crc15(bits) {
        let crc = 0;
        for (const b of bits) {
            const inv = b ^ ((crc >> 14) & 1);
            crc = (crc << 1) & 0x7fff;
            if (inv) crc ^= 0x4599;
        }
        return crc;
    }

    // Trame de données standard (identifiant 11 bits), telle que vue sur le bus
    function buildCanFrame(id, data) {
        const raw = [];
        const add = (field, bits) => bits.forEach((bit) => raw.push({ bit, field }));
        add('SOF', [0]);
        add('ID', toBits(id, 11));
        add('CTRL', [0, 0, 0].concat(toBits(data.length, 4)));   // RTR, IDE, r0, DLC
        data.forEach((byte) => add('DATA', toBits(byte, 8)));
        const crc = crc15(raw.map((b) => b.bit));
        add('CRC', toBits(crc, 15));

        // Bit stuffing : après 5 bits identiques, on insère le bit opposé
        const bits = [];
        let last = -1, run = 0, stuffed = 0;
        raw.forEach((b) => {
            bits.push({ bit: b.bit, field: b.field, stuff: false });
            run = b.bit === last ? run + 1 : 1;
            last = b.bit;
            if (run === 5) {
                last = 1 - last;
                run = 1;
                stuffed++;
                bits.push({ bit: last, field: b.field, stuff: true });
            }
        });

        // Fin de trame, jamais « stuffée » ; ACK supposé dominant (un nœud répond)
        const tail = (field, list) => list.forEach((bit) => bits.push({ bit, field, stuff: false }));
        tail('ACK', [1, 0, 1]);   // délimiteur CRC, ACK, délimiteur ACK
        tail('EOF', [1, 1, 1, 1, 1, 1, 1]);
        return { bits, crc, stuffed };
    }

    const int16 = (hi, lo) => (((hi << 8) | lo) << 16) >> 16;
    const english = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const fr = (v, d) => (english() ? v.toFixed(d) : v.toFixed(d).replace('.', ','));   // virgule ou point selon la langue

    // Dictionnaire de démonstration (valeurs d'exemple)
    const CAN_MESSAGES = {
        0x101: {
            name: 'Température', dlc: 2,
            decode: (d) => fr(int16(d[0], d[1]) * 0.01, 2) + ' °C'
        },
        0x102: {
            name: 'Vitesse du vent', dlc: 2,
            decode: (d) => fr(((d[0] << 8) | d[1]) * 0.01, 2) + ' m/s'
        },
        0x103: {
            name: 'Accélération', dlc: 6,
            decode: (d) => ['X', 'Y', 'Z'].map((axis, i) =>
                axis + ' ' + fr(int16(d[2 * i], d[2 * i + 1]) * 0.001, 3) + ' g').join(' · ')
        }
    };

    function parseHexBytes(text) {
        const parts = text.trim().split(/[\s,]+/).filter(Boolean);
        if (parts.length > 8) return null;
        if (parts.some((p) => !/^[0-9a-f]{1,2}$/i.test(p))) return null;
        return parts.map((p) => parseInt(p, 16));
    }

    function decodeCan(id, data) {
        const msg = CAN_MESSAGES[id];
        if (!msg) return { name: 'Identifiant inconnu', value: 'Données brutes uniquement' };
        if (data.length < msg.dlc) {
            return { name: msg.name, value: 'Il faut ' + msg.dlc + ' octets de données' };
        }
        return { name: msg.name, value: msg.decode(data) };
    }


    /* ====== 3. Asservissement PID ========================== */

    const PID_CFG = {
        setpoint: 100,      // tr/min
        gain: 2,            // tr/min par % de PWM
        tau1: 0.4,          // s, mécanique
        tau2: 0.05,         // s, électrique
        te: 0.01,           // s, période d'échantillonnage
        duration: 4,        // s
        loadAt: 2,          // s
        load: 40            // tr/min perdus sous charge
    };

    function simulatePid(kp, ki, kd, withLoad) {
        const c = PID_CFG;
        const sub = 10, dt = c.te / sub;
        const n = Math.round(c.duration / c.te);
        const y = [], u = [];
        let x = 0, speed = 0, integral = 0, prev = 0, dFilt = 0;

        for (let k = 0; k <= n; k++) {
            y.push(speed);
            const err = c.setpoint - speed;
            // Dérivée sur la mesure, filtrée : pas de pic au changement de consigne
            dFilt += 0.4 * ((speed - prev) / c.te - dFilt);
            prev = speed;
            const nextI = integral + ki * err * c.te;
            const wanted = kp * err + nextI - kd * dFilt;
            const cmd = Math.min(100, Math.max(0, wanted));
            // Anti-windup : l'intégrale n'augmente plus si la PWM sature
            if (wanted === cmd || (wanted > 100 && err < 0) || (wanted < 0 && err > 0)) {
                integral = nextI;
            }
            u.push(cmd);
            const load = withLoad && k * c.te >= c.loadAt ? c.load : 0;
            for (let s = 0; s < sub; s++) {
                x += dt * (c.gain * cmd - load - x) / c.tau2;
                speed = Math.max(0, speed + dt * (x - speed) / c.tau1);   // jamais en marche arrière
            }
        }

        // Indicateurs calculés avant l'arrivée de la charge
        const end = Math.round(c.loadAt / c.te);
        const before = y.slice(0, end + 1);
        const peak = Math.max.apply(null, before);
        const band = 0.05 * c.setpoint;
        let settle = null;
        for (let i = end; i >= 0; i--) {
            if (Math.abs(y[i] - c.setpoint) > band) {
                settle = i === end ? null : (i + 1) * c.te;
                break;
            }
        }
        return {
            y, u, settle,
            overshoot: Math.max(0, (peak - c.setpoint) / c.setpoint * 100),
            error: c.setpoint - y[end]
        };
    }

    // Permet de tester les calculs hors navigateur (Node.js)
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { pwmRegisters, rcOutput, crc15, toBits, buildCanFrame, decodeCan, parseHexBytes, simulatePid };
        return;
    }


    // Calculs réutilisés par les miniatures de la section Projets
    window.EmbeddedLabCalc = { buildCanFrame, decodeCan };


    /* ====== 4. Outils communs ============================== */

    const lab = document.getElementById('lab');
    if (!lab) return;
    const $ = (id) => document.getElementById(id);
    const t = window.t || ((s) => s);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const hex = (n, d) => n.toString(16).toUpperCase().padStart(d, '0');
    const press = (el, on) => el.setAttribute('aria-pressed', String(on));

    // Couleurs des écrans : identiques dans les deux thèmes, comme sur un vrai appareil
    const INK = { grid: 'rgba(120,190,215,.17)', axis: 'rgba(150,215,235,.42)', text: '#d6e6ee', soft: '#8fa9b8', ch1: '#22e6f3', ch2: '#ffc53d', ok: '#4be3a0', blue: '#8ab4ff', pink: '#ff8f8f', cur: '#f4f7fa' };

    // Prépare un canvas net ; null si l'instrument est masqué
    function prepare(canvas) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return null;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.font = '500 12px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        return { ctx, w, h };
    }

    function stroke(ctx, points, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.stroke();
    }

    // Trace de tube : un halo large et faible, puis le faisceau
    function beam(ctx, points, color, width) {
        ctx.globalAlpha = 0.16;
        stroke(ctx, points, color, width * 4.5);
        ctx.globalAlpha = 1;
        stroke(ctx, points, color, width);
    }

    const sig = (v) => { const s = String(parseFloat(v.toPrecision(3))); return english() ? s : s.replace('.', ','); };
    function siTime(s) {
        if (s >= 1) return sig(s) + ' s';
        if (s >= 1e-3) return sig(s * 1e3) + ' ms';
        return sig(s * 1e6) + ' µs';
    }
    const siFreq = (f) => (f >= 1000 ? sig(f / 1000) + ' kHz' : sig(f) + ' Hz');

    // CSV lisible par un tableur français (; et virgule) ou anglais (, et point)
    function saveCsv(name, rows) {
        const sep = english() ? ',' : ';';
        const cell = (v) => (typeof v === 'number' ? (english() ? String(v) : String(v).replace('.', ',')) : /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
        const text = '\ufeff' + rows.map((r) => r.map(cell).join(sep)).join('\r\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    const round = (v, d) => Number(v.toFixed(d));


    /* ====== 5. Bouton rotatif ============================== */

    // Glisser (haut ou droite pour monter), flèches, Page, Début, Fin, double-clic
    function knob(id, o) {
        const el = $(id), out = $(id + '-out');
        let v = o.value, from = null;
        function paint() {
            el.style.setProperty('--turn', (-135 + (v - o.min) / (o.max - o.min) * 270) + 'deg');
            const text = o.text(v);
            out.textContent = text;
            el.setAttribute('aria-valuemin', o.min);
            el.setAttribute('aria-valuemax', o.max);
            el.setAttribute('aria-valuenow', v);
            el.setAttribute('aria-valuetext', text);
        }
        function set(x, quiet) {
            const n = clamp(Math.round(x / o.step) * o.step, o.min, o.max);
            v = Number(n.toFixed(4));
            paint();
            if (!quiet) o.change();
        }
        el.addEventListener('pointerdown', (e) => {
            from = { x: e.clientX, y: e.clientY, v };
            el.setPointerCapture(e.pointerId);
            el.classList.add('is-held');
        });
        el.addEventListener('pointermove', (e) => {
            if (from) set(from.v + (e.clientX - from.x + from.y - e.clientY) / 190 * (o.max - o.min));
        });
        ['pointerup', 'pointercancel'].forEach((n) => el.addEventListener(n, () => { from = null; el.classList.remove('is-held'); }));
        el.addEventListener('dblclick', () => set(o.value));
        el.addEventListener('keydown', (e) => {
            const big = (o.max - o.min) / 10;
            const go = { ArrowUp: v + o.step, ArrowRight: v + o.step, ArrowDown: v - o.step, ArrowLeft: v - o.step, PageUp: v + big, PageDown: v - big, Home: o.min, End: o.max }[e.key];
            if (go === undefined) return;
            e.preventDefault();
            set(go);
        });
        paint();
        return { get: () => v, set, paint };
    }


    /* ====== 6. Oscilloscope ================================ */

    const TIMES = [5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3];
    const scope = { run: !reduced.matches, ch1: true, ch2: true, split: false, cursors: true, t1: 0.2, t2: 0.4, last: 0 };
    const toFreq = (v) => Number((100 * Math.pow(200, v / 100)).toPrecision(2));   // 100 Hz à 20 kHz
    const later = () => drawScope();
    const kFreq = knob('k-freq', { min: 0, max: 100, step: 1, value: 43, text: (v) => siFreq(toFreq(v)), change: later });
    const kDuty = knob('k-duty', { min: 0, max: 100, step: 1, value: 30, text: (v) => v + ' %', change: later });
    const kAmp = knob('k-amp', { min: 0.5, max: 3.3, step: 0.1, value: 3.3, text: (v) => fr(v, 1) + ' V', change: later });
    const kTime = knob('k-time', { min: 0, max: TIMES.length - 1, step: 1, value: 5, text: (v) => siTime(TIMES[v]) + '/div', change: later });

    function signal() {
        const freq = toFreq(kFreq.get()), duty = kDuty.get() / 100, amp = kAmp.get(), div = TIMES[kTime.get()];
        return { freq, duty, amp, div, span: div * 10, T: 1 / freq };
    }

    // Base de temps la plus fine qui montre au moins deux périodes
    function autoset() {
        const T = 1 / toFreq(kFreq.get());
        const i = TIMES.findIndex((d) => d * 10 >= 2 * T * 0.999);
        kTime.set(i < 0 ? TIMES.length - 1 : i);
    }

    function drawRegisters(s) {
        const r = pwmRegisters(s.freq, s.duty);
        $('osc-regs').innerHTML = [['PSC', r.psc], ['ARR', r.arr], ['CCR1', r.ccr]].map(([n, v]) =>
            `<div><b>${n}</b><span class="bits" aria-hidden="true">${toBits(v, 16).map((b) => `<i class="${b ? 'on' : ''}">${b}</i>`).join('')}</span><span>${v}</span><small>0x${hex(v, 4)}</small></div>`).join('');
    }

    function drawScope() {
        const s = signal();
        const rc = (time) => rcOutput(time, s.freq, s.amp, s.duty);
        const ripple = s.duty === 0 || s.duty === 1 ? 0 : rc(s.duty * s.T * 0.999999) - rc(0);
        $('osc-mean').textContent = fr(s.amp * s.duty, 2) + ' V';
        $('osc-rms').textContent = fr(s.amp * Math.sqrt(s.duty), 2) + ' V';
        $('osc-ton').textContent = siTime(s.duty / s.freq);
        $('osc-ripple').textContent = ripple < 0.1 ? sig(ripple * 1000) + ' mV' : fr(ripple, 2) + ' V';
        const dt = Math.abs(scope.t2 - scope.t1) * s.span;
        const flat = s.duty === 0 || s.duty === 1;
        const at = (k) => (flat ? s.amp * s.duty : rc(k * s.span));
        $('cur-dt').textContent = siTime(dt);
        $('cur-f').textContent = dt > 0 ? siFreq(1 / dt) : '–';
        $('cur-v1').textContent = fr(at(scope.t1), 2) + ' V';
        $('cur-v2').textContent = fr(at(scope.t2), 2) + ' V';
        const key = [s.freq, s.duty].join();
        if (drawRegisters.key !== key) { drawRegisters.key = key; drawRegisters(s); }
        paintScope(s, at);
    }

    function paintScope(s, at) {
        const p = prepare($('osc-canvas'));
        if (!p) return;
        const { ctx, w, h } = p;
        const X = (k) => k * w, d = h / 8;
        ctx.lineWidth = 1;
        ctx.strokeStyle = INK.grid;
        ctx.beginPath();
        for (let i = 1; i < 10; i++) { ctx.moveTo(X(i / 10), 0); ctx.lineTo(X(i / 10), h); }
        for (let i = 1; i < 8; i++) { ctx.moveTo(0, i * d); ctx.lineTo(w, i * d); }
        ctx.stroke();
        ctx.strokeStyle = INK.axis;
        ctx.beginPath();
        ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
        for (let i = 1; i < 50; i++) { ctx.moveTo(X(i / 50), h / 2 - 3); ctx.lineTo(X(i / 50), h / 2 + 3); }
        for (let i = 1; i < 40; i++) { ctx.moveTo(w / 2 - 3, i * d / 5); ctx.lineTo(w / 2 + 3, i * d / 5); }
        ctx.stroke();

        // Superposées : 1 V/div, zéro à 2 divisions du bas. Séparées : une moitié d'écran chacune.
        const zero1 = scope.split ? 3.7 * d : 6 * d, zero2 = scope.split ? 7.6 * d : 6 * d, volt = scope.split ? 0.95 * d : 1.25 * d;
        const noise = () => (scope.run ? (Math.random() - 0.5) * 0.03 : 0);   // bruit simulé, écran seulement
        const flat = s.duty === 0 || s.duty === 1;

        if (scope.ch1) {
            const Y = (v) => zero1 - v * volt;
            const pts = [];
            if (flat) for (let i = 0; i <= 100; i++) pts.push([X(i / 100), Y(s.amp * s.duty + noise())]);
            else for (let k = 0; k * s.T <= s.span; k++) {
                const a = X(k * s.T / s.span), b = X((k + s.duty) * s.T / s.span), e = X((k + 1) * s.T / s.span);
                const n = noise(), m = noise();
                pts.push([a, Y(m)], [a, Y(s.amp + n)], [b, Y(s.amp + noise())], [b, Y(noise())], [e, Y(m)]);
            }
            beam(ctx, pts, INK.ch1, 1.9);
        }
        if (scope.ch2) {
            const Y = (v) => zero2 - v * volt;
            const pts = [];
            for (let x = 0; x <= w; x += 1.5) pts.push([x, Y(at(x / w) + noise())]);
            beam(ctx, pts, INK.ch2, 1.9);
        }
        [[scope.ch1, zero1, INK.ch1, '1'], [scope.ch2, zero2, INK.ch2, '2']].forEach(([on, y, c, n], i) => {
            if (!on) return;
            const x = !scope.split && i && scope.ch1 ? 17 : 0;
            ctx.fillStyle = c;
            ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 11, y - 7); ctx.lineTo(x + 16, y); ctx.lineTo(x + 11, y + 7); ctx.lineTo(x, y + 7); ctx.fill();
            ctx.fillStyle = '#04121c';
            ctx.fillText(n, x + 3, y + 4);
        });

        if (scope.cursors) {
            ctx.setLineDash([5, 4]);
            [scope.t1, scope.t2].forEach((k) => stroke(ctx, [[X(k), 0], [X(k), h]], INK.cur, 1));
            ctx.setLineDash([]);
        }
        ctx.fillStyle = scope.run ? INK.ok : INK.pink;
        ctx.fillText(scope.run ? '● Run' : '■ Stop', 24, h - 10);
        ctx.fillStyle = INK.text;
        ctx.fillText('1 V/div', 98, h - 10);
        ctx.textAlign = 'right';
        ctx.fillText(siTime(s.div) + '/div', w - 10, h - 10);
    }

    function setRun(on) {
        scope.run = on;
        press($('osc-run'), on);
        press($('osc-stop'), !on);
        drawScope();
        loop();
    }
    $('osc-run').addEventListener('click', () => setRun(true));
    $('osc-stop').addEventListener('click', () => setRun(false));
    $('osc-auto').addEventListener('click', autoset);
    [['osc-ch1', 'ch1'], ['osc-ch2', 'ch2'], ['osc-split', 'split'], ['osc-cur', 'cursors']].forEach(([id, k]) =>
        $(id).addEventListener('click', () => { scope[k] = !scope[k]; press($(id), scope[k]); syncCursors(); drawScope(); }));

    const crt = $('osc-crt'), curs = [$('cur-1'), $('cur-2')];
    function syncCursors() {
        curs.forEach((c, i) => {
            const k = i ? scope.t2 : scope.t1;
            c.hidden = !scope.cursors;
            c.style.left = k * 100 + '%';
            c.setAttribute('aria-valuenow', Math.round(k * 100));
            c.setAttribute('aria-valuetext', siTime(k * signal().span));
        });
        $('osc-cursors').hidden = !scope.cursors;
    }
    curs.forEach((c, i) => {
        const set = (k) => { scope[i ? 't2' : 't1'] = clamp(k, 0, 1); syncCursors(); drawScope(); };
        let held = false;
        c.addEventListener('pointerdown', (e) => { held = true; c.setPointerCapture(e.pointerId); });
        c.addEventListener('pointermove', (e) => { if (held) { const r = crt.getBoundingClientRect(); set((e.clientX - r.left) / r.width); } });
        ['pointerup', 'pointercancel'].forEach((n) => c.addEventListener(n, () => { held = false; }));
        c.addEventListener('keydown', (e) => {
            const go = { ArrowLeft: -0.005, ArrowRight: 0.005, PageDown: -0.05, PageUp: 0.05 }[e.key];
            if (!go) return;
            e.preventDefault();
            set((i ? scope.t2 : scope.t1) + go);
        });
    });


    /* ====== 7. Analyseur CAN =============================== */

    const TINT = { SOF: INK.soft, ID: INK.ch1, CTRL: INK.blue, DATA: INK.ok, CRC: INK.ch2, ACK: INK.pink, EOF: INK.soft };
    const can = { bytes: [0x09, 0xC4], stuff: true, sent: [], sweep: -1, frame: null };

    function renderBytes() {
        const box = $('can-bytes');
        box.innerHTML = Array.from({ length: 8 }, (_, i) => `<input type="text" maxlength="2" value="${i < can.bytes.length ? hex(can.bytes[i], 2) : ''}" ${i < can.bytes.length ? '' : 'disabled'} aria-label="${t('Octet {n}', { n: i })}" autocomplete="off" spellcheck="false">`).join('');
        $('can-dlc').textContent = can.bytes.length;
        $('dlc-less').disabled = !can.bytes.length;
        $('dlc-more').disabled = can.bytes.length === 8;
    }

    function readCan() {
        const text = $('can-id').value.trim().replace(/^0x/i, '');
        const id = /^[0-9a-f]{1,3}$/i.test(text) ? parseInt(text, 16) : NaN;
        const idOk = id >= 0 && id <= 0x7ff;
        const cells = Array.from($('can-bytes').querySelectorAll('input:not(:disabled)'));
        const bad = cells.filter((c) => !/^[0-9a-f]{1,2}$/i.test(c.value.trim()));
        cells.forEach((c) => c.setAttribute('aria-invalid', String(bad.includes(c))));
        $('can-id').setAttribute('aria-invalid', String(!idOk));
        const error = !idOk ? t('Identifiant invalide : entrez une valeur entre 000 et 7FF.') : bad.length ? t('Chaque octet doit contenir une valeur entre 00 et FF.') : '';
        $('can-error').textContent = error;
        $('can-send').disabled = !!error;
        if (error) return null;
        can.bytes = cells.map((c) => parseInt(c.value, 16));
        return { id, data: can.bytes.slice() };
    }

    const FIELDS = [['SOF', 1], ['ID', 11], ['RTR · IDE · r0', 3], ['DLC', 4], ['DATA', 0], ['CRC', 15], ['ACK', 3], ['EOF', 7]];

    function drawCan() {
        const msg = readCan();
        if (!msg) {
            can.frame = null;
            ['can-name', 'can-value', 'can-crc', 'can-time'].forEach((k) => { $(k).textContent = '–'; });
            $('can-fields').innerHTML = '';
            prepare($('can-canvas'));
            return;
        }
        const f = buildCanFrame(msg.id, msg.data), rate = Number($('can-rate').value), d = decodeCan(msg.id, msg.data);
        can.frame = f;
        $('can-name').textContent = t(d.name);
        $('can-value').textContent = t(d.value);
        $('can-crc').textContent = '0x' + hex(f.crc, 4);
        $('can-time').textContent = t('{n} bits, dont {s} de stuffing, {d}', { n: f.bits.length, s: f.stuffed, d: siTime(f.bits.length / rate) });

        // Tableau des champs, calculé sur la trame sans bits de stuffing
        const raw = f.bits.filter((b) => !b.stuff).map((b) => b.bit);
        const kind = { 'RTR · IDE · r0': 'CTRL', DLC: 'CTRL' };
        let at = 0;
        $('can-fields').innerHTML = FIELDS.map(([name, n]) => {
            const len = name === 'DATA' ? msg.data.length * 8 : n;
            const bits = raw.slice(at, at + len);
            at += len;
            if (!len) return '';
            const value = name === 'DATA' ? msg.data.map((b) => hex(b, 2)).join(' ') : hex(parseInt(bits.join(''), 2), Math.ceil(len / 4));
            const bin = name === 'DATA' ? msg.data.map((b) => toBits(b, 8).join('')).join(' ') : bits.join('').replace(/(?=(?:.{4})+$)/g, ' ').trim();
            return `<tr style="--tint:${TINT[kind[name] || name]}"><th scope="row">${name}</th><td>${len}</td><td>${value}</td><td>${bin}</td></tr>`;
        }).join('');
        paintCan();
    }

    function paintCan() {
        const canvas = $('can-canvas'), f = can.frame;
        const wide = canvas.parentElement.clientWidth;
        if (!f || !wide) return;
        const list = can.stuff ? f.bits : f.bits.filter((b) => !b.stuff);
        const per = Math.max(16, Math.floor(wide / 19)), rows = Math.ceil(list.length / per), rowH = 80;
        canvas.style.height = rows * rowH + 10 + 'px';
        const p = prepare(canvas);
        if (!p) return;
        const { ctx, w } = p, bw = w / per;
        list.forEach((b, i) => {
            const col = i % per, row = Math.floor(i / per), x = col * bw, top = row * rowH + 4;
            const level = (bit) => top + (bit ? 27 : 50);   // récessif en haut, dominant en bas
            const lit = can.sweep >= 0 && i <= can.sweep;
            ctx.globalAlpha = lit ? 0.42 : 0.15;
            ctx.fillStyle = TINT[b.field];
            ctx.fillRect(x, top + 19, bw + 0.5, 39);
            ctx.globalAlpha = 1;
            const prev = list[i - 1], pts = [];
            if (col > 0 && prev.bit !== b.bit) pts.push([x, level(prev.bit)]);
            pts.push([x, level(b.bit)], [x + bw, level(b.bit)]);
            stroke(ctx, pts, b.stuff ? INK.ch2 : INK.text, b.stuff ? 3.4 : 2);
            ctx.textAlign = 'center';
            ctx.fillStyle = b.stuff ? INK.ch2 : INK.soft;
            ctx.fillText(b.stuff ? 'S' : String(b.bit), x + bw / 2, top + 72);
            ctx.textAlign = 'left';
            if ((!prev || prev.field !== b.field || col === 0) && b.field !== 'SOF') {
                let len = 0;
                while (col + len < per && list[i + len] && list[i + len].field === b.field) len++;
                if (len * bw >= ctx.measureText(b.field).width) { ctx.fillStyle = TINT[b.field]; ctx.fillText(b.field, x + 2, top + 13); }
            }
        });
    }

    const two = (n, d) => String(n).padStart(d || 2, '0');
    const clock = (d) => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`;

    function drawHistory(fresh) {
        const want = $('can-filter').value.trim().replace(/^0x/i, '').toUpperCase();
        const rows = can.sent.filter((m) => !want || hex(m.id, 3).includes(want));
        $('can-count').textContent = want ? rows.length + ' / ' + can.sent.length : can.sent.length;
        $('can-rows').innerHTML = rows.map((m, i) => {
            const d = decodeCan(m.id, m.data);
            return `<tr${fresh && !i ? ' class="is-new"' : ''}><td>${clock(m.at)}</td><td>${hex(m.id, 3)}</td><td>${m.data.length}</td><td>${m.data.map((b) => hex(b, 2)).join(' ') || '–'}</td><td>${CAN_MESSAGES[m.id] ? t(d.name) + ' : ' + t(d.value) : t('Identifiant inconnu')}</td><td>${m.bits}</td></tr>`;
        }).join('') || `<tr class="is-empty"><td colspan="6">${can.sent.length ? t('Aucune trame avec cet identifiant.') : t('Aucune trame émise. Composez une trame puis émettez-la.')}</td></tr>`;
    }

    function sendCan() {
        const msg = readCan();
        if (!msg) return;
        can.sent.unshift({ at: new Date(), id: msg.id, data: msg.data, bits: can.frame.bits.length });
        can.sent.length = Math.min(can.sent.length, 200);
        drawHistory(true);
        if (reduced.matches) return;
        can.sweep = 0;
        loop();
    }
    $('can-send').addEventListener('click', sendCan);
    $('can-id').addEventListener('input', drawCan);
    $('can-bytes').addEventListener('input', (e) => {
        drawCan();
        const next = e.target.nextElementSibling;
        if (/^[0-9a-f]{2}$/i.test(e.target.value) && next && !next.disabled) next.select();
    });
    $('can-rate').addEventListener('change', drawCan);
    $('can-filter').addEventListener('input', () => drawHistory());
    $('can-clear').addEventListener('click', () => { can.sent = []; drawHistory(); });
    $('can-stuff').addEventListener('click', () => { can.stuff = !can.stuff; press($('can-stuff'), can.stuff); paintCan(); });
    $('dlc-less').addEventListener('click', () => { readCan(); can.bytes.pop(); renderBytes(); drawCan(); });
    $('dlc-more').addEventListener('click', () => { readCan(); can.bytes.push(0); renderBytes(); drawCan(); });
    function loadCan(id, data) {
        $('can-id').value = id;
        can.bytes = parseHexBytes(data);
        renderBytes();
        drawCan();
    }
    lab.querySelectorAll('[data-can-id]').forEach((b) => b.addEventListener('click', () => loadCan(b.dataset.canId, b.dataset.canData)));


    /* ====== 8. Asservissement PID ========================== */

    const PRESETS = { p: [2, 0, 0, 0], pi: [1.5, 3.5, 0, 0], pid: [3, 8, 0.1, 0], osc: [0.5, 15, 0, 0], load: [1.5, 3.5, 0, 1] };
    const pid = { load: true, keep: null, shown: PID_CFG.duration, run: null, key: '' };
    const gains = () => ['pid-kp', 'pid-ki', 'pid-kd'].map((k) => Number($(k).value));

    function drawPid() {
        const [kp, ki, kd] = gains();
        ['pid-kp', 'pid-ki', 'pid-kd'].forEach((k, i) => {
            const el = $(k);
            $(k + '-out').textContent = fr([kp, ki, kd][i], i === 2 ? 2 : 1);
            el.style.setProperty('--fill', el.value / el.max * 100 + '%');
        });
        press($('pid-load'), pid.load);
        const key = [kp, ki, kd, pid.load].join();
        if (key !== pid.key) { pid.key = key; pid.run = simulatePid(kp, ki, kd, pid.load); }
        const r = pid.run;
        lab.querySelectorAll('[data-pid]').forEach((b) => press(b, PRESETS[b.dataset.pid].join() === [kp, ki, kd, pid.load ? 1 : 0].join()));
        const zero = (v) => (Math.abs(v) < 0.05 ? 0 : v);
        $('pid-over').textContent = fr(zero(r.overshoot), 1) + ' %';
        $('pid-settle').textContent = r.settle === null ? t('Non stabilisé en 2 s') : fr(r.settle, 2) + ' s';
        const at = Math.round(PID_CFG.loadAt / PID_CFG.te);
        // L'erreur statique n'a de sens que si la vitesse ne varie plus (0,3 s avant la charge)
        const tail = r.y.slice(at - 30, at + 1), calm = Math.max.apply(null, tail) - Math.min.apply(null, tail) < 2;
        $('pid-err').textContent = calm ? fr(zero(r.error), 1) + ' ' + t('tr/min') : t('Régime non établi');
        $('pid-drop').textContent = pid.load ? fr(Math.max(0, r.y[at] - Math.min.apply(null, r.y.slice(at))), 1) + ' ' + t('tr/min') : t('Sans charge');
        paintPid();
    }

    function paintPid() {
        const p = prepare($('pid-canvas'));
        if (!p) return;
        const { ctx, w, h } = p, r = pid.run;
        const L = 44, B = h - 30, T = 16, R = w - 12, top = 150;
        const X = (s) => L + s / PID_CFG.duration * (R - L), Y = (v) => B - v / top * (B - T);
        if (pid.load) {
            ctx.fillStyle = 'rgba(255,143,143,.09)';
            ctx.fillRect(X(PID_CFG.loadAt), T, R - X(PID_CFG.loadAt), B - T);
        }
        ctx.strokeStyle = INK.grid;
        ctx.lineWidth = 1;
        ctx.fillStyle = INK.soft;
        ctx.beginPath();
        ctx.textAlign = 'right';
        for (let v = 0; v <= top; v += 25) { ctx.moveTo(L, Y(v)); ctx.lineTo(R, Y(v)); if (v % 50 === 0) ctx.fillText(String(v), L - 8, Y(v) + 4); }
        for (let s = 0; s <= 4; s += 0.5) {
            ctx.moveTo(X(s), T); ctx.lineTo(X(s), B);
            ctx.textAlign = s === 4 ? 'right' : s ? 'center' : 'left';
            if (s % 1 === 0) ctx.fillText(s + ' s', X(s), h - 10);
        }
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.setLineDash([7, 5]);
        stroke(ctx, [[L, Y(PID_CFG.setpoint)], [R, Y(PID_CFG.setpoint)]], INK.text, 1.4);
        ctx.setLineDash([]);
        const curve = (a, end) => a.slice(0, Math.max(2, Math.round(end / PID_CFG.te) + 1)).map((v, i) => [X(i * PID_CFG.te), Y(clamp(v, 0, top))]);
        if (pid.keep) { ctx.globalAlpha = 0.55; stroke(ctx, curve(pid.keep, PID_CFG.duration), INK.blue, 2); ctx.globalAlpha = 1; }
        stroke(ctx, curve(r.u, pid.shown), INK.ch2, 1.5);
        const y = curve(r.y, pid.shown);
        beam(ctx, y, INK.ch1, 2.4);
        if (pid.shown < PID_CFG.duration) { const e = y[y.length - 1]; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(e[0], e[1], 4.5, 0, 7); ctx.fill(); }
        if (pid.load) { ctx.fillStyle = INK.pink; ctx.fillText(t('Charge appliquée'), X(PID_CFG.loadAt) + 8, T + 16); }
    }

    const playPid = () => { if (reduced.matches) return; pid.shown = 0; loop(); };
    ['pid-kp', 'pid-ki', 'pid-kd'].forEach((k) => $(k).addEventListener('input', () => { pid.shown = PID_CFG.duration; drawPid(); }));
    lab.querySelectorAll('[data-pid]').forEach((b) => b.addEventListener('click', () => {
        const v = PRESETS[b.dataset.pid];
        ['pid-kp', 'pid-ki', 'pid-kd'].forEach((k, i) => { $(k).value = v[i]; });
        pid.load = !!v[3];
        playPid();
        drawPid();
    }));
    $('pid-load').addEventListener('click', () => { pid.load = !pid.load; pid.shown = PID_CFG.duration; drawPid(); });
    $('pid-play').addEventListener('click', playPid);
    function keepPid(on) {
        pid.keep = on ? pid.run.y : null;
        press($('pid-keep'), on);
        $('pid-ref-l').hidden = !on;
        paintPid();
    }
    $('pid-keep').addEventListener('click', () => keepPid(!pid.keep));


    /* ====== 9. Barre d'outils : reset, CSV, plein écran ==== */

    const RESET = {
        osc() {
            Object.assign(scope, { ch1: true, ch2: true, split: false, cursors: true, t1: 0.2, t2: 0.4 });
            [['osc-ch1', 1], ['osc-ch2', 1], ['osc-split', 0], ['osc-cur', 1]].forEach(([id, on]) => press($(id), !!on));
            kFreq.set(43, true); kDuty.set(30, true); kAmp.set(3.3, true); kTime.set(5, true);
            syncCursors();
            setRun(!reduced.matches);
        },
        can() {
            can.sent = [];
            can.stuff = true;
            press($('can-stuff'), true);
            $('can-filter').value = '';
            $('can-rate').value = '500000';
            loadCan('101', '09 C4');
            drawHistory();
        },
        pid() {
            keepPid(false);
            $('pid-kp').value = 1.5; $('pid-ki').value = 3.5; $('pid-kd').value = 0;
            pid.load = true;
            pid.shown = PID_CFG.duration;
            drawPid();
        }
    };
    const CSV = {
        osc() {
            const s = signal(), flat = s.duty === 0 || s.duty === 1, N = 1000;
            const rows = [[t('temps_us'), 'pwm_V', t('filtre_V')]];
            for (let i = 0; i <= N; i++) {
                const x = i / N * s.span, k = (x / s.T) % 1;
                rows.push([round(x * 1e6, 2), round(flat ? s.amp * s.duty : k < s.duty ? s.amp : 0, 3), round(flat ? s.amp * s.duty : rcOutput(x, s.freq, s.amp, s.duty), 4)]);
            }
            saveCsv('oscilloscope_simulation.csv', rows);
        },
        can() {
            const rows = [[t('heure'), 'id_hex', 'dlc', 'data_hex', t('decodage'), 'bits']];
            can.sent.slice().reverse().forEach((m) => { const d = decodeCan(m.id, m.data); rows.push([clock(m.at), hex(m.id, 3), m.data.length, m.data.map((b) => hex(b, 2)).join(' '), t(d.name) + ' : ' + t(d.value), m.bits]); });
            if (rows.length === 1) { $('can-error').textContent = t('Historique vide : émettez une trame avant l\'export.'); return; }
            saveCsv('can_simulation.csv', rows);
        },
        pid() {
            const rows = [[t('temps_s'), t('consigne_tr_min'), t('vitesse_tr_min'), 'pwm_pct', t('charge_active')]];
            pid.run.y.forEach((y, i) => rows.push([round(i * PID_CFG.te, 2), PID_CFG.setpoint, round(y, 3), round(pid.run.u[i], 3), pid.load && i * PID_CFG.te >= PID_CFG.loadAt ? 1 : 0]));
            saveCsv('pid_simulation.csv', rows);
        }
    };

    const panels = Array.from(lab.querySelectorAll('.inst'));
    function setFull(el, on) {
        if (on && el.requestFullscreen) el.requestFullscreen().catch(() => fake(el, true));
        else if (on) fake(el, true);
        else if (document.fullscreenElement) document.exitFullscreen();
        else fake(el, false);
    }
    // Repli si le navigateur n'autorise pas le vrai plein écran (iPhone)
    function fake(el, on) {
        el.classList.toggle('is-full', on);
        document.documentElement.style.overflow = on ? 'hidden' : '';
        syncFull();
    }
    function syncFull() {
        panels.forEach((el) => {
            const on = document.fullscreenElement === el || el.classList.contains('is-full'), b = el.querySelector('[data-tool="full"]');
            press(b, on);
            b.querySelector('span').textContent = on ? t('Quitter le plein écran') : t('Plein écran');
        });
        requestAnimationFrame(redraw);
    }
    document.addEventListener('fullscreenchange', syncFull);
    document.addEventListener('keydown', (e) => { const el = lab.querySelector('.is-full'); if (e.key === 'Escape' && el) fake(el, false); });

    panels.forEach((el) => {
        const id = el.id.slice(4);
        el.querySelector('.inst-tools').addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.tool === 'reset') RESET[id]();
            if (b.dataset.tool === 'csv') CSV[id]();
            if (b.dataset.tool === 'full') setFull(el, b.getAttribute('aria-pressed') !== 'true');
            if (b.dataset.tool === 'info') {
                const on = b.getAttribute('aria-expanded') !== 'true', note = $('note-' + id);
                b.setAttribute('aria-expanded', String(on));
                note.inert = !on;
                note.classList.toggle('is-open', on);
            }
        });
        // Ouvre la fiche du projet, y compris depuis le plein écran
        el.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', () => { if (el.querySelector('[data-tool="full"]').getAttribute('aria-pressed') === 'true') setFull(el, false); }));
    });


    /* ====== 10. Onglets et boucle ========================== */

    const draw = { 'lab-osc': drawScope, 'lab-can': drawCan, 'lab-pid': drawPid };
    const tabs = Array.from(lab.querySelectorAll('[role="tab"]'));
    let current = 'lab-osc', visible = false, looping = false, last = 0;

    function selectTab(tab, focus) {
        tabs.forEach((x) => {
            const on = x === tab;
            x.setAttribute('aria-selected', String(on));
            x.tabIndex = on ? 0 : -1;
            $(x.getAttribute('aria-controls')).hidden = !on;
        });
        current = tab.getAttribute('aria-controls');
        if (focus) tab.focus();
        draw[current]();
        loop();
    }
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectTab(tab));
        tab.addEventListener('keydown', (e) => {
            const go = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
            if (go === undefined) return;
            e.preventDefault();
            selectTab(tabs[(go + tabs.length) % tabs.length], true);
        });
    });

    // Une seule boucle, active uniquement si l'instrument visible en a besoin
    const busy = () => (current === 'lab-osc' ? scope.run : current === 'lab-can' ? can.sweep >= 0 : pid.shown < PID_CFG.duration);
    function frame(now) {
        if (!visible || document.hidden || !busy()) { looping = false; return; }
        const dt = Math.min(0.1, (now - last) / 1000);
        if (current !== 'lab-osc' || now - last > 60) {      // la trace bruitée se contente de 15 images/s
            last = now;
            if (current === 'lab-osc') drawScope();
            else if (current === 'lab-can') {
                can.sweep += dt * (can.frame ? can.frame.bits.length : 60) / 1.1;
                if (!can.frame || can.sweep > can.frame.bits.length + 8) can.sweep = -1;
                paintCan();
            } else {
                pid.shown = Math.min(PID_CFG.duration, pid.shown + dt * 1.6);
                paintPid();
            }
        }
        requestAnimationFrame(frame);
    }
    function loop() {
        if (looping || !visible || !busy()) return;
        looping = true;
        last = performance.now();
        requestAnimationFrame(frame);
    }
    new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; loop(); }).observe(lab);
    document.addEventListener('visibilitychange', loop);

    const redraw = () => draw[current]();
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => redraw()); panels.forEach((p) => ro.observe(p)); }
    else window.addEventListener('resize', redraw, { passive: true });
    window.addEventListener('langchange', () => {
        [kFreq, kDuty, kAmp, kTime].forEach((k) => k.paint());
        syncCursors();
        renderBytes();
        drawHistory();
        syncFull();
        drawScope(); drawCan(); drawPid();
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);

    press($('osc-run'), scope.run);
    press($('osc-stop'), !scope.run);
    syncCursors();
    renderBytes();
    drawHistory();
    drawScope(); drawCan(); drawPid();

    // Utilisé par les tests automatiques
    window.__lab = { scope, can, pid, looping: () => looping, signal, tab: (id) => selectTab($('tab-' + id)) };
})();
