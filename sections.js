/* ===========================================================
   sections.js — À propos, Formation, Centres d'intérêt,
   Contact (terminal) et signature du pied de page
   =========================================================== */

(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const t = window.t || ((s) => s);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const ease = (k) => k * k * (3 - 2 * k);
    // Appelle fn(true / false) quand un élément entre dans l'écran ou en sort
    const watch = (el, fn, o) => new IntersectionObserver((e) => fn(e[e.length - 1].isIntersecting), o || {}).observe(el);


    /* ====== 1. Carte de présentation 3D ==================== */

    (function () {
        const stage = $('id-stage'), card = $('id-card'), btn = $('id-flip');
        if (!card) return;
        const front = card.querySelector('.id-front'), backSide = card.querySelector('.id-back');
        const REST = [-13, 5];
        let want = REST.slice(), pos = REST.slice(), back = false, turn = 0, raf = 0, last = 0, drag = null;

        function paint() {
            card.style.transform = `rotateX(${pos[1].toFixed(2)}deg) rotateY(${(pos[0] + turn * 180).toFixed(2)}deg)`;
            card.style.setProperty('--gx', 50 + pos[0] * 2.6 + '%');
            card.style.setProperty('--gy', 40 - pos[1] * 3 + '%');
        }
        function frame(now) {
            const k = 1 - Math.exp(-Math.min(0.05, (now - last) / 1000) * 9);
            last = now;
            pos = pos.map((p, i) => p + (want[i] - p) * k);
            turn += ((back ? 1 : 0) - turn) * k * 0.75;
            const moving = Math.abs(want[0] - pos[0]) + Math.abs(want[1] - pos[1]) + Math.abs((back ? 1 : 0) - turn) * 60 > 0.05;
            if (!moving) { pos = want.slice(); turn = back ? 1 : 0; }
            paint();
            raf = moving ? requestAnimationFrame(frame) : 0;
        }
        function wake() {
            if (reduced.matches) { pos = [0, 0]; turn = back ? 1 : 0; paint(); return; }
            if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
        }
        function aim(e) {
            const r = stage.getBoundingClientRect();
            want = [clamp((e.clientX - r.left) / r.width - 0.5, -0.6, 0.6) * 34, clamp(0.5 - (e.clientY - r.top) / r.height, -0.6, 0.6) * 22];
            wake();
        }
        stage.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' || drag) aim(e); });
        stage.addEventListener('pointerleave', () => { drag = null; want = REST.slice(); wake(); });
        card.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; });
        ['pointerup', 'pointercancel'].forEach((n) => stage.addEventListener(n, (e) => { if (e.pointerType === 'touch') { drag = null; want = REST.slice(); wake(); } }));

        function flip() {
            back = !back;
            btn.setAttribute('aria-pressed', String(back));
            front.inert = back;
            backSide.inert = !back;
            wake();
        }
        btn.addEventListener('click', flip);
        // Un clic retourne la carte ; une sélection de texte ou un glissé, non
        card.addEventListener('click', (e) => {
            if (drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 8) return;
            if (String(window.getSelection())) return;
            flip();
        });
        if (reduced.matches) pos = [0, 0];
        paint();

        // Chiffres : comptage court à la première apparition
        const cells = Array.from(document.querySelectorAll('#about-figures dd')), goal = cells.map((c) => Number(c.textContent));
        if (!reduced.matches && 'IntersectionObserver' in window) {
            let done = false;
            watch($('about-figures'), (on) => {
                if (!on || done) return;
                done = true;
                const t0 = performance.now();
                const count = (now) => {
                    const k = clamp((now - t0) / 900, 0, 1);
                    cells.forEach((c, i) => { c.textContent = Math.round(goal[i] * (1 - Math.pow(1 - k, 3))); });
                    if (k < 1) requestAnimationFrame(count);
                };
                requestAnimationFrame(count);
            }, { threshold: 0.6 });
        }
    })();


    /* ====== 2. Formation : carte Maroc – France ============ */

    (function () {
        const box = $('edu-map'), steps = Array.from(document.querySelectorAll('.edu-step'));
        if (!box) return;
        let chosen = '', path = null, km = 0, stop = 0;

        function choose(id) {
            chosen = id;
            box.dataset.step = id;
            steps.forEach((s) => {
                const on = s.dataset.step === id;
                s.classList.toggle('is-on', on);
                s.querySelector('h3 button').setAttribute('aria-expanded', String(on));
                s.querySelector('.edu-more').inert = !on;
            });
            box.querySelectorAll('.city').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.step === id)));
            follow();
        }
        steps.forEach((s) => s.querySelector('h3 button').addEventListener('click', () => { choose(s.dataset.step); ride(); }));

        function build() {
            const M = window.CARTE, [sx, sy] = M.souk, [ax, ay] = M.casa, [bx, by] = M.brest;
            const first = `M${sx} ${sy}Q${(sx + ax) / 2 - 10} ${(sy + ay) / 2 + 12} ${ax} ${ay}`, route = `${first}Q18 372 ${bx} ${by}`;
            const pc = (p) => `left:${p[0] / 6.4}%;top:${p[1] / 7.6}%`;
            box.innerHTML = `<svg viewBox="0 0 640 760" role="img" aria-label="${t('Carte du Maroc et de la France, avec le trajet de Souk Sebt à Casablanca puis Brest')}">
                <g transform="scale(.1)">
                    <path class="m-grat" d="${M.grat}"/>
                    <path class="m-coast c3" d="${M.land}${M.ma}${M.fr}"/><path class="m-coast c2" d="${M.land}${M.ma}${M.fr}"/><path class="m-coast c1" d="${M.land}${M.ma}${M.fr}"/>
                    <path class="m-land" d="${M.land}"/><path class="m-border" d="${M.border}"/>
                    <path class="m-home m-ma" d="${M.ma}"/><path class="m-home m-fr" d="${M.fr}"/>
                </g>
                ${Object.keys(M.lat).map((k) => `<text class="m-deg" x="14" y="${M.lat[k][1] + 4}">${k}° N</text>`).join('')}
                <path class="m-route" d="${route}"/><path class="m-trail" d="${route}"/>
                <circle class="m-halo" r="13"/><circle class="m-dot" r="5"/>
                <text class="m-name" x="88" y="742">${t('Maroc')}</text><text class="m-name" x="410" y="212">France</text>
                <text class="m-sea" x="34" y="205">${t('Océan Atlantique')}</text>
            </svg>
            <button type="button" class="city" data-step="bac" style="${pc(M.souk)}" aria-pressed="false"><i></i><span><b>Souk Sebt</b><small>2023</small></span></button>
            <button type="button" class="city" data-step="dut" style="${pc(M.casa)}" aria-pressed="false"><i></i><span><b>Casablanca</b><small>2023 – 2025</small></span></button>
            <button type="button" class="city" data-step="enib" style="${pc(M.brest)}" aria-pressed="false"><i></i><span><b>Brest</b><small>${t('Depuis 2025')}</small></span></button>`;
            path = box.querySelector('.m-trail');
            km = path.getTotalLength();
            path.style.strokeDasharray = km;
            const part = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            part.setAttribute('d', first);
            stop = part.getTotalLength() / km;       // position de Casablanca sur le trajet
            box.querySelectorAll('.city').forEach((c) => c.addEventListener('click', () => { choose(c.dataset.step); ride(); }));
            choose(chosen);
        }

        let k = 0, raf = 0, last = 0, manual = false;
        function goal() {
            if (manual || reduced.matches) return { bac: 0, dut: stop, enib: 1 }[chosen];
            const r = box.getBoundingClientRect();
            return clamp((window.innerHeight * 0.8 - r.top) / (r.height * 0.62), 0, 1);
        }
        function paint() {
            const p = path.getPointAtLength(km * k);
            path.style.strokeDashoffset = km * (1 - k);
            box.querySelectorAll('.m-dot, .m-halo').forEach((c) => { c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); });
            box.classList.toggle('is-there', k > 0.985);
        }
        function move(now) {
            const dt = Math.min(0.05, (now - last) / 1000), g = goal();
            last = now;
            k = manual ? k + clamp(g - k, -dt / 1.5, dt / 1.5) : k + (g - k) * (1 - Math.exp(-dt * 6));
            if (Math.abs(g - k) < 0.002) k = g;
            paint();
            raf = k === g ? 0 : requestAnimationFrame(move);
        }
        function follow() {
            if (!path) return;
            if (reduced.matches) { k = goal(); paint(); return; }
            if (!raf) { last = performance.now(); raf = requestAnimationFrame(move); }
        }
        // Après un clic, le point rejoint la ville choisie au lieu de suivre le défilement
        function ride() { manual = true; follow(); }
        let near = false;
        window.addEventListener('scroll', () => { if (near && !manual) follow(); }, { passive: true });

        choose('enib');
        const load = new IntersectionObserver((e) => {
            if (!e.some((x) => x.isIntersecting)) return;
            load.disconnect();
            const s = document.createElement('script');
            s.src = 'assets/parcours/carte.js';
            s.onload = () => { build(); watch(box, (on) => { near = on; if (on && !manual) follow(); }); };
            document.head.appendChild(s);
        }, { rootMargin: '900px 0px' });
        load.observe(box);
        window.addEventListener('langchange', () => { if (window.CARTE) { build(); paint(); } });
        window.__edu = { state: () => ({ chosen, k, manual }) };
    })();


    /* ====== 3. Centres d'intérêt : illustrations =========== */

    (function () {
        const wheel = (x, y) => `<g transform="translate(${x} ${y})"><circle r="29" class="h-tyre"/><circle r="17" class="h-rim"/><path class="h-line" d="M0-15V15M-13-7.500L13 7.500M-13 7.500L13-7.500"/><circle r="4" class="h-hot"/></g>`;
        const ART = {
            // Vue éclatée d'un robot : les pièces s'assemblent au survol
            robot: `<svg viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice">
                <path class="h-grid" d="M0 252h520M40 252l-60 48M120 252l-30 48M200 252l-10 48M280 252l10 48M360 252l34 48M440 252l60 48M0 274h520"/>
                <path class="h-axis" d="M260 34V236"/>
                <g class="h-part" style="--dy:-62px"><rect x="228" y="92" width="64" height="26" rx="6" class="h-dark"/><ellipse cx="260" cy="92" rx="32" ry="9" class="h-mid"/><ellipse cx="260" cy="90" rx="13" ry="4" class="h-hot"/><path class="h-cy" d="M230 105h60"/></g>
                <g class="h-part" style="--dy:-26px"><path class="h-mid" d="M160 132h200l14 14H146z"/><path class="h-dark" d="M146 146h228v7H146z"/><path class="h-pcb" d="M186 122h72l6 14h-84z"/><path class="h-chip" d="M206 125h22l2 7h-26z"/><path class="h-pcb2" d="M276 122h62l8 14h-66z"/><path class="h-chip" d="M296 125h20l3 7h-22z"/></g>
                <g class="h-part" style="--dy:0px"><path class="h-post" d="M172 153v30M348 153v30M260 153v30"/></g>
                <g class="h-part" style="--dy:18px"><rect x="138" y="178" width="244" height="40" rx="7" class="h-dark"/><circle cx="182" cy="198" r="10" class="h-eye"/><circle cx="210" cy="198" r="10" class="h-eye"/><path class="h-cy" d="M240 192h70M240 204h46"/><circle cx="360" cy="198" r="4" class="h-ok"/></g>
                <g class="h-part" style="--dx:-46px;--dy:18px">${wheel(140, 222)}</g><g class="h-part" style="--dx:46px;--dy:18px">${wheel(380, 222)}</g></svg>`,
            // Une action de jeu : trois passes, puis le tir
            foot: `<svg viewBox="0 0 520 300" preserveAspectRatio="xMidYMid slice">
                <path class="h-field" d="M96 42h328l84 236H12z"/>
                <path class="h-chalk" d="M96 42h328l84 236H12zM62 138h396M176 42l-14 46h196l-14-46M218 42l-6 20h96l-6-20"/><ellipse cx="260" cy="138" rx="58" ry="25" class="h-chalk"/>
                <path class="h-goal" d="M222 42V16h76v26M222 16l8 10h60l8-10M230 26v16M290 26v16"/>
                <path class="h-pass" id="h-play" d="M112 244Q170 170 236 200T392 156Q360 96 306 96T266 34"/>
                ${[[112, 244], [236, 200], [392, 156], [306, 96]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" class="h-me"/>`).join('')}${[[190, 146], [330, 188], [236, 86]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" class="h-them"/>`).join('')}
                <circle r="6.500" class="h-ball" cx="112" cy="244"/></svg>`,
            // Les lectures alimentent la puce
            veille: `<svg viewBox="60 0 400 300" preserveAspectRatio="xMidYMid slice">
                ${[['M150 74h22l28 34h18', 80, 48], ['M150 150h68', 80, 124], ['M150 226h22l28-34h18', 80, 200], ['M370 74h-22l-28 34h-18', 370, 48], ['M370 150h-68', 370, 124], ['M370 226h-22l-28-34h-18', 370, 200]].map(([d, x, y], i) => `<path class="h-trace" d="${d}"/><path class="h-flow" style="--i:${i}" pathLength="100" d="${d}"/><g class="h-page" style="--i:${i}"><rect x="${x}" y="${y}" width="70" height="52" rx="6"/><path d="M${x + 10} ${y + 14}h32M${x + 10} ${y + 25}h50M${x + 10} ${y + 34}h50M${x + 10} ${y + 43}h24"/></g>`).join('')}
                <path class="h-pin" d="${Array.from({ length: 7 }, (_, i) => `M${233 + i * 9} 92v-10M${233 + i * 9} 208v10M218 ${123 + i * 9}h-10M302 ${123 + i * 9}h10`).join('')}"/>
                <rect x="218" y="92" width="84" height="116" rx="8" class="h-dark"/><rect x="230" y="104" width="60" height="92" rx="4" class="h-core"/><path class="h-cy" d="M242 150l10-16 12 34 10-26 6 8h6"/></svg>`
        };
        const touch = window.matchMedia('(hover: none)');
        document.querySelectorAll('.hob').forEach((el) => {
            const art = el.querySelector('.hob-art');
            art.innerHTML = ART[el.dataset.hob];
            // Sans souris, l'animation se joue quand la carte est au centre de l'écran
            watch(el, (on) => el.classList.toggle('is-on', on && touch.matches), { threshold: 0.75 });
            if (el.dataset.hob !== 'foot') return;
            const line = art.querySelector('#h-play'), ball = art.querySelector('.h-ball'), len = line.getTotalLength();
            let k = 0, raf = 0, on = false, last = 0;
            const go = (now) => {
                const dt = Math.min(0.05, (now - last) / 1000);
                last = now;
                k = on ? Math.min(1, k + dt / 2.1) : Math.max(0, k - dt / 0.7);
                const p = line.getPointAtLength(len * ease(k));
                ball.setAttribute('cx', p.x); ball.setAttribute('cy', p.y);
                raf = (on && k < 1) || (!on && k > 0) ? requestAnimationFrame(go) : 0;
            };
            const set = (v) => { on = v; if (!raf && !reduced.matches) { last = performance.now(); raf = requestAnimationFrame(go); } };
            el.addEventListener('pointerenter', () => set(true));
            el.addEventListener('pointerleave', () => set(false));
            watch(el, (v) => { if (touch.matches) set(v); }, { threshold: 0.75 });
        });
    })();


    /* ====== 4. Contact : copie de l'adresse et terminal ==== */

    (function () {
        const MAIL = 'yahyaazzabi11@gmail.com', copy = $('copy-mail');
        async function copyMail() {
            try { await navigator.clipboard.writeText(MAIL); return true; } catch (e) { /* page ouverte par double-clic */ }
            const a = document.createElement('textarea');
            a.value = MAIL;
            a.style.cssText = 'position:fixed;opacity:0';
            document.body.appendChild(a);
            a.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            a.remove();
            return ok;
        }
        let timer = 0;
        copy.addEventListener('click', async () => {
            const ok = await copyMail();
            copy.querySelector('em').textContent = ok ? t('Adresse copiée') : t('Copie impossible');
            copy.classList.toggle('is-ok', ok);
            copy.classList.add('is-said');
            clearTimeout(timer);
            timer = setTimeout(() => { copy.classList.remove('is-said', 'is-ok'); copy.querySelector('em').textContent = ''; }, 2400);
        });

        /* Terminal : simulation locale. Les commandes ne sont jamais
           évaluées, elles sont cherchées dans la liste ci-dessous. */
        const log = $('term-log'), form = $('term-form'), input = $('term-in');
        const goTo = (id) => document.getElementById(id).scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' });
        const open = (url) => window.open(url, '_blank', 'noopener');
        const go = (say, id) => () => { setTimeout(() => goTo(id), 450); return [t(say)]; };
        const COMMANDS = {
            help: { info: 'affiche les commandes', run: () => [t('Commandes disponibles :')].concat(Object.keys(COMMANDS).map((c) => ({ cmd: c, info: t(COMMANDS[c].info) }))) },
            whoami: { info: 'qui je suis', run: () => ['Yahya AZZABI', t('Élève ingénieur en systèmes embarqués, 4ᵉ année à l\'ENIB (Bac+4).'), t('Basé à Brest, mobile dans toute la France.'), t('Recherche : stage de 4 à 6 mois dès février 2027.')] },
            skills: { info: 'ouvre les compétences', run: () => ['C, C++, STM32, FreeRTOS, CAN, ROS2, Qt, Python, KiCad'].concat(go('Ouverture de la section Compétences.', 'skills')()) },
            projects: { info: 'ouvre les sept projets', run: () => Array.from(document.querySelectorAll('.bento-name h3')).map((h) => '- ' + h.textContent).concat(go('Ouverture de la section Projets.', 'projects')()) },
            education: { info: 'ouvre ma formation', run: () => [t('2025 – aujourd\'hui : ENIB, cycle ingénieur'), t('2023 – 2025 : DUT Génie électrique, EST Casablanca'), t('2023 : baccalauréat, Souk Sebt Ouled Nemma')].concat(go('Ouverture de la section Formation.', 'education')()) },
            experience: { info: 'ouvre mes stages', run: () => [t('2025 : ONCF, relais de protection'), t('2024 : ONEE, électronique numérique')].concat(go('Ouverture de la section Expériences.', 'experience')()) },
            lab: { info: 'ouvre les trois instruments', run: go('Ouverture de l\'Embedded Lab.', 'lab') },
            contact: { info: 'mes coordonnées', run: () => ['Email : ' + MAIL, t('Téléphone : ') + '+33 6 35 04 19 80', t('Localisation : Plouzané, près de Brest')] },
            email: { info: 'ouvre votre messagerie', run: () => { setTimeout(() => { window.location.href = 'mailto:' + MAIL; }, 300); return [t('Ouverture de votre messagerie vers {m}.', { m: MAIL })]; } },
            linkedin: { info: 'ouvre mon profil LinkedIn', run: () => { open('https://www.linkedin.com/in/yahya-azzabi-85719229b/'); return [t('Ouverture de LinkedIn dans un nouvel onglet.')]; } },
            github: { info: 'ouvre mon GitHub', run: () => { open('https://github.com/yahyaazzabi11-prog'); return [t('Ouverture de GitHub dans un nouvel onglet.')]; } },
            'download cv': { info: 'télécharge mon CV (PDF)', run: () => {
                const a = document.createElement('a');
                a.href = 'CV_Yahya_AZZABI.pdf';
                a.download = '';
                document.body.appendChild(a);
                a.click();
                a.remove();
                return [t('Téléchargement de CV_Yahya_AZZABI.pdf demandé au navigateur.')];
            } },
            clear: { info: 'efface le terminal', run: () => { log.textContent = ''; return []; } }
        };
        const ALIAS = { '?': 'help', aide: 'help', cv: 'download cv', 'download': 'download cv', projets: 'projects', competences: 'skills', 'compétences': 'skills', formation: 'education', experiences: 'experience', 'expérience': 'experience', 'expériences': 'experience', mail: 'email', cls: 'clear' };
        const history = [];
        let cursor = 0;

        function print(line, cls) {
            const p = document.createElement('p');
            if (cls) p.className = cls;
            if (typeof line === 'string') p.textContent = line;
            else {
                p.className = 'is-cmd';
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = line.cmd;
                b.addEventListener('click', () => run(line.cmd));
                p.append(b, document.createTextNode(line.info));
            }
            log.appendChild(p);
            while (log.children.length > 160) log.firstChild.remove();
            log.scrollTop = log.scrollHeight;
        }

        function run(text) {
            const typed = text.trim().slice(0, 60);
            if (!typed) return;
            history.push(typed);
            cursor = history.length;
            const name = typed.toLowerCase().replace(/\s+/g, ' '), key = ALIAS[name] || name;
            print('> ' + typed, 'is-in');
            if (Object.prototype.hasOwnProperty.call(COMMANDS, key)) COMMANDS[key].run().forEach((l) => print(l));
            else print(t('Commande inconnue : {c}. Saisissez help pour voir la liste.', { c: typed }), 'is-err');
        }
        form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); input.value = ''; });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                if (!history.length) return;
                e.preventDefault();
                cursor = clamp(cursor + (e.key === 'ArrowUp' ? -1 : 1), 0, history.length);
                input.value = history[cursor] || '';
            } else if (e.key === 'Tab' && !e.shiftKey && input.value) {
                const hit = Object.keys(COMMANDS).find((c) => c.startsWith(input.value.toLowerCase()));
                if (hit && hit !== input.value) { e.preventDefault(); input.value = hit; }
            }
        });
        document.querySelector('.term-keys').addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) run(b.dataset.cmd); });
        log.addEventListener('click', (e) => { if (!e.target.closest('button') && !String(window.getSelection())) input.focus({ preventScroll: true }); });

        const BOOT = ['Initialisation de la communication…', 'Profil de Yahya AZZABI chargé.', 'Saisissez help pour explorer.'];
        let booted = false;
        function boot() {
            if (booted) return;
            booted = true;
            BOOT.forEach((l, i) => setTimeout(() => print('> ' + t(l), i === 1 ? 'is-ok' : ''), reduced.matches ? 0 : 150 + i * 480));
        }
        if ('IntersectionObserver' in window) watch($('term'), (on) => { if (on) boot(); }, { threshold: 0.3 });
        else boot();
        window.addEventListener('langchange', () => {
            if (!booted || history.length) return;
            log.textContent = '';
            BOOT.forEach((l, i) => print('> ' + t(l), i === 1 ? 'is-ok' : ''));
        });
        window.__term = { run, commands: Object.keys(COMMANDS) };
    })();


    /* ====== 5. Signature : le signal dessine YA ============ */

    (function () {
        const cv = $('foot-wave');
        const g = cv.getContext('2d');
        // Tracé continu : ligne, Y, A, ligne (repassages compris)
        const LOGO = [[-1.5, 0], [-1.15, 0], [-1.15, 0], [-0.72, -0.5], [-0.72, 0], [-0.72, -0.5], [-0.3, -1], [-0.72, -0.5], [-1.15, -1], [-0.72, -0.5], [-0.72, 0], [0, 0], [0.24, -0.5], [0.5, -1], [0.72, -0.5], [0.24, -0.5], [0.72, -0.5], [0.98, 0], [1.5, 0]];
        let on = false, raf = 0, last = 0, time = 0;

        function paint() {
            const w = cv.clientWidth, h = cv.clientHeight;
            if (!w) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, w, h);
            // Cycle de 12 s : onde, montée du logo, maintien, retour au calme
            const c = reduced.matches ? 5 : time % 12;
            const k = ease(clamp((c - 1.4) / 1.6, 0, 1)) * (1 - ease(clamp((c - 7) / 1.4, 0, 1)));
            const wave = (1 - k) * (c > 9 || c < 2.6 ? 1 : 0.4), base = h * 0.8, size = h * 0.56, mid = w / 2;
            const L = mid - size * 1.5, R = mid + size * 1.5, pts = [];
            const sine = (x) => {
                const d = (x / w - ((time * 0.22) % 1.3)) * 9;       // une impulsion qui traverse la ligne
                return Math.exp(-d * d * 3) * Math.sin(d * 9) * 13 * (0.3 + wave * 0.7);
            };
            for (let x = 0; x < L; x += 3) pts.push([x, base + sine(x)]);
            for (let i = 0; i < LOGO.length - 1; i++) for (let j = 0; j < 8; j++) {
                const u = j / 8, a = LOGO[i], b = LOGO[i + 1], x = mid + (a[0] + (b[0] - a[0]) * u) * size, y = (a[1] + (b[1] - a[1]) * u) * size;
                pts.push([x, base + y * k + sine(x) * (1 - k)]);
            }
            for (let x = R; x <= w + 3; x += 3) pts.push([x, base + sine(x)]);
            const css = getComputedStyle(cv);
            const line = new Path2D();
            pts.forEach((p, i) => (i ? line.lineTo(p[0], p[1]) : line.moveTo(p[0], p[1])));
            g.lineJoin = 'round';
            g.strokeStyle = css.color;
            g.globalAlpha = 0.14; g.lineWidth = 7; g.stroke(line);
            g.globalAlpha = 1; g.lineWidth = 1.8; g.stroke(line);
        }
        function frame(now) {
            if (!on || document.hidden) { raf = 0; return; }
            if (now - last > 28) { time += Math.min(0.1, (now - last) / 1000); last = now; paint(); }
            raf = requestAnimationFrame(frame);
        }
        const start = () => { if (on && !raf && !reduced.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } };
        watch(cv, (v) => { on = v; paint(); start(); });
        document.addEventListener('visibilitychange', start);
        window.addEventListener('resize', paint, { passive: true });
        window.__foot = { set(s) { time = s; paint(); }, running: () => !!raf };
    })();
})();
