/* ===========================================================
   PORTFOLIO — YAHYA AZZABI
   projets/scenes.js — Modèles 3D des sept miniatures
   -----------------------------------------------------------
   Tout est modélisé par le code (aucun fichier 3D externe).
   Chaque scène renvoie : scene, camera, fit, update(dt, t)
   et les actions que l'interface (projets.js) peut appeler.
   Ce sont des illustrations animées, pas des mesures réelles.
   =========================================================== */

window.createProjectScenes = function (THREE, renderer) {
    'use strict';

    const CYAN = 0x18e4f7;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

    /* ====== 1. Textures dessinées ========================== */

    function rng(seed) {
        let s = seed;
        return () => (s = (s * 16807) % 2147483647) / 2147483647;
    }

    function canvasTexture(w, h, paint, color) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        paint(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        if (color !== false) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
    }

    // Circuit imprimé : plans de masse, pistes à 45°, vias dorés
    function pcbTexture(base, trace, seed, w, h, extra) {
        return canvasTexture(w, h, (g) => {
            const r = rng(seed);
            g.fillStyle = base;
            g.fillRect(0, 0, w, h);
            g.lineJoin = 'round';
            for (let i = 0; i < w * h / 2600; i++) {
                g.strokeStyle = trace;
                g.globalAlpha = 0.35 + r() * 0.5;
                g.lineWidth = 1.5 + r() * 3;
                let x = Math.round(r() * w / 12) * 12, y = Math.round(r() * h / 12) * 12;
                g.beginPath();
                g.moveTo(x, y);
                for (let k = 0; k < 4; k++) {
                    const a = Math.floor(r() * 8) * Math.PI / 4, l = 14 + r() * 60;
                    x += Math.cos(a) * l; y += Math.sin(a) * l;
                    g.lineTo(x, y);
                }
                g.stroke();
                g.globalAlpha = 1;
                g.fillStyle = '#c9a24a';
                g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill();
                g.fillStyle = '#0a0f12';
                g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
            }
            if (extra) extra(g, w, h, r);
        });
    }

    function concreteTexture() {
        return canvasTexture(256, 256, (g, w, h) => {
            const r = rng(77);
            g.fillStyle = '#6a6d70';
            g.fillRect(0, 0, w, h);
            for (let i = 0; i < 9000; i++) {
                const v = 74 + r() * 78;
                g.fillStyle = `rgba(${v},${v},${v + 3},${0.1 + r() * 0.35})`;
                g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
            }
            for (let i = 0; i < 40; i++) {
                g.fillStyle = `rgba(40,42,44,${0.15 + r() * 0.35})`;
                g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 2.6, 0, 7); g.fill();
            }
        });
    }

    const radialTexture = canvasTexture(128, 128, (g) => {
        const k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        k.addColorStop(0, 'rgba(255,255,255,1)');
        k.addColorStop(0.25, 'rgba(255,255,255,.45)');
        k.addColorStop(0.6, 'rgba(255,255,255,.1)');
        k.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = k;
        g.fillRect(0, 0, 128, 128);
    });

    // Atelier flou en arrière-plan (petite image agrandie = flou gratuit)
    function backdropTexture(seed) {
        return canvasTexture(96, 64, (g, w, h) => {
            const r = rng(seed);
            const k = g.createLinearGradient(0, 0, 0, h);
            k.addColorStop(0, '#060c15');
            k.addColorStop(0.55, '#132232');
            k.addColorStop(1, '#070d15');
            g.fillStyle = k;
            g.fillRect(0, 0, w, h);
            for (let i = 0; i < 20; i++) {
                const c = 42 + r() * 50;
                g.fillStyle = `rgba(${c * 0.7},${c},${c * 1.45},${0.22 + r() * 0.3})`;
                g.fillRect(r() * w, r() * h * 0.6, 2 + r() * 14, 3 + r() * 15);
            }
            for (let i = 0; i < 6; i++) {
                g.fillStyle = `rgba(120,170,210,${0.16 + r() * 0.24})`;
                g.fillRect(r() * w, r() * h * 0.45, 2 + r() * 5, 1.5);
            }
        });
    }

    function label(text, w, h, opt) {
        const o = Object.assign({ size: 40, color: '#dfe6ea', bg: null, weight: 600 }, opt);
        return canvasTexture(w, h, (g) => {
            if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
            g.fillStyle = o.color;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            const lines = text.split('\n');
            lines.forEach((l, i) => {
                g.font = `${o.weight} ${i ? o.size * 0.62 : o.size}px "IBM Plex Sans", Arial, sans-serif`;
                g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * o.size * 1.05);
            });
        });
    }


    /* ====== 2. Matériaux =================================== */

    const std = (color, rough, metal, more) => new THREE.MeshStandardMaterial(
        Object.assign({ color, roughness: rough, metalness: metal, dithering: true }, more));
    const mat = {
        black: std(0x15181c, 0.55, 0.1),
        ic: std(0x16181b, 0.42, 0.05),
        rubber: std(0x131416, 0.86, 0),
        yellow: std(0xf09a00, 0.4, 0),
        steel: std(0xb9c1c8, 0.26, 1),
        alu: std(0xa4acb4, 0.42, 1),
        darkMetal: std(0x3b434c, 0.38, 0.9),
        brass: std(0xd2a03c, 0.28, 1),
        gold: std(0xe5b94f, 0.3, 1),
        copper: std(0xd97a3e, 0.27, 1),
        solder: std(0xd4d9dd, 0.24, 1),
        white: std(0xe9edf0, 0.42, 0),
        red: std(0xc4161c, 0.42, 0.05),
        wireRed: std(0xc3191d, 0.42, 0),
        wireBlack: std(0x17191c, 0.45, 0),
        wireOrange: std(0xd85a08, 0.45, 0),
        wireBrown: std(0x6d4024, 0.5, 0),
        ceramic: std(0xb08a62, 0.5, 0.05),
        lens: new THREE.MeshPhysicalMaterial({ color: 0x05070c, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }),
        concrete: std(0xffffff, 0.92, 0)
    };
    const concrete = concreteTexture();
    mat.concrete.map = concrete;
    mat.concrete.bumpMap = concrete;
    mat.concrete.bumpScale = 1.4;

    const glowMat = (color, opacity) => new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    });


    /* ====== 3. Briques de modélisation ===================== */

    function add(parent, geo, material, x, y, z, rx, ry, rz) {
        const m = new THREE.Mesh(geo, material);
        m.position.set(x || 0, y || 0, z || 0);
        m.rotation.set(rx || 0, ry || 0, rz || 0);
        m.castShadow = m.receiveShadow = true;
        parent.add(m);
        return m;
    }
    const box = (w, h, d, r) => r === 0
        ? new THREE.BoxGeometry(w, h, d)
        : new THREE.RoundedBoxGeometry(w, h, d, 2, Math.min(r || 0.03, w / 2.01, h / 2.01, d / 2.01));
    const cyl = (r1, r2, h, n) => new THREE.CylinderGeometry(r1, r2, h, n || 28);
    const HALF = Math.PI / 2;

    // Fusionne les pièces fixes qui partagent un matériau : beaucoup moins d'appels GPU
    function bake(group) {
        group.updateMatrixWorld(true);
        const inverse = group.matrixWorld.clone().invert();
        const buckets = new Map(), gone = [];
        (function walk(node) {
            node.children.forEach((child) => {
                if (child.userData.dyn) return;
                if (child.isMesh && !child.isInstancedMesh && !child.material.transparent) {
                    let g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
                    Object.keys(g.attributes).forEach((k) => {
                        if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
                    });
                    g.applyMatrix4(inverse.clone().multiply(child.matrixWorld));
                    if (!buckets.has(child.material)) buckets.set(child.material, []);
                    buckets.get(child.material).push(g);
                    gone.push(child);
                }
                walk(child);
            });
        })(group);
        gone.forEach((m) => { if (!m.children.length) m.removeFromParent(); });
        buckets.forEach((list, material) => add(group, THREE.mergeGeometries(list), material));
        return group;
    }

    function wire(parent, points, radius, material) {
        const curve = new THREE.CatmullRomCurve3(points);
        return add(parent, new THREE.TubeGeometry(curve, points.length * 12, radius, 10), material);
    }

    function glow(parent, x, y, z, size, color, opacity) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
            map: radialTexture, color, transparent: true, opacity: opacity === undefined ? 1 : opacity,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }));
        s.position.set(x, y, z);
        s.scale.set(size, size, 1);
        s.userData.dyn = true;
        parent.add(s);
        return s;
    }

    function led(parent, x, y, z, color, size) {
        const s = size || 0.05;
        const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
        const body = add(parent, box(s * 1.7, s, s, 0.01), m, x, y, z);
        body.userData.dyn = true;
        body.castShadow = false;
        const halo = glow(parent, x, y + s * 0.5, z, s * 9, color, 0.9);
        const c = new THREE.Color(color);
        return {
            set(level, hex) {
                if (hex !== undefined) c.set(hex);
                m.color.copy(c).multiplyScalar(0.1 + level * 1.1);
                halo.material.color.copy(c);
                halo.material.opacity = level * 0.9;
            }
        };
    }

    // Trait lumineux : cœur net et halo large
    function glowTube(parent, curve, radius, segments) {
        const core = add(parent, new THREE.TubeGeometry(curve, segments || 40, radius, 8),
            new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }));
        const halo = add(parent, new THREE.TubeGeometry(curve, segments || 40, radius * 3, 8), glowMat(CYAN, 0.16));
        const wide = add(parent, new THREE.TubeGeometry(curve, segments || 40, radius * 6.5, 8), glowMat(CYAN, 0.06));
        [core, halo, wide].forEach((m) => { m.castShadow = m.receiveShadow = false; m.userData.dyn = true; });
        return { core, halo, wide };
    }

    function screw(parent, x, y, z, r, material) {
        add(parent, cyl(r, r, r * 0.7, 20), material || mat.steel, x, y, z);
        add(parent, cyl(r * 0.5, r * 0.5, r * 0.1, 6), mat.black, x, y + r * 0.33, z);
    }

    function chip(parent, x, y, z, w, d, text, pins) {
        add(parent, box(w, 0.09, d, 0.015), mat.ic, x, y + 0.06, z);
        if (text) {
            const top = add(parent, new THREE.PlaneGeometry(w * 0.86, d * 0.86),
                std(0xffffff, 0.45, 0, { map: label(text, 256, Math.round(256 * d / w), { size: 52, bg: '#17191c', color: '#cfd6da' }) }),
                x, y + 0.107, z, -HALF);
            top.castShadow = false;
        }
        const n = pins || 0;
        for (let i = 0; i < n; i++) {
            const k = (i + 0.5) / n - 0.5;
            [-1, 1].forEach((s) => {
                add(parent, box(w / n * 0.42, 0.03, 0.07, 0), mat.solder, x + k * w * 0.92, y + 0.02, z + s * (d / 2 + 0.03));
                add(parent, box(0.07, 0.03, d / n * 0.42, 0), mat.solder, x + s * (w / 2 + 0.03), y + 0.02, z + k * d * 0.92);
            });
        }
    }

    function header(parent, x, y, z, n, rows, alongZ) {
        const p = 0.085, g = new THREE.Group();
        g.position.set(x, y, z);
        if (alongZ) g.rotation.y = HALF;
        add(g, box(n * p, 0.11, rows * p, 0.008), mat.black, 0, 0.055, 0);
        for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
            add(g, box(0.026, 0.14, 0.026, 0), mat.gold, (i - (n - 1) / 2) * p, 0.16, (r - (rows - 1) / 2) * p);
        }
        parent.add(g);
        return g;
    }

    function smd(parent, x, y, z, kind, s, rot) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.y = rot || 0;
        const k = s || 1;
        add(g, box(0.1 * k, 0.05 * k, 0.07 * k, 0.006), kind === 'c' ? mat.ceramic : mat.ic, 0, 0.026 * k, 0);
        [-1, 1].forEach((d) => add(g, box(0.035 * k, 0.056 * k, 0.076 * k, 0.006), mat.solder, d * 0.056 * k, 0.027 * k, 0));
        parent.add(g);
    }

    function electrolytic(parent, x, y, z, r, h) {
        add(parent, cyl(r, r, h, 28), mat.black, x, y + h / 2, z);
        add(parent, cyl(r * 0.92, r * 0.92, 0.012, 28), mat.steel, x, y + h + 0.004, z);
    }


    /* ====== 4. Décor commun ================================ */

    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const fadeMap = canvasTexture(256, 256, (g) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, 256, 256);
        const k = g.createRadialGradient(128, 128, 30, 128, 128, 126);
        k.addColorStop(0, '#fff');
        k.addColorStop(0.55, '#aaa');
        k.addColorStop(1, '#000');
        g.fillStyle = k;
        g.fillRect(0, 0, 256, 256);
    }, false);

    const shadowMap = canvasTexture(128, 128, (g) => {
        const k = g.createRadialGradient(64, 64, 8, 64, 64, 63);
        k.addColorStop(0, '#fff'); k.addColorStop(0.5, '#999'); k.addColorStop(1, '#000');
        g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    }, false);

    function stage(opt) {
        const o = Object.assign({ seed: 5, key: [-4, 9, 6], keyPower: 2.6, rim: 1.6, env: 0.5, shadow: 5, fixedShadow: false }, opt);
        const scene = new THREE.Scene();
        scene.background = backdropTexture(o.seed);
        scene.environment = environment;
        scene.environmentIntensity = o.env;
        const key = new THREE.DirectionalLight(0xfff4e6, o.keyPower);
        key.position.set(o.key[0], o.key[1], o.key[2]);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.radius = 5;
        key.shadow.bias = -0.0006;
        key.shadow.normalBias = 0.02;
        Object.assign(key.shadow.camera, { left: -o.shadow, right: o.shadow, top: o.shadow, bottom: -o.shadow, near: 1, far: 30 });
        if (o.fixedShadow) { key.shadow.autoUpdate = false; key.shadow.needsUpdate = true; }
        scene.add(key, key.target);
        const rim = new THREE.DirectionalLight(0x4cc9ff, o.rim);
        rim.position.set(5, 4, -7);
        scene.add(rim);
        return { scene, key };
    }

    function floor(scene, size, opt) {
        const o = Object.assign({ tile: 1.5, color: '#14191f', line: '#070a0d', rough: 0.55, y: 0 }, opt);
        const map = canvasTexture(256, 256, (g) => {
            const r = rng(9);
            g.fillStyle = o.color;
            g.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 2600; i++) {
                g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`;
                g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3);
            }
            if (o.line) {
                g.strokeStyle = o.line;
                g.lineWidth = 5;
                g.strokeRect(0, 0, 256, 256);
                g.strokeStyle = 'rgba(140,175,205,.16)';
                g.lineWidth = 1.5;
                g.strokeRect(4, 4, 248, 248);
            }
        });
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(size / o.tile, size / o.tile);
        const f = add(scene, new THREE.PlaneGeometry(size, size),
            std(0xffffff, Math.min(1, o.rough + 0.32), 0, { map, alphaMap: fadeMap, transparent: true }), 0, o.y, 0, -HALF);
        f.castShadow = false;
        f.userData.map = map;
        return f;
    }

    // Ombre douce sous les objets posés
    function contact(parent, x, y, z, w, d, k) {
        const m = add(parent, new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
            map: null, alphaMap: shadowMap, color: 0x000000, transparent: true, opacity: k || 0.75, depthWrite: false
        }), x, y, z, -HALF);
        m.castShadow = m.receiveShadow = false;
        m.userData.dyn = true;
        return m;
    }

    function camera(px, py, pz, tx, ty, tz) {
        const c = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
        c.position.set(px, py, pz);
        c.userData.target = V(tx, ty, tz);
        c.lookAt(c.userData.target);
        return c;
    }


    /* ====== 5. Robots ====================================== */

    function makeWheel(r, w, hubMat) {
        const g = new THREE.Group();
        g.userData.dyn = true;
        const h = w / 2;
        const profile = [[r * 0.66, -h], [r * 0.9, -h], [r * 0.985, -h * 0.72], [r, -h * 0.4], [r, h * 0.4],
            [r * 0.985, h * 0.72], [r * 0.9, h], [r * 0.66, h]].map((p) => new THREE.Vector2(p[0], p[1]));
        add(g, new THREE.LatheGeometry(profile, 48), mat.rubber, 0, 0, 0, HALF);
        // Sculptures du pneu
        for (let i = 0; i < 30; i++) {
            const a = i / 30 * Math.PI * 2;
            [-1, 0, 1].forEach((k) => {
                const aa = a + (k ? 0.1 : 0);
                const b = add(g, box(r * 0.13, r * 0.07, w * 0.27, 0.012), mat.rubber,
                    Math.cos(aa) * r * 1.005, Math.sin(aa) * r * 1.005, k * w * 0.32);
                b.rotation.z = aa - HALF;
                b.rotation.order = 'ZYX';
                b.rotation.y = k * 0.3;
            });
        }
        // Jante ajourée
        const s = new THREE.Shape();
        s.absarc(0, 0, r * 0.67, 0, Math.PI * 2);
        for (let i = 0; i < 6; i++) {
            const a0 = i * Math.PI / 3 + 0.17, a1 = (i + 1) * Math.PI / 3 - 0.17;
            const hole = new THREE.Path();
            hole.absarc(0, 0, r * 0.54, a0, a1, false);
            hole.absarc(0, 0, r * 0.25, a1 - 0.12, a0 + 0.12, true);
            s.holes.push(hole);
        }
        const rim = new THREE.ExtrudeGeometry(s, { depth: w * 0.34, bevelEnabled: true, bevelSize: r * 0.02, bevelThickness: r * 0.025, bevelSegments: 2, curveSegments: 14 });
        add(g, rim, hubMat, 0, 0, h * 0.42 - w * 0.17);
        const ring = [[r * 0.6, -h * 0.96], [r * 0.69, -h * 1.02], [r * 0.69, h * 1.02], [r * 0.6, h * 0.96], [r * 0.6, -h * 0.96]]
            .map((p) => new THREE.Vector2(p[0], p[1]));
        add(g, new THREE.LatheGeometry(ring, 40), hubMat, 0, 0, 0, HALF);
        add(g, cyl(r * 0.19, r * 0.23, w * 0.95, 24), hubMat, 0, 0, 0.02, HALF);
        add(g, cyl(r * 0.08, r * 0.08, w * 1.04, 16), mat.steel, 0, 0, 0.02, HALF);
        add(g, cyl(r * 0.62, r * 0.62, 0.02, 32), mat.black, 0, 0, -h * 0.25, HALF);
        return bake(g);
    }

    function ultrasonic(parent, x, y, z, s) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.scale.setScalar(s);
        const pcb = std(0xffffff, 0.5, 0.05, { map: pcbTexture('#101c2c', '#1d3350', 31, 256, 128) });
        add(g, box(0.06, 0.56, 1.24, 0.02), pcb, 0, 0, 0);
        [-0.33, 0.33].forEach((k) => {
            add(g, cyl(0.235, 0.235, 0.34, 40), mat.steel, 0.2, 0, k, 0, 0, HALF);
            add(g, new THREE.TorusGeometry(0.215, 0.028, 12, 40), mat.steel, 0.37, 0, k, 0, HALF);
            add(g, cyl(0.19, 0.19, 0.02, 32), mat.black, 0.362, 0, k, 0, 0, HALF);
            // Grille du transducteur
            for (let i = 1; i < 4; i++) add(g, new THREE.TorusGeometry(i * 0.052, 0.008, 6, 28), mat.darkMetal, 0.376, 0, k, 0, HALF);
            for (let i = 0; i < 3; i++) add(g, box(0.008, 0.36, 0.01, 0), mat.darkMetal, 0.376, 0, k, i * Math.PI / 3);
        });
        add(g, box(0.07, 0.09, 0.2, 0.02), mat.steel, 0.05, 0.2, 0);
        [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => add(g, cyl(0.03, 0.03, 0.075, 12), mat.brass, 0, c[0] * 0.23, c[1] * 0.57, 0, 0, HALF));
        parent.add(g);
    }

    function plate(parent, l, w, y, material) {
        const s = new THREE.Shape();
        const a = l / 2, b = w / 2, c = 0.22;
        s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.lineTo(a, -b + c); s.lineTo(a, b - c);
        s.lineTo(a - c, b); s.lineTo(-a + c, b); s.lineTo(-a, b - c); s.lineTo(-a, -b + c); s.closePath();
        [[-0.55, 0.36], [0.45, 0.36], [-0.55, -0.36], [0.45, -0.36], [-0.05, 0]].forEach((p) => {
            const hole = new THREE.Path();
            const hw = 0.17, hh = 0.045;
            hole.moveTo(p[0] - hw, p[1] - hh); hole.lineTo(p[0] - hw, p[1] + hh);
            hole.lineTo(p[0] + hw, p[1] + hh); hole.lineTo(p[0] + hw, p[1] - hh); hole.closePath();
            s.holes.push(hole);
        });
        add(parent, new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }),
            material, 0, y, 0, HALF);
    }

    function raspberry(parent, y) {
        const g = new THREE.Group();
        g.position.set(-0.12, y, 0);
        const pcb = std(0xffffff, 0.42, 0.05, {
            map: pcbTexture('#12602f', '#1f8747', 11, 512, 340, (c, w, h) => {
                c.strokeStyle = 'rgba(235,245,238,.75)'; c.lineWidth = 2;
                c.strokeRect(170, 120, 96, 96); c.strokeRect(300, 40, 60, 34);
                c.fillStyle = 'rgba(235,245,238,.85)'; c.font = '600 20px Arial';
                c.fillText('Raspberry Pi', 24, h - 26);
            })
        });
        add(g, box(1.62, 0.05, 1.08, 0.02), pcb, 0, 0, 0);
        chip(g, -0.05, 0.02, -0.02, 0.33, 0.33, 'SoC');
        add(g, box(0.31, 0.05, 0.31, 0.02), mat.alu, -0.05, 0.12, -0.02);
        chip(g, 0.33, 0.02, 0.02, 0.24, 0.3, 'RAM');
        chip(g, -0.42, 0.02, 0.18, 0.18, 0.18, '', 6);
        header(g, 0.06, 0.02, -0.46, 15, 2);
        // USB et Ethernet, à l'arrière
        [[-0.7, 0.32, 0.27, 0.3], [-0.7, -0.03, 0.27, 0.3]].forEach((u) => {
            add(g, box(0.36, u[2], u[3], 0.02), mat.steel, u[0], 0.15, u[1]);
            add(g, box(0.02, 0.07, 0.23, 0), mat.black, -0.884, 0.2, u[1]);
            add(g, box(0.02, 0.07, 0.23, 0), mat.black, -0.884, 0.1, u[1]);
        });
        add(g, box(0.4, 0.25, 0.29, 0.02), mat.alu, -0.69, 0.14, -0.36);
        // Alimentation, HDMI, jack
        add(g, box(0.17, 0.06, 0.12, 0.02), mat.steel, 0.62, 0.05, 0.5);
        add(g, box(0.15, 0.06, 0.12, 0.015), mat.steel, 0.36, 0.05, 0.5);
        add(g, box(0.15, 0.06, 0.12, 0.015), mat.steel, 0.14, 0.05, 0.5);
        add(g, cyl(0.055, 0.055, 0.2, 16), mat.black, -0.2, 0.08, 0.5, HALF);
        add(g, box(0.05, 0.12, 0.38, 0.01), mat.black, 0.6, 0.08, 0.08);
        for (let i = 0; i < 16; i++) smd(g, -0.3 + (i % 8) * 0.12, 0.025, i < 8 ? 0.34 : -0.27, i % 3 ? 'c' : 'r', 0.55);
        parent.add(g);
        return g;
    }

    function buildRobot(kind) {
        const pi = kind === 'ros2';
        const root = new THREE.Group(), body = new THREE.Group(), wheels = [];
        const plateMat = pi ? std(0x1b1f25, 0.36, 0.55) : std(0xc2181d, 0.34, 0.25);
        const r = 0.6;
        plate(body, 2.5, 1.18, 0.66, plateMat);
        plate(body, 2.3, 1.08, 1.12, plateMat);
        // Moteurs réducteurs
        [[-0.78, 1], [0.78, 1], [-0.78, -1], [0.78, -1]].forEach((p) => {
            add(body, box(0.62, 0.3, 0.26, 0.05), mat.yellow, p[0] * 0.84, 0.5, p[1] * 0.42);
            add(body, cyl(0.12, 0.12, 0.3, 20), mat.steel, p[0] * 0.84 - Math.sign(p[0]) * 0.42, 0.5, p[1] * 0.42, 0, 0, HALF);
            const w = makeWheel(r, 0.46, mat.yellow);
            w.position.set(p[0], r, p[1] * 0.9);
            if (p[1] < 0) w.rotation.y = Math.PI;
            w.userData.side = p[1];
            wheels.push(w);
            root.add(w);
        });
        [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach((p) => {
            add(body, cyl(0.045, 0.045, 0.42, 6), mat.brass, p[0] * 0.92, 0.89, p[1] * 0.4);
            screw(body, p[0] * 0.92, 1.14, p[1] * 0.4, 0.06);
        });
        // Carte de commande entre les deux plateaux
        add(body, box(1.0, 0.05, 0.78, 0.02), std(0xffffff, 0.5, 0.05, { map: pcbTexture('#0c2138', '#1b4266', 8, 256, 200) }), 0.05, 0.78, 0);
        chip(body, 0.1, 0.8, 0.12, 0.26, 0.26, '', 8);
        for (let i = 0; i < 3; i++) electrolytic(body, -0.3 + i * 0.14, 0.8, 0.28, 0.05, 0.16);
        add(body, box(0.3, 0.12, 0.12, 0.01), std(0x1c7f4a, 0.5, 0), 0.4, 0.86, 0.32);

        ultrasonic(body, 1.24, 0.92, 0, pi ? 0.82 : 0.86);
        const lamp = led(body, 0.86, 1.2, 0.42, 0x4dff5a, 0.055);

        let head = null, cone = null;
        if (pi) {
            [[-0.8, 0.44], [0.58, 0.44], [-0.8, -0.44], [0.58, -0.44]].forEach((p) =>
                add(body, cyl(0.038, 0.038, 0.28, 6), mat.brass, p[0], 1.27, p[1]));
            const board = raspberry(body, 1.42);
            [[-0.72, 0.46], [0.72, 0.46], [-0.72, -0.46], [0.72, -0.46]].forEach((p) => screw(board, p[0], 0.04, p[1], 0.035, mat.brass));
            // Batterie arrière et câbles
            add(body, box(0.62, 0.34, 0.9, 0.06), mat.black, -0.78, 0.9, 0);
            wire(body, [V(-0.95, 1.0, 0.3), V(-1.55, 1.25, 0.42), V(-1.5, 1.85, 0.3), V(-0.95, 1.98, 0.02), V(-0.45, 1.62, -0.38)], 0.034, mat.wireRed);
            wire(body, [V(-0.95, 1.0, 0.18), V(-1.42, 1.2, 0.28), V(-1.4, 1.74, 0.16), V(-0.9, 1.86, -0.1), V(-0.35, 1.6, -0.4)], 0.034, mat.wireBlack);
            wire(body, [V(-0.95, 1.0, 0.36), V(-1.35, 1.12, 0.6), V(-1.32, 1.56, 0.56), V(-0.9, 1.56, 0.5)], 0.03, mat.wireRed);
            // Mât et caméra orientable
            add(body, box(0.22, 0.05, 0.3, 0.02), mat.darkMetal, 0.8, 1.16, 0);
            add(body, box(0.12, 0.95, 0.16, 0.03), mat.black, 0.78, 1.62, 0);
            add(body, cyl(0.11, 0.11, 0.08, 24), mat.darkMetal, 0.78, 2.12, 0);
            head = new THREE.Group();
            head.position.set(0.78, 2.42, 0);
            head.userData.dyn = true;
            const shell = std(0x1a1d21, 0.34, 0.45);
            add(head, box(0.34, 0.54, 0.54, 0.05), shell, 0, 0, 0);
            add(head, box(0.05, 0.46, 0.46, 0.03), std(0x24282d, 0.3, 0.7), 0.18, 0, 0);
            add(head, cyl(0.2, 0.215, 0.12, 40), shell, 0.24, 0, 0, 0, 0, HALF);
            add(head, new THREE.TorusGeometry(0.185, 0.02, 12, 40), mat.darkMetal, 0.305, 0, 0, 0, HALF);
            add(head, new THREE.SphereGeometry(0.17, 32, 20, 0, Math.PI * 2, 0, 1.1), mat.lens, 0.2, 0, 0, 0, 0, -HALF);
            [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => add(head, cyl(0.026, 0.026, 0.03, 12), mat.steel, 0.205, c[0] * 0.18, c[1] * 0.18, 0, 0, HALF));
            for (let i = 0; i < 5; i++) add(head, box(0.02, 0.012, 0.36, 0), mat.black, -0.17, -0.16 + i * 0.08, 0);
            wire(head, [V(-0.17, -0.1, 0), V(-0.42, -0.3, 0.08), V(-0.45, -0.75, 0.1), V(-0.3, -0.95, 0.05)], 0.028, mat.wireBlack);
            bake(head);
            body.add(head);
            cone = makeCone();
            head.add(cone);
        } else {
            // Module Wi-Fi, circuits et antenne
            add(body, box(1.25, 0.05, 0.86, 0.02), std(0xffffff, 0.45, 0.05, { map: pcbTexture('#14181d', '#2c353e', 21, 300, 220) }), -0.05, 1.4, 0);
            [[-0.6, 0.36], [0.5, 0.36], [-0.6, -0.36], [0.5, -0.36]].forEach((p) => {
                add(body, cyl(0.038, 0.038, 0.26, 6), mat.brass, p[0], 1.26, p[1]);
                screw(body, p[0], 1.44, p[1], 0.04, mat.brass);
            });
            add(body, box(0.6, 0.09, 0.44, 0.02), mat.alu, 0.02, 1.47, 0);
            const t = add(body, new THREE.PlaneGeometry(0.5, 0.34), std(0xffffff, 0.35, 0.7, { map: label('Wi-Fi', 256, 170, { size: 66, bg: '#a9b1b8', color: '#2a3036' }) }), 0.02, 1.517, 0, -HALF);
            t.castShadow = false;
            header(body, -0.05, 1.42, 0.38, 12, 1);
            header(body, -0.05, 1.42, -0.38, 12, 1);
            for (let i = 0; i < 4; i++) electrolytic(body, -0.52, 1.42, -0.2 + i * 0.13, 0.05, 0.14);
            chip(body, 0.45, 1.42, 0.1, 0.18, 0.18, '', 6);
            add(body, cyl(0.055, 0.07, 0.16, 20), mat.brass, -0.82, 1.24, -0.32);
            add(body, cyl(0.05, 0.062, 1.35, 20), mat.black, -0.82, 1.98, -0.32);
            add(body, new THREE.SphereGeometry(0.05, 16, 10), mat.black, -0.82, 2.655, -0.32);
            wire(body, [V(-0.5, 1.44, 0.3), V(-0.95, 1.6, 0.5), V(-1.05, 1.2, 0.5), V(-0.8, 0.85, 0.3)], 0.028, mat.wireRed);
            wire(body, [V(-0.5, 1.44, 0.2), V(-0.9, 1.52, 0.36), V(-1.0, 1.16, 0.38), V(-0.75, 0.85, 0.2)], 0.028, mat.wireBlack);
        }
        bake(body);
        root.add(body);
        contact(root, 0, 0.012, 0, 4.0, 3.5, 0.85);
        return {
            root, body, head, cone, lamp, wheels,
            // Rotation différentielle des roues : v en unités/s, w en rad/s
            roll(v, w, dt) {
                wheels.forEach((k) => {
                    const speed = (v + w * k.userData.side * 0.9) / r;
                    k.rotation.z -= speed * dt * (k.userData.side < 0 ? -1 : 1);
                });
            }
        };
    }

    // Faisceau de détection : secteur quadrillé translucide
    function makeCone() {
        const g = new THREE.Group();
        g.userData.dyn = true;
        const half = 0.42, len = 2.5;
        const sector = new THREE.Shape();
        sector.moveTo(0, 0);
        sector.absarc(0, 0, len, -half, half);
        const fill = add(g, new THREE.ShapeGeometry(sector, 24), new THREE.MeshBasicMaterial({
            color: CYAN, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, toneMapped: false
        }));
        const lines = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
        const w = 0.012;
        for (let i = 1; i <= 6; i++) add(g, new THREE.RingGeometry(len * i / 6 - w, len * i / 6, 30, 1, -half, half * 2), lines);
        for (let i = 0; i <= 6; i++) {
            const a = -half + i * half / 3;
            add(g, new THREE.PlaneGeometry(len, w), lines, Math.cos(a) * len / 2, Math.sin(a) * len / 2, 0, 0, 0, a);
        }
        const sweep = add(g, new THREE.RingGeometry(len - 0.05, len + 0.02, 30, 1, -half, half * 2), glowMat(CYAN, 0.8));
        g.children.forEach((m) => { m.castShadow = m.receiveShadow = false; });
        g.position.set(0.32, 0, 0);
        g.rotation.set(-0.62, 0, 0);
        g.userData.animate = (t, found) => {
            const k = (t * 0.55) % 1;
            sweep.scale.setScalar(0.1 + k * 0.9);
            sweep.material.opacity = 0.85 * (1 - k);
            fill.material.opacity = found ? 0.34 : 0.22;
        };
        return g;
    }

    function dashes(scene, max) {
        const s = new THREE.Shape();
        const l = 0.115, w = 0.042;
        s.absarc(l, 0, w, -HALF, HALF); s.absarc(-l, 0, w, HALF, HALF * 3);
        const core = new THREE.InstancedMesh(new THREE.ShapeGeometry(s, 5).rotateX(-HALF), new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }), max);
        const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.72, 0.46).rotateX(-HALF), new THREE.MeshBasicMaterial({
            color: CYAN, map: radialTexture, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
        }), max);
        core.frustumCulled = halo.frustumCulled = false;
        scene.add(halo, core);
        const o = new THREE.Object3D();
        return (list) => {
            for (let i = 0; i < max; i++) {
                const p = list[i];
                if (p) {
                    o.position.set(p.x, 0.015, p.z);
                    o.rotation.y = -Math.atan2(p.dz, p.dx);
                    o.scale.setScalar(Math.max(0.001, p.s));
                } else o.scale.setScalar(0.0001);
                o.updateMatrix();
                core.setMatrixAt(i, o.matrix);
                halo.setMatrixAt(i, o.matrix);
            }
            core.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
        };
    }

    const bracketTexture = canvasTexture(256, 256, (g) => {
        g.strokeStyle = '#fff';
        g.lineWidth = 9;
        g.lineCap = 'round';
        const a = 14, b = 66, e = 242;
        [[a, b, a, a, b, a], [e - b + a, a, e, a, e, b], [e, e - b + a, e, e, e - b + a, e], [b, e, a, e, a, e - b + a]].forEach((p) => {
            g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.stroke();
        });
    });


    /* ====== 6. Scène : robot mobile ROS2 =================== */

    function ros2() {
        const st = stage({ seed: 5, key: [-3.5, 9, 5], shadow: 6.5, keyPower: 2.7 });
        const scene = st.scene;
        const ground = floor(scene, 34, { tile: 1.5 });
        const cam = camera(0, 0, 0, 0, 0, 0);
        const offset = V(-0.6, 3.75, 9.2);
        const robot = buildRobot('ros2');
        scene.add(robot.root);

        const blocks = [[5.0, -3.2, 1.05], [5.3, 0.7, 1.0], [2.5, 4.55, 1.0], [-5.9, 0.4, 1.05], [-1.4, -5.4, 1.1], [-3.0, 4.9, 1.0]].map((b, i) => {
            const m = add(scene, box(b[2], b[2], b[2], 0.035), mat.concrete, b[0], b[2] / 2, b[1], 0, 0.35 + i * 1.3);
            return { x: b[0], z: b[1], r: b[2] * 0.62, m };
        });
        const bracket = new THREE.Sprite(new THREE.SpriteMaterial({ map: bracketTexture, color: CYAN, transparent: true, depthTest: false, toneMapped: false }));
        bracket.scale.setScalar(1.6);
        scene.add(bracket);

        // Ronde automatique : boucle que le robot suit par poursuite
        const loop = (a) => ({ x: 2.75 * Math.cos(a) + 0.3 * Math.cos(3 * a), z: 2.35 * Math.sin(a) + 0.28 * Math.sin(2 * a) });
        const startAngle = -1.12;
        const p0 = loop(startAngle);
        const s = { x: p0.x, z: p0.z, h: 0.62, v: 0, w: 0, mode: 'auto', a: startAngle, found: null, travel: 0, hit: 0 };
        const input = { up: false, down: false, left: false, right: false };
        const setDashes = dashes(scene, 40);
        let trail = [];
        const RADIUS = 1.05;

        function place(dt) {
            robot.root.position.set(s.x, 0, s.z);
            robot.root.rotation.y = -s.h;
            const look = V(s.x * 0.86 + 1.05, 0.72, s.z * 0.86 + 0.78);
            const cur = cam.userData.target;
            if (dt) { cur.x = damp(cur.x, look.x, 2.2, dt); cur.z = damp(cur.z, look.z, 2.2, dt); cur.y = look.y; } else cur.copy(look);
            cam.position.copy(cur).add(offset);
            cam.lookAt(cur);
            st.key.position.set(s.x - 3.5, 9, s.z + 5);
            st.key.target.position.set(s.x, 0, s.z);
            ground.position.set(cur.x, 0, cur.z);
            ground.userData.map.offset.set(cur.x / 1.5 % 1, -cur.z / 1.5 % 1);
        }

        function drawPath(t) {
            const list = [];
            if (s.mode === 'auto') {
                const a0 = s.a + 0.66, step = 0.135;
                const shift = (t * 0.35) % 1;
                for (let i = 0; i < 26; i++) {
                    const a = a0 + (i + shift) * step;
                    const p = loop(a), q = loop(a + 0.02);
                    const edge = Math.min(1, (i + shift) / 2.5, (26 - i - shift) / 5);
                    list.push({ x: p.x, z: p.z, dx: q.x - p.x, dz: q.z - p.z, s: edge });
                }
            } else {
                trail.forEach((p, i) => list.push({ x: p.x, z: p.z, dx: p.dx, dz: p.dz, s: Math.min(1, (i + 1) / 8) }));
            }
            setDashes(list);
        }

        function update(dt, t) {
            let gas = 0, turn = 0;
            if (s.mode === 'manual') {
                gas = (input.up ? 1 : 0) - (input.down ? 0.75 : 0);
                turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
            } else if (dt) {
                // Point visé un peu plus loin sur la boucle
                for (let i = 0; i < 30; i++) {
                    const p = loop(s.a + 0.42);
                    if (Math.hypot(p.x - s.x, p.z - s.z) > 0.95) break;
                    s.a += 0.02;
                }
                const p = loop(s.a + 0.42);
                let e = Math.atan2(p.z - s.z, p.x - s.x) - s.h;
                e = Math.atan2(Math.sin(e), Math.cos(e));
                turn = clamp(e * 1.6, -1, 1);
                gas = 0.42 * Math.max(0.15, Math.cos(clamp(e, -1.5, 1.5)));
            }
            s.v = damp(s.v, gas * 1.9, 4.5, dt);
            s.w = damp(s.w, turn * 1.75, 7, dt);
            s.h += s.w * dt;
            s.x += Math.cos(s.h) * s.v * dt;
            s.z += Math.sin(s.h) * s.v * dt;
            // Contact avec un bloc : le robot est repoussé et glisse le long
            s.hit = Math.max(0, s.hit - dt);
            blocks.forEach((b) => {
                const dx = s.x - b.x, dz = s.z - b.z, d = Math.hypot(dx, dz) || 1, min = RADIUS + b.r;
                if (d < min) { s.x = b.x + dx / d * min; s.z = b.z + dz / d * min; s.v *= 0.86; s.hit = 0.3; }
            });
            const far = Math.hypot(s.x, s.z);
            if (far > 7) { s.x *= 7 / far; s.z *= 7 / far; }

            const pan = -0.42 + Math.sin(t * 0.7) * 0.3;
            robot.head.rotation.y = -pan;
            // Bloc le plus proche dans le faisceau
            const dir = s.h + pan;
            let best = null, bd = 4.6;
            blocks.forEach((b) => {
                const dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz);
                let e = Math.atan2(dz, dx) - dir;
                e = Math.atan2(Math.sin(e), Math.cos(e));
                if (d < bd && Math.abs(e) < 0.42 + 0.5 / d) { bd = d; best = b; }
            });
            s.found = best;
            bracket.material.opacity = damp(bracket.material.opacity, best ? 0.95 : 0, 8, dt || 1);
            if (best) bracket.position.set(best.x, 0.5, best.z);
            robot.cone.userData.animate(t, !!best);
            robot.lamp.set(s.hit > 0 ? 1 : 0.55 + 0.45 * Math.sin(t * 5), s.hit > 0 ? 0xff3b30 : 0x4dff5a);
            robot.roll(s.v, s.w, dt);
            robot.body.position.y = Math.sin(t * 21) * 0.004 * Math.min(1, Math.abs(s.v));
            robot.body.rotation.z = damp(robot.body.rotation.z, (gas * 1.9 - s.v) * 0.018, 8, dt || 1);

            const last = trail[trail.length - 1];
            if (s.mode === 'manual' && (!last || Math.hypot(last.x - s.x, last.z - s.z) > 0.38)) {
                trail.push({ x: s.x, z: s.z, dx: Math.cos(s.h), dz: Math.sin(s.h) });
                if (trail.length > 36) trail.shift();
            }
            drawPath(t);
            place(dt);
        }
        cam.userData.target = V(0, 0, 0);
        place(0);
        return {
            scene, camera: cam, fit: { w: 6.7, h: 4.6 }, update,
            setManual(on) {
                s.mode = on ? 'manual' : 'auto';
                trail = [];
                if (!on) {
                    let bestA = 0, d0 = 1e9;
                    for (let a = 0; a < 6.28; a += 0.05) {
                        const p = loop(a), d = Math.hypot(p.x - s.x, p.z - s.z);
                        if (d < d0) { d0 = d; bestA = a; }
                    }
                    s.a = bestA;
                }
            },
            press(k, on) { input[k] = on; },
            state: () => ({ x: s.x, z: s.z, h: s.h, v: s.v, mode: s.mode, found: !!s.found })
        };
    }


    /* ====== 7. Scène : réseau CAN ========================== */

    function can() {
        const { scene } = stage({ seed: 12, key: [-3, 7, 7], shadow: 5, keyPower: 2.4, fixedShadow: true, rim: 2 });
        floor(scene, 26, { line: null, color: '#10161d', rough: 0.35, y: -1.55 });
        const cam = camera(0, 1.5, 11, 0, -0.18, 0);
        const X = [-2.75, 0, 2.75], BUS_Y = -1.28, BUS_Z = 1.15;
        const pcb = std(0xffffff, 0.42, 0.08, {
            map: pcbTexture('#0c1621', '#1c3850', 40, 400, 520, (g, w) => {
                g.fillStyle = 'rgba(225,235,240,.8)'; g.font = '600 20px Arial'; g.textAlign = 'center';
                g.fillText('NUCLEO-F103', w / 2, 92);
                g.strokeStyle = 'rgba(225,235,240,.5)'; g.lineWidth = 2; g.strokeRect(108, 140, 184, 184);
            })
        });
        const boards = X.map((x, i) => {
            const g = new THREE.Group();
            add(g, box(1.72, 0.1, 2.2, 0.03), pcb, 0, 0, 0);
            [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
                add(g, new THREE.TorusGeometry(0.075, 0.028, 10, 24), mat.gold, c[0] * 0.74, 0.055, c[1] * 0.97, HALF);
                add(g, cyl(0.055, 0.055, 0.105, 18), mat.black, c[0] * 0.74, 0, c[1] * 0.97);
            });
            chip(g, 0, 0.05, 0.02, 0.8, 0.8, 'STM32\nF103', 14);
            // Connecteur USB
            add(g, box(0.52, 0.2, 0.46, 0.06), mat.steel, 0, 0.14, -1.0);
            add(g, box(0.38, 0.09, 0.03, 0.03), mat.black, 0, 0.14, -1.235);
            header(g, -0.72, 0.05, 0, 17, 1, true);
            header(g, 0.72, 0.05, 0, 17, 1, true);
            chip(g, 0.36, 0.05, 0.76, 0.22, 0.16, '', 4);
            add(g, box(0.17, 0.07, 0.17, 0.015), mat.steel, -0.34, 0.09, -0.62);
            add(g, cyl(0.045, 0.045, 0.05, 16), mat.black, -0.34, 0.14, -0.62);
            add(g, box(0.24, 0.08, 0.1, 0.03), mat.steel, 0.38, 0.09, -0.6);
            for (let k = 0; k < 12; k++) smd(g, -0.42 + (k % 6) * 0.17, 0.05, k < 6 ? 0.6 : -0.46, k % 2 ? 'c' : 'r', 0.62, k % 3 ? 0 : HALF);
            const tx = led(g, -0.42, 0.1, 0.8, 0x4dff5a, 0.075), rx = led(g, -0.2, 0.1, 0.8, 0x4dff5a, 0.075);
            bake(g);
            g.position.set(x, 0.32, 0);
            g.rotation.x = 0.93;
            scene.add(g);
            const drop = glowTube(scene, new THREE.CatmullRomCurve3([V(x, -0.55, 0.95), V(x, -0.9, 1.1), V(x, BUS_Y, BUS_Z)]), 0.02);
            const node = add(scene, new THREE.SphereGeometry(0.09, 24, 16), new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }), x, BUS_Y, BUS_Z);
            node.castShadow = false;
            const halo = glow(scene, x, BUS_Y, BUS_Z, 0.8, CYAN, 0.7);
            return { g, tx, rx, node, halo, drop, txT: 0, rxT: 0, x };
        });
        glowTube(scene, new THREE.CatmullRomCurve3([V(-16, BUS_Y, BUS_Z), V(16, BUS_Y, BUS_Z)]), 0.022, 2);

        // Paquets lumineux : descente, bus, puis montée vers les récepteurs
        const packets = [];
        for (let i = 0; i < 2; i++) {
            const g = new THREE.Group();
            for (let k = 0; k < 4; k++) glow(g, 0, 0, 0, 0.62 - k * 0.11, k ? CYAN : 0xffffff, 0.95 - k * 0.2);
            g.visible = false;
            scene.add(g);
            packets.push({ g, path: null, d: 0 });
        }
        function path(a, b) {
            return [V(boards[a].x, -0.55, 0.95), V(boards[a].x, BUS_Y, BUS_Z), V(boards[b].x, BUS_Y, BUS_Z), V(boards[b].x, -0.55, 0.95)];
        }
        function along(p, d, out) {
            for (let i = 0; i < p.length - 1; i++) {
                const l = p[i].distanceTo(p[i + 1]);
                if (d <= l) return out.lerpVectors(p[i], p[i + 1], Math.max(0, d) / l);
                d -= l;
            }
            return null;
        }
        const tmp = V(0, 0, 0);
        let onDone = null;
        function update(dt, t) {
            let live = false;
            packets.forEach((p) => {
                if (!p.path) return;
                p.d += dt * 5.2;
                if (!along(p.path, p.d - 0.45, tmp)) {
                    boards[p.to].rxT = 0.7;
                    p.path = null;
                    p.g.visible = false;
                    return;
                }
                live = true;
                p.g.children.forEach((s, k) => {
                    const q = along(p.path, p.d - k * 0.15, tmp);
                    s.visible = !!q;
                    if (q) s.position.copy(q);
                });
            });
            if (!live && onDone && boards.some((b) => b.rxT > 0)) { const f = onDone; onDone = null; f(); }
            boards.forEach((b) => {
                b.txT = Math.max(0, b.txT - dt);
                b.rxT = Math.max(0, b.rxT - dt);
                b.tx.set(b.txT > 0 ? (Math.sin(t * 45) > 0 ? 1 : 0.25) : 0.1, 0xffb020);
                b.rx.set(b.rxT > 0 ? (Math.sin(t * 38) > 0 ? 1 : 0.25) : 0.55, 0x4dff5a);
                b.halo.material.opacity = 0.55 + 0.2 * Math.sin(t * 2 + b.x) + (b.txT + b.rxT) * 0.6;
                b.g.position.y = damp(b.g.position.y, 0.32 + (b.txT > 0 ? 0.09 : 0), 9, dt);
            });
        }
        return {
            scene, camera: cam, fit: { w: 8.3, h: 4.1 }, update,
            send(from, done) {
                boards[from].txT = 0.9;
                onDone = done;
                [0, 1, 2].filter((k) => k !== from).forEach((to, i) => {
                    packets[i].path = path(from, to);
                    packets[i].to = to;
                    packets[i].d = 0;
                    packets[i].g.visible = true;
                });
            },
            anchors: { n0: V(X[0], 0.3, 0), n1: V(X[1], 0.3, 0), n2: V(X[2], 0.3, 0), bus: V(0, BUS_Y, BUS_Z) }
        };
    }


    /* ====== 8. Scène : actionneur AMF ====================== */

    function amf() {
        const { scene } = stage({ seed: 23, key: [-3, 8, 6], shadow: 5, keyPower: 2.9, env: 0.75, rim: 2.2 });
        floor(scene, 24, { line: null, color: '#12181f', rough: 0.4, y: -0.98 });
        const cam = camera(0.6, 2.3, 9.4, 0, -0.25, 0);
        const fixed = new THREE.Group();
        const brushed = canvasTexture(256, 256, (g) => {
            const r = rng(3);
            g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 256, 256);
            for (let i = 0; i < 700; i++) {
                g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.18})`;
                g.fillRect(0, r() * 256, 256, 0.6 + r() * 1.4);
            }
        }, false);
        const alu = std(0xaab2ba, 0.75, 1, { roughnessMap: brushed });
        // Rail en T
        add(fixed, box(9.4, 0.2, 1.5, 0.04), alu, 0, -0.86, 0);
        add(fixed, box(9.4, 0.12, 0.9, 0.03), alu, 0, -0.7, 0);
        [-0.28, 0.28].forEach((z) => add(fixed, box(9.4, 0.015, 0.07, 0), mat.black, 0, -0.638, z));
        for (let i = 0; i < 6; i++) screw(fixed, -3 + i * 1.2, -0.74, 0.6, 0.09, mat.darkMetal);
        // Graduations
        for (let i = 0; i <= 20; i++) add(fixed, box(0.014, 0.004, i % 5 ? 0.08 : 0.16, 0), mat.black, -1.98 + i * 0.09, -0.757, 0.62 - (i % 5 ? 0.04 : 0));
        // Paliers
        [-2.95, 2.35].forEach((x) => {
            add(fixed, box(0.72, 1.7, 1.02, 0.06), alu, x, 0.2, 0);
            add(fixed, box(1.0, 0.2, 1.1, 0.04), alu, x, -0.58, 0);
            [-1, 1].forEach((s) => {
                add(fixed, cyl(0.27, 0.27, 0.06, 36), mat.steel, x + s * 0.37, 0.35, 0, 0, 0, HALF);
                add(fixed, new THREE.TorusGeometry(0.2, 0.035, 10, 36), mat.darkMetal, x + s * 0.4, 0.35, 0, 0, HALF);
            });
            [[-0.2, 0.86], [-0.2, -0.36]].forEach((p) => {
                add(fixed, cyl(0.09, 0.09, 0.04, 24), mat.black, x + p[0], p[1], 0.51, HALF);
                add(fixed, cyl(0.07, 0.07, 0.05, 6), mat.darkMetal, x + p[0], p[1], 0.51, HALF);
                add(fixed, cyl(0.09, 0.09, 0.04, 24), mat.black, x - p[0], p[1], 0.51, HALF);
                add(fixed, cyl(0.07, 0.07, 0.05, 6), mat.darkMetal, x - p[0], p[1], 0.51, HALF);
            });
        });
        // Bornes électriques du fil
        add(fixed, cyl(0.235, 0.235, 0.2, 32), mat.brass, 1.86, 0.35, 0, 0, 0, HALF);
        wire(fixed, [V(1.9, 0.42, 0.1), V(1.95, 1.05, 0.2), V(2.6, 1.32, 0.1), V(3.7, 0.9, -0.6), V(6, -0.6, -2.2), V(12, -0.9, -4)], 0.035, mat.wireRed);
        bake(fixed);
        scene.add(fixed);

        // Équipage mobile : tige, accouplement, index
        const moving = new THREE.Group();
        add(moving, cyl(0.1, 0.1, 9, 32), mat.steel, 0, 0.35, 0, 0, 0, HALF);
        add(moving, cyl(0.24, 0.24, 0.42, 40), mat.steel, -1.5, 0.35, 0, 0, 0, HALF);
        add(moving, cyl(0.245, 0.245, 0.03, 40), mat.darkMetal, -1.5, 0.35, 0, 0, 0, HALF);
        add(moving, cyl(0.17, 0.17, 0.2, 40), mat.steel, -1.2, 0.35, 0, 0, 0, HALF);
        add(moving, cyl(0.05, 0.05, 0.05, 6), mat.black, -1.58, 0.35, 0.235, HALF);
        add(moving, cyl(0.05, 0.05, 0.05, 6), mat.black, -1.42, 0.35, 0.235, HALF);
        add(moving, box(0.09, 0.95, 0.05, 0.01), mat.darkMetal, -1.5, -0.12, 0.3);
        add(moving, box(0.05, 0.05, 0.46, 0.01), mat.darkMetal, -1.5, -0.62, 0.48);
        const tip = add(moving, box(0.03, 0.16, 0.03, 0), new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }), -1.5, -0.7, 0.62);
        tip.userData.dyn = true;
        bake(moving);
        scene.add(moving);

        // Fil AMF enroulé : ses spires se resserrent quand il se contracte
        const TURNS = 17, SEG = 340, RAD = 8;
        class Helix extends THREE.Curve {
            getPoint(u, out) {
                const a = u * TURNS * Math.PI * 2;
                return (out || V(0, 0, 0)).set(u, Math.cos(a) * 0.165, Math.sin(a) * 0.165);
            }
        }
        const coilMat = std(0xd9763a, 0.25, 1, { emissive: 0xff4a10, emissiveIntensity: 0 });
        const coilGeo = new THREE.TubeGeometry(new Helix(), SEG, 0.043, RAD);
        // Le tube est généré sur une longueur 1 : on corrige l'épaisseur sur x à chaque étirement
        const base = coilGeo.attributes.position.array.slice();
        const center = new Float32Array((SEG + 1) * (RAD + 1));
        for (let i = 0; i <= SEG; i++) for (let k = 0; k <= RAD; k++) center[i * (RAD + 1) + k] = i / SEG;
        const coil = add(scene, coilGeo, coilMat, 0, 0.35, 0);
        coil.frustumCulled = false;
        const heat = glow(scene, 0, 0.35, 0.3, 1, 0xff6a20, 0);
        const MAX = 20;
        let target = 12, pos = 12, warm = 0;
        function stretch(x0, x1) {
            const p = coilGeo.attributes.position, a = p.array;
            for (let i = 0; i < center.length; i++) {
                a[i * 3] = x0 + center[i] * (x1 - x0) + clamp(base[i * 3] - center[i], -0.05, 0.05);
            }
            p.needsUpdate = true;
        }
        function update(dt) {
            const before = pos;
            // Chauffe rapide (contraction), refroidissement plus lent (détente)
            pos = damp(pos, target, target > pos ? 2.6 : 1.5, dt);
            warm = damp(warm, clamp((target - before) * 0.5, 0, 1) * 0.85 + target / MAX * 0.15, 4, dt);
            const x = (pos / MAX) * 1.8 - 0.42;
            moving.position.x = x;
            stretch(x - 1.1, 1.8);
            coilMat.emissiveIntensity = warm * 0.75;
            heat.position.x = (x - 1.1 + 1.8) / 2;
            heat.scale.set(2.6, 1.1, 1);
            heat.material.opacity = warm * 0.35;
        }
        update(0);
        return {
            scene, camera: cam, fit: { w: 7.0, h: 2.7 }, update,
            set(mm) { target = clamp(mm, 0, MAX); },
            value: () => pos, target: () => target, moving: () => Math.abs(pos - target) > 0.02
        };
    }


    /* ====== 9. Scène : mesure par shunt ==================== */

    function shunt() {
        const { scene } = stage({ seed: 34, key: [-4, 7, 3], shadow: 5, keyPower: 2.5, fixedShadow: true, rim: 2.4, env: 0.6 });
        const cam = camera(0.2, 5.4, 6.6, 0, 0, 0.1);
        const root = new THREE.Group();
        root.rotation.y = 0.42;
        scene.add(root);
        const map = pcbTexture('#0a1924', '#123449', 51, 1024, 1024, (g, w, h, r) => {
            g.fillStyle = 'rgba(205,220,228,.6)';
            g.font = '600 17px Arial';
            for (let i = 0; i < 26; i++) g.fillText(['R', 'C', 'U', 'D'][i % 4] + (10 + i), r() * w, r() * h);
        });
        const pcb = add(root, box(15, 0.2, 13, 0.02), std(0xffffff, 0.72, 0.05, { map }), 0, -0.1, 0);
        pcb.castShadow = false;
        const st = new THREE.Group();

        // Résistance shunt boîtier 2512
        const R = new THREE.Group();
        add(R, box(2.0, 0.42, 1.2, 0.05), mat.ic, 0, 0.27, 0);
        const face = add(R, new THREE.PlaneGeometry(1.5, 0.92), std(0xffffff, 0.4, 0, { map: label('R010', 512, 314, { size: 150, bg: '#17191c', color: '#e8edf0', weight: 500 }) }), 0, 0.483, 0, -HALF);
        face.castShadow = false;
        [-1, 1].forEach((s) => {
            add(R, box(0.42, 0.47, 1.24, 0.06), mat.solder, s * 1.12, 0.26, 0);
            // Congés de soudure
            const fillet = new THREE.Shape();
            fillet.moveTo(0, 0); fillet.lineTo(0.32, 0); fillet.quadraticCurveTo(0.06, 0.05, 0, 0.32); fillet.closePath();
            const f = add(R, new THREE.ExtrudeGeometry(fillet, { depth: 1.12, bevelEnabled: false, curveSegments: 10 }), mat.solder, s * 1.32, 0, s > 0 ? -0.56 : 0.56);
            if (s < 0) f.rotation.y = Math.PI;
            add(R, box(0.85, 0.02, 1.5, 0), mat.gold, s * 1.28, 0.005, 0);
        });
        st.add(R);

        // Composants voisins
        const mosfet = (x, z, a) => {
            const g = new THREE.Group();
            g.position.set(x, 0, z); g.rotation.y = a;
            add(g, box(1.5, 0.52, 1.25, 0.05), mat.ic, 0, 0.3, 0);
            add(g, box(1.3, 0.06, 0.5, 0.02), mat.solder, 0, 0.04, -0.8);
            for (let i = 0; i < 4; i++) {
                add(g, box(0.17, 0.05, 0.42, 0.01), mat.solder, -0.55 + i * 0.37, 0.05, 0.86);
                add(g, box(0.17, 0.2, 0.06, 0.01), mat.solder, -0.55 + i * 0.37, 0.14, 0.66);
            }
            st.add(g);
        };
        mosfet(-3.2, -1.7, 0); mosfet(3.5, -2.2, HALF); mosfet(4.1, 1.5, 0.0); mosfet(-3.9, 1.9, HALF);
        chip(st, 0.7, 0, -2.75, 1.3, 1.3, 'STM32', 12);
        chip(st, -1.1, 0, 2.7, 0.8, 0.6, 'INA', 4);
        electrolytic(st, 2.3, 0, 2.9, 0.42, 0.75);
        electrolytic(st, -1.4, 0, -3.2, 0.42, 0.75);
        const r = rng(19);
        [[-1.9, -2.2], [-0.9, -1.75], [2.2, -1.5], [1.5, 1.75], [0.5, 2.05], [2.7, 1.9], [-2.4, 2.8], [-2.2, 1.5], [3.0, -3.6], [-4.9, -0.7], [5.1, -0.8], [0.3, 3.4], [-0.1, -1.6], [1.2, 3.1]]
            .forEach((p, i) => smd(st, p[0], 0, p[1], i % 3 ? 'c' : 'r', 3 + r() * 1.6, i % 2 ? 0 : HALF));
        bake(st);
        root.add(st);

        // Piste de puissance parcourue par le courant
        const curve = new THREE.CatmullRomCurve3([V(-7, 0.03, 2.4), V(-3.0, 0.03, 0.5), V(-1.9, 0.03, 0), V(-1.35, 0.03, 0)], false, 'catmullrom', 0.1);
        const curve2 = new THREE.CatmullRomCurve3([V(1.35, 0.03, 0), V(2.1, 0.03, 0), V(3.2, 0.03, -0.35), V(7, 0.03, -0.9)], false, 'catmullrom', 0.1);
        const strips = [curve, curve2].map((c) => glowTube(root, c, 0.055, 40));
        const pulses = [];
        [curve, curve2].forEach((c) => { for (let i = 0; i < 7; i++) pulses.push({ c, u: i / 7, s: glow(root, 0, 0, 0, 0.6, 0xe6ffff, 0.9) }); });
        const under = glow(root, 0, 0.1, 0, 4.2, CYAN, 0.2);
        const lamp = new THREE.PointLight(CYAN, 6, 6, 1.8);
        lamp.position.set(0, 1.0, 1.0);
        root.add(lamp);
        let target = 2.4, amps = 2.4;
        const p = V(0, 0, 0);
        function update(dt, t) {
            amps = damp(amps, target, 6, dt);
            const k = amps / 5;
            pulses.forEach((q) => {
                q.u = (q.u + dt * (0.03 + k * 0.62) * (amps > 0.02 ? 1 : 0)) % 1;
                q.c.getPointAt(q.u, p);
                q.s.position.set(p.x, 0.12, p.z);
                q.s.scale.setScalar(0.35 + k * 0.6);
                q.s.material.opacity = amps > 0.02 ? 0.35 + k * 0.65 : 0;
            });
            strips.forEach((s) => {
                s.core.material.color.setHex(CYAN).multiplyScalar(0.12 + k * 1.25);
                s.halo.material.opacity = 0.03 + k * 0.32;
                s.wide.material.opacity = 0.01 + k * 0.14;
            });
            under.material.opacity = k * 0.3 + 0.02 * Math.sin(t * 9) * k;
            lamp.intensity = k * 7;
        }
        return {
            scene, camera: cam, fit: { w: 5.9, h: 3.7 }, update,
            set(a) { target = clamp(a, 0, 5); }, value: () => amps
        };
    }


    /* ====== 10. Scène : robot MQTT ========================= */

    function mqtt() {
        const st = stage({ seed: 45, key: [-4, 8, 6], shadow: 4.5, keyPower: 2.7 });
        const scene = st.scene;
        const ground = floor(scene, 26, { line: null, color: '#191614', rough: 0.42, tile: 3 });
        const cam = camera(1.2, 2.7, 8.6, 0.05, 1.38, 0);
        const robot = buildRobot('mqtt');
        scene.add(robot.root);
        // Ondes Wi-Fi au-dessus de l'antenne
        const waves = new THREE.Group();
        const arcs = [0.24, 0.48, 0.72].map((r) => {
            const m = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, toneMapped: false, depthWrite: false });
            const a = add(waves, new THREE.TorusGeometry(r, 0.05, 10, 30, Math.PI * 0.52), m, 0, 0, 0, 0, 0, Math.PI * 0.24);
            a.castShadow = a.receiveShadow = false;
            return m;
        });
        const dot = add(waves, new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false }));
        dot.castShadow = false;
        const aura = glow(waves, 0, 0.3, -0.1, 2, CYAN, 0.2);
        waves.position.set(0.7, 2.1, 0);
        scene.add(waves);
        // Message qui descend vers le robot (commande) ou en remonte (état)
        const msg = glow(scene, 0, 0, 0, 0.7, 0xffffff, 0);
        const msg2 = glow(scene, 0, 0, 0, 1.3, CYAN, 0);
        const s = { run: false, v: 0, h: 0.62, x: 0, phase: 0, beat: 0, msgs: [], online: true };
        const from = V(2.6, 3.0, 0.6), to = V(0.1, 1.75, 0);
        function update(dt, t) {
            // Allers-retours courts tant que la commande « start » est active
            s.phase += s.run ? dt : 0;
            const goal = s.run ? Math.cos(s.phase * 1.15) * 1.0 : 0;
            s.v = damp(s.v, goal, 5, dt);
            s.x += s.v * dt;
            if (!s.run) s.x = damp(s.x, 0, 0.8, dt);
            const steer = s.run ? Math.sin(s.phase * 0.8) * 0.28 : 0;
            const h0 = s.h;
            s.h = damp(s.h, 0.62 + steer, 3, dt);
            robot.root.rotation.y = -s.h;
            robot.root.position.set(Math.cos(s.h) * s.x, 0, Math.sin(s.h) * s.x);
            robot.roll(s.v, dt ? (s.h - h0) / dt : 0, dt);
            robot.body.position.y = Math.sin(t * 24) * 0.005 * Math.min(1, Math.abs(s.v));
            waves.position.x = robot.root.position.x + 0.7;
            waves.position.z = robot.root.position.z;
            waves.quaternion.copy(cam.quaternion);
            s.beat = Math.max(0, s.beat - dt);
            const speed = s.beat > 0 ? 9 : 3;
            arcs.forEach((m, i) => { m.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * speed - i * 0.95)); });
            aura.material.opacity = 0.12 + s.beat * 0.4;
            robot.lamp.set(s.run ? 0.6 + 0.4 * Math.sin(t * 12) : 0.7, 0x4dff5a);
            const m = s.msgs[0];
            if (m) {
                m.k += dt * 1.9;
                const k = clamp(m.up ? 1 - m.k : m.k, 0, 1);
                msg.position.lerpVectors(from, to, k);
                msg.position.y += Math.sin(k * Math.PI) * 0.5;
                msg2.position.copy(msg.position);
                msg.material.opacity = 0.95; msg2.material.opacity = 0.7;
                if (m.k >= 1) { s.msgs.shift(); s.beat = 0.8; if (m.done) m.done(); }
            } else { msg.material.opacity = 0; msg2.material.opacity = 0; }
        }
        return {
            scene, camera: cam, fit: { w: 4.2, h: 3.35 }, update,
            publish(done) { s.msgs.push({ k: 0, up: false, done }); },
            report(done) { s.msgs.push({ k: 0, up: true, done }); },
            run(on) { if (on && !s.run) s.phase = 0; s.run = on; },
            state: () => ({ run: s.run, v: s.v, x: s.x })
        };
    }


    /* ====== 11. Scène : alarme GSM ========================= */

    function gsm() {
        const { scene } = stage({ seed: 56, key: [-4, 7, 7], shadow: 6, keyPower: 2.5, rim: 1.8, env: 0.55 });
        floor(scene, 30, { line: null, color: '#12161b', rough: 0.42 });
        const cam = camera(0.4, 2.5, 12, 0, 1.5, 0);
        const st = new THREE.Group();

        // Capteur PIR : socle, boîtier, lentille de Fresnel à facettes
        const pir = new THREE.Group();
        add(pir, box(1.35, 0.1, 0.95, 0.05), mat.white, 0, 0.05, 0);
        add(pir, box(0.42, 0.75, 0.26, 0.05), mat.white, 0, 0.42, -0.06);
        add(pir, cyl(0.07, 0.07, 0.05, 20), mat.darkMetal, 0, 0.55, 0.08, HALF);
        add(pir, box(1.6, 1.6, 0.42, 0.09), mat.white, 0, 1.52, 0);
        add(pir, new THREE.TorusGeometry(0.61, 0.05, 14, 56), mat.white, 0, 1.55, 0.21);
        const hexes = canvasTexture(512, 256, (g, w, h) => {
            g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
            g.strokeStyle = '#555'; g.lineWidth = 3.5;
            const a = 23, dy = a * 1.5, dx = a * Math.sqrt(3);
            for (let j = -1; j < h / dy + 1; j++) for (let i = -1; i < w / dx + 1; i++) {
                const x = i * dx + (j % 2 ? dx / 2 : 0), y = j * dy;
                g.beginPath();
                for (let k = 0; k <= 6; k++) g.lineTo(x + a * Math.sin(k * Math.PI / 3), y + a * Math.cos(k * Math.PI / 3));
                g.stroke();
            }
        }, false);
        const domeMat = new THREE.MeshPhysicalMaterial({ color: 0xe8eef3, roughness: 0.3, clearcoat: 0.5, bumpMap: hexes, bumpScale: 5, emissive: 0xff2a1a, emissiveIntensity: 0 });
        const dome = add(pir, new THREE.SphereGeometry(0.58, 48, 28, 0, Math.PI * 2, 0, HALF), domeMat, 0, 1.55, 0.2, HALF);
        dome.userData.dyn = true;
        pir.position.set(-3.55, 0, 0.1);
        pir.rotation.y = 0.32;
        st.add(pir);

        // Carte électronique et module GSM, légèrement redressés
        const card = new THREE.Group();
        const green = std(0xffffff, 0.4, 0.06, { map: pcbTexture('#0c4a33', '#177a54', 61, 640, 400) });
        add(card, box(2.75, 0.1, 1.72, 0.03), green, 0, 0, 0);
        [[-1.24, -0.72], [-1.24, 0.72], [1.24, -0.72], [1.24, 0.72]].forEach((p) => {
            add(card, new THREE.TorusGeometry(0.07, 0.026, 10, 22), mat.gold, p[0], 0.055, p[1], HALF);
            add(card, cyl(0.05, 0.05, 0.104, 16), mat.black, p[0], 0, p[1]);
        });
        chip(card, -0.72, 0.05, -0.1, 0.52, 0.52, 'STM32', 9);
        add(card, box(1.28, 0.05, 1.18, 0.02), std(0xffffff, 0.42, 0.05, { map: pcbTexture('#115a40', '#1f9268', 71, 256, 240) }), 0.55, 0.1, 0.02);
        add(card, box(1.0, 0.1, 0.92, 0.03), mat.steel, 0.55, 0.17, 0.02);
        const tag = add(card, new THREE.PlaneGeometry(0.78, 0.66), std(0xffffff, 0.45, 0.1, {
            map: canvasTexture(320, 270, (g) => {
                g.fillStyle = '#e8ecee'; g.fillRect(0, 0, 320, 270);
                g.fillStyle = '#c8242c'; g.fillRect(0, 0, 320, 34);
                g.fillStyle = '#1b2126'; g.font = '700 76px Arial'; g.textAlign = 'center'; g.fillText('GSM', 160, 138);
                g.font = '500 25px Arial'; g.fillText('MODULE 2G', 160, 180);
                for (let i = 0; i < 34; i++) g.fillRect(52 + i * 6.4, 205, (i * 7 % 4) + 1.2, 38);
            })
        }), 0.55, 0.222, 0.02, -HALF);
        tag.castShadow = false;
        for (let i = 0; i < 12; i++) [-1, 1].forEach((s) => add(card, box(0.045, 0.03, 0.07, 0), mat.gold, 0.02 + i * 0.096, 0.13, 0.02 + s * 0.57));
        header(card, -0.55, 0.05, -0.72, 12, 1);
        header(card, 0.35, 0.05, 0.75, 14, 1);
        add(card, box(0.28, 0.24, 0.42, 0.03), std(0xe2b21a, 0.45, 0), -1.22, 0.16, 0.32);
        add(card, box(0.34, 0.17, 0.3, 0.03), mat.steel, -1.2, 0.12, -0.3);
        for (let i = 0; i < 3; i++) electrolytic(card, -0.35 + i * 0.19, 0.05, 0.5, 0.075, 0.2);
        for (let i = 0; i < 14; i++) smd(card, -1.0 + (i % 7) * 0.16, 0.05, i < 7 ? 0.32 : -0.48, i % 2 ? 'c' : 'r', 0.75, i % 3 ? 0 : HALF);
        const alarm = led(card, -0.86, 0.12, 0.58, 0x4dff5a, 0.14);
        // Connecteur SMA et antenne
        add(card, cyl(0.085, 0.085, 0.36, 24), mat.brass, 1.46, 0.14, -0.3, 0, 0, HALF);
        add(card, cyl(0.12, 0.12, 0.12, 6), mat.gold, 1.5, 0.14, -0.3, 0, 0, HALF);
        card.position.set(-0.75, 1.08, 0.25);
        card.rotation.set(1.02, -0.1, 0);
        // Pieds de la carte
        add(st, cyl(0.05, 0.05, 1.25, 12), mat.darkMetal, -1.85, 0.62, -0.35);
        add(st, cyl(0.05, 0.05, 1.25, 12), mat.darkMetal, 0.35, 0.62, -0.45);
        add(st, cyl(0.05, 0.05, 0.32, 12), mat.darkMetal, -1.85, 0.16, 0.7);
        add(st, cyl(0.05, 0.05, 0.32, 12), mat.darkMetal, 0.35, 0.16, 0.6);
        st.add(card);
        const ant = new THREE.Group();
        add(ant, cyl(0.1, 0.12, 0.3, 24), mat.brass, 0, 0.15, 0);
        add(ant, cyl(0.105, 0.135, 0.35, 24), mat.black, 0, 0.45, 0);
        add(ant, cyl(0.085, 0.105, 1.65, 24), mat.black, 0, 1.42, 0);
        add(ant, new THREE.SphereGeometry(0.085, 20, 12), mat.black, 0, 2.245, 0);
        ant.position.set(0.88, 1.24, 0.05);
        st.add(ant);
        wire(st, [V(-3.35, 0.7, -0.2), V(-2.9, 0.35, 0.35), V(-2.3, 0.45, 0.6), V(-1.95, 0.92, 0.6)], 0.035, mat.wireRed);
        wire(st, [V(-3.35, 0.6, -0.2), V(-2.85, 0.2, 0.42), V(-2.25, 0.32, 0.7), V(-1.92, 0.82, 0.66)], 0.035, mat.wireBlack);
        bake(st);
        scene.add(st);

        contact(scene, -3.55, 0.01, 0.2, 2.6, 2.0); contact(scene, -0.75, 0.01, 0.1, 4.2, 2.6, 0.7);
        // Téléphone
        const phone = new THREE.Group();
        const W = 1.86, H = 3.7;
        const rounded = (w, h, r) => {
            const s = new THREE.Shape(), a = w / 2, b = h / 2;
            s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -HALF, 0);
            s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, HALF); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, HALF, Math.PI);
            s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
            return s;
        };
        add(phone, new THREE.ExtrudeGeometry(rounded(W, H, 0.27), { depth: 0.13, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 14 }), std(0x59636e, 0.25, 1), 0, 0, -0.17);
        add(phone, new THREE.ShapeGeometry(rounded(W + 0.02, H + 0.02, 0.27), 14), mat.lens, 0, 0, 0.002);
        const sc = document.createElement('canvas');
        sc.width = 512; sc.height = 1040;
        const sg = sc.getContext('2d');
        const screenTex = new THREE.CanvasTexture(sc);
        screenTex.colorSpace = THREE.SRGBColorSpace;
        screenTex.anisotropy = 8;
        const sGeo = new THREE.ShapeGeometry(rounded(W - 0.12, H - 0.12, 0.21), 14);
        const uv = sGeo.attributes.uv, ps = sGeo.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / (W - 0.12) + 0.5, ps.getY(i) / (H - 0.12) + 0.5);
        const glass = add(phone, sGeo, new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, 0, 0.006);
        glass.castShadow = false;
        const sheen = add(phone, new THREE.ShapeGeometry(rounded(W - 0.12, H - 0.12, 0.21), 14), new THREE.MeshPhysicalMaterial({
            color: 0x000000, transparent: true, opacity: 0.12, roughness: 0.05, clearcoat: 1
        }), 0, 0, 0.01);
        sheen.castShadow = false;
        phone.scale.set(1.5, 1.42, 1.42);
        phone.position.set(3.0, 0.95, 1.4);
        phone.rotation.set(-0.04, -0.12, 0.05);
        scene.add(phone);

        function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
        let note = 0, lastPaint = '';
        function paint(time) {
            const key = time + note.toFixed(2);
            if (key === lastPaint) return;
            lastPaint = key;
            const g = sg, k = g.createLinearGradient(0, 0, 512, 1040);
            k.addColorStop(0, '#06202b'); k.addColorStop(0.5, '#0b4153'); k.addColorStop(1, '#0a7f92');
            g.fillStyle = k; g.fillRect(0, 0, 512, 1040);
            g.fillStyle = 'rgba(16,190,214,.38)';
            g.beginPath(); g.moveTo(0, 860); g.bezierCurveTo(150, 610, 330, 560, 512, 545); g.lineTo(512, 1040); g.lineTo(0, 1040); g.fill();
            g.fillStyle = 'rgba(5,40,54,.55)';
            g.beginPath(); g.moveTo(0, 1000); g.bezierCurveTo(170, 740, 360, 700, 512, 690); g.lineTo(512, 1040); g.lineTo(0, 1040); g.fill();
            g.fillStyle = '#02070a'; rr(g, 176, 22, 160, 40, 20); g.fill();
            g.fillStyle = '#eaf6f9'; g.textAlign = 'center';
            g.font = '500 104px "IBM Plex Sans", Arial'; g.fillText(time, 256, 224);
            g.textAlign = 'left';
            for (let i = 0; i < 4; i++) g.fillRect(400 + i * 10, 52 - i * 5, 7, 6 + i * 5);
            g.strokeStyle = '#eaf6f9'; g.lineWidth = 3; g.strokeRect(446, 36, 32, 20); g.fillRect(450, 40, 22, 12);
            if (note > 0.01) {
                const y = 290 - (1 - note) * 90;
                g.globalAlpha = note;
                g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 30; g.shadowOffsetY = 10;
                g.fillStyle = '#f0f5f7'; rr(g, 26, y, 460, 176, 34); g.fill();
                g.shadowColor = 'transparent'; g.shadowOffsetY = 0;
                // Cloche
                g.save(); g.translate(78, y + 88);
                g.fillStyle = '#e23b3b';
                g.beginPath(); g.moveTo(-32, 20); g.quadraticCurveTo(-23, 11, -23, -8); g.bezierCurveTo(-23, -42, 23, -42, 23, -8); g.quadraticCurveTo(23, 11, 32, 20); g.closePath(); g.fill();
                g.beginPath(); g.arc(0, 28, 9, 0, 7); g.fill();
                g.restore();
                g.fillStyle = '#10181d';
                g.font = '600 42px "IBM Plex Sans", Arial'; g.fillText((window.t || String)('Alerte :'), 126, y + 66);
                g.font = '500 38px "IBM Plex Sans", Arial'; g.fillText((window.t || String)('Mouvement détecté'), 126, y + 113, 345);
                g.fillStyle = '#64747d'; g.font = '500 26px "IBM Plex Sans", Arial'; g.fillText((window.t || String)('SMS simulé'), 126, y + 150);
                g.globalAlpha = 1;
            }
            screenTex.needsUpdate = true;
        }
        const clock = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

        // Ondes : détection devant le PIR, émission autour de l'antenne
        const rings = [];
        for (let i = 0; i < 3; i++) {
            const a = add(scene, new THREE.TorusGeometry(1, 0.012, 8, 60), glowMat(0xff5040, 0), -3.37, 1.55, 0.7, 0, 0.32);
            const b = add(scene, new THREE.TorusGeometry(1, 0.014, 8, 50), glowMat(CYAN, 0), 0.88, 3.3, 0.05);
            a.castShadow = b.castShadow = false;
            rings.push({ a, b });
        }
        const flash = new THREE.PointLight(0xff3020, 0, 5, 1.6);
        flash.position.set(-1.5, 1.4, 1.6);
        scene.add(flash);

        let time = -1, armed = true, stepCb = null, stage_ = '';
        const go = (name) => { if (stage_ !== name) { stage_ = name; if (stepCb) stepCb(name); } };
        function update(dt, t) {
            let detect = 0, emit = 0, red = 0, want = note > 0 && time < 0 ? 0 : note;
            if (time >= 0) {
                time += dt;
                detect = clamp(1.6 - time, 0, 1);
                red = time > 0.35 && time < 7.4 ? 1 : 0;
                emit = armed && time > 0.9 && time < 2.4 ? 1 : 0;
                if (time < 0.35) go('detect'); else if (time < 0.9) go('led'); else if (time < 2.1) go(armed ? 'sms' : 'off');
                else if (time < 7.4) go(armed ? 'recu' : 'off');
                want = armed && time > 2.1 && time < 7.4 ? 1 : 0;
                if (time > 8) { time = -1; go('pret'); }
            }
            note = Math.abs(note - want) < 0.01 ? want : damp(note, want, 7, dt);
            const blink = red ? (Math.sin(t * 16) > -0.2 ? 1 : 0.12) : 0;
            alarm.set(red ? blink : armed ? 0.8 : 0.08, red ? 0xff2b20 : 0x4dff5a);
            flash.intensity = blink * 9;
            domeMat.emissiveIntensity = detect * 0.55;
            rings.forEach((r, i) => {
                const k = (t * 0.9 + i / 3) % 1, k2 = (t * 1.1 + i / 3) % 1;
                r.a.scale.setScalar(0.4 + k * 1.1);
                r.a.position.z = 0.7 + k * 1.1;
                r.a.material.opacity = detect * (1 - k) * 0.9;
                r.b.scale.setScalar(0.15 + k2 * 0.95);
                r.b.material.opacity = emit * (1 - k2) * 0.9;
            });
            phone.rotation.z = 0.05 + (want && note < 0.97 ? Math.sin(t * 55) * 0.012 : 0);
            paint(clock());
        }
        paint(clock());
        return {
            scene, camera: cam, fit: { w: 10.6, h: 4.25 }, update,
            trigger() { time = 0; stage_ = ''; },
            arm(on) { armed = on; },
            busy: () => time >= 0,
            onStep(f) { stepCb = f; },
            state: () => ({ time, note, armed })
        };
    }


    /* ====== 12. Scène : station météo ====================== */

    function meteo() {
        const { scene, key } = stage({ seed: 67, key: [-4, 6, 7], shadow: 5, keyPower: 2.4, rim: 2, env: 0.55, fixedShadow: true });
        const cam = camera(0.5, 2.2, 12, 0, 0.55, 0);
        const st = new THREE.Group();
        // Abri à coupelles
        const cup = (r, y) => {
            const p = [[0.12, 0.1], [r * 0.62, 0.1], [r * 0.8, 0.05], [r, -0.17], [r * 0.985, -0.21], [r * 0.95, -0.2], [r * 0.76, 0.0], [r * 0.6, 0.045], [0.12, 0.045]]
                .map((q) => new THREE.Vector2(q[0], q[1]));
            add(st, new THREE.LatheGeometry(p.reverse(), 64), mat.shelter, -1.5, y, 0);
        };
        mat.shelter = mat.shelter || std(0xeef1f3, 0.46, 0, { side: THREE.DoubleSide });
        const top = [[0, 0.34], [0.3, 0.32], [0.62, 0.24], [0.88, 0.09], [1.0, -0.1], [0.99, -0.15], [0.94, -0.14], [0.8, 0.02], [0, 0.1]].map((q) => new THREE.Vector2(q[0], q[1]));
        add(st, new THREE.LatheGeometry(top.reverse(), 64), mat.shelter, -1.5, 2.2, 0);
        for (let i = 0; i < 5; i++) cup(1.02, 1.86 - i * 0.33);
        for (let i = 0; i < 3; i++) add(st, cyl(0.035, 0.035, 2.0, 12), mat.white, -1.5 + Math.cos(i * 2.09) * 0.55, 1.2, Math.sin(i * 2.09) * 0.55);
        add(st, cyl(0.34, 0.34, 0.24, 36), mat.white, -1.5, 0.16, 0);
        add(st, cyl(0.17, 0.17, 5, 36), mat.steel, -1.5, -2.3, 0);
        add(st, cyl(0.24, 0.24, 0.2, 36), mat.alu, -1.5, -0.05, 0);
        // Bride et platine
        add(st, box(2.5, 0.22, 0.42, 0.04), mat.alu, -0.45, -1.32, 0.1);
        add(st, cyl(0.25, 0.25, 0.34, 36), mat.alu, -1.5, -1.32, 0);
        [-1.95, -1.05].forEach((x) => { add(st, cyl(0.07, 0.07, 0.08, 6), mat.steel, x, -1.32, 0.33, HALF); });

        // Module BMP280
        const mod = new THREE.Group();
        const blue = std(0xffffff, 0.38, 0.08, {
            map: pcbTexture('#0d3f7c', '#1c5fa9', 81, 512, 512, (g, w) => {
                g.fillStyle = '#eef4f8'; g.font = '700 58px Arial'; g.textAlign = 'center'; g.fillText('BMP280', w / 2, 92);
                g.font = '600 21px Arial'; ['VCC', 'GND', 'SCL', 'SDA'].forEach((n, i) => g.fillText(n, 163 + i * 62, 418));
                g.strokeStyle = 'rgba(238,244,248,.7)'; g.lineWidth = 3; g.strokeRect(190, 190, 132, 132);
            })
        });
        // Face avant tournée vers la caméra
        const front = new THREE.PlaneGeometry(1.8, 1.8);
        add(mod, box(1.85, 1.85, 0.1, 0.06), std(0x0d3f7c, 0.4, 0.05), 0, 0, 0);
        const f = add(mod, front, blue, 0, 0, 0.052);
        f.castShadow = false;
        [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((c) => {
            add(mod, new THREE.TorusGeometry(0.115, 0.042, 12, 28), mat.gold, c[0] * 0.72, c[1] * 0.72, 0.056);
            add(mod, cyl(0.095, 0.095, 0.115, 20), mat.black, c[0] * 0.72, c[1] * 0.72, 0, HALF);
        });
        add(mod, box(0.38, 0.38, 0.12, 0.03), mat.steel, 0, 0, 0.11);
        add(mod, cyl(0.028, 0.028, 0.01, 14), mat.black, -0.09, 0.09, 0.172, HALF);
        const flat = new THREE.Group();
        flat.rotation.x = HALF;
        flat.position.z = 0.05;
        [[-0.55, 0.1, 'c'], [-0.55, -0.12, 'r'], [0.55, 0.12, 'c'], [0.55, -0.1, 'r'], [-0.32, -0.36, 'c'], [0.32, 0.38, 'r']].forEach((p) => smd(flat, p[0], 0, -p[1], p[2], 1.5));
        header(flat, 0, 0, 0.72, 4, 1);
        mod.add(flat);
        const blink = led(mod, 0.36, -0.36, 0.1, 0x4dff5a, 0.07);
        mod.position.set(1.02, 0.12, 0.45);
        mod.rotation.set(-0.06, -0.2, 0);
        st.add(mod);
        [[-0.13, mat.wireOrange], [-0.043, mat.wireBlack], [0.043, mat.wireRed], [0.13, mat.wireBrown]].forEach((w, i) => {
            wire(st, [V(1.02 + w[0], -0.6, 0.72), V(1.0 + w[0] * 1.4, -0.95, 0.95), V(1.0 + w[0] * 2.0, -1.7, 0.7), V(0.95 + w[0] * 2.4, -3.2, 0.5)], 0.045, w[1]);
        });
        wire(st, [V(0.12, -0.1, 0.35), V(-0.35, 0.1, 0.5), V(-0.75, -0.35, 0.45), V(-1.25, -0.2, 0.2)], 0.045, mat.wireOrange);
        wire(st, [V(0.12, 0.02, 0.35), V(-0.42, 0.28, 0.55), V(-0.88, -0.22, 0.5), V(-1.25, -0.08, 0.2)], 0.045, mat.wireBlack);
        bake(st);
        scene.add(st);
        const cold = new THREE.Color(0xbfdcff), hot = new THREE.Color(0xffd9a8);
        let temp = 22.5, pulse = 0;
        function update(dt, t) {
            pulse = Math.max(0, pulse - dt);
            blink.set(pulse > 0 ? 1 : 0.2, 0x4dff5a);
            key.color.lerpColors(cold, hot, clamp((temp - 5) / 30, 0, 1));
        }
        return {
            scene, camera: cam, fit: { w: 5.4, h: 4.7 }, update,
            set(v) { temp = v; }, sample() { pulse = 0.16; }
        };
    }

    return { ros2, can, amf, shunt, mqtt, gsm, meteo };
};
