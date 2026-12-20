/* Seasonal effects: a different Philippine celebration for each month.
   Plays after the loading screen, calms down after a few seconds, and has an on/off button.
   Test any month without waiting:  add  ?month=6  to the page address  (and  &day=12  for a special day).
   Turn off completely:  ?fx=off                                                                     */
(function () {
    'use strict';
    if (window.__seasonFx) return;
    window.__seasonFx = true;

    var qs = new URLSearchParams(location.search);
    if (qs.get('fx') === 'off') return;

    var now = new Date();
    var month = +qs.get('month'); if (!(month >= 1 && month <= 12)) month = now.getMonth() + 1;
    var day = +qs.get('day');     if (!(day >= 1 && day <= 31)) day = now.getDate();

    var TAU = Math.PI * 2;
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function pick(a) { return a[(Math.random() * a.length) | 0]; }

    /* ---------- state ---------- */
    var cv, ctx, btn, W = 0, H = 0, dpr = 1, S = 1, Q = 1, mob = false, navB = 0;
    var P = [], acc = {}, t = 0, DT = 0, last = 0, raf = 0, running = false, started = false;
    var enabled = true, theme = null, reduce = false;

    var GOLD = ['#ffd21f', '#d4af37', '#fff2b0'];
    var MIX = ['#ffd21f', '#ff4d6d', '#4dd0ff', '#ffffff', '#7cff8f'];
    var FLAG = ['#0038a8', '#ce1126', '#ffffff', '#fcd116'];

    /* ---------- tiny helpers ---------- */
    function every(key, interval, fn) {
        acc[key] = (acc[key] || 0) + DT;
        interval = interval / Q;
        var guard = 0;
        while (acc[key] >= interval && guard++ < 6) { acc[key] -= interval; fn(); }
    }
    function once(key, at, fn) { if (t >= at && !acc[key]) { acc[key] = 1; fn(); } }
    function add(o) {
        if (P.length >= (mob ? 260 : 480)) return null;
        o.age = 0;
        if (o.a == null) o.a = 1;
        o.vx = o.vx || 0; o.vy = o.vy || 0; o.g = o.g || 0; o.drag = o.drag || 0;
        o.rot = o.rot || 0; o.vr = o.vr || 0; o.sway = o.sway || 0;
        o.sf = o.sf || 1; o.sp = o.sp == null ? rnd(0, TAU) : o.sp; o.fs = o.fs || rnd(3, 7);
        o.life = o.life || 30;
        P.push(o);
        return o;
    }

    /* ---------- shared motion ---------- */
    function gUpdate(p, dt) {
        p.age += dt;
        var k = 1 - Math.min(0.9, p.drag * dt);
        p.vx *= k;
        p.vy = p.vy * k + p.g * dt;
        p.x += p.vx * dt + (p.sway ? Math.sin(p.age * p.sf + p.sp) * p.sway * dt : 0);
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        return p.age < p.life && p.y < H + 140 && p.y > -280 && p.x > -280 && p.x < W + 280;
    }
    var U = {}, D = {};

    /* ---------- shapes ---------- */
    function heartPath(c, s) {
        c.beginPath();
        c.moveTo(0, s);
        c.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.4);
        c.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.4, -s * 0.1, 0, s);
        c.closePath();
    }
    function starPath(c, R, r, n) {
        c.beginPath();
        for (var i = 0; i < n * 2; i++) {
            var a = -Math.PI / 2 + i * Math.PI / n, rad = i % 2 ? r : R;
            if (i) c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); else c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        c.closePath();
    }
    function glow(c, x, y, r, rgb, a) {
        var g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
        g.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }

    /* ---------- particle kinds: draw ---------- */
    D.confetti = function (c, p) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.scale(1, Math.cos(p.age * p.fs + p.sp));
        c.fillStyle = p.c; c.fillRect(-p.s, -p.s * 0.5, p.s * 2, p.s);
        c.restore();
    };
    D.balloon = function (c, p) {
        var s = p.s;
        c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.age * 1.4 + p.sp) * 0.08);
        c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, s * 1.12); c.bezierCurveTo(-s * 0.4, s * 1.8, s * 0.4, s * 2.4, 0, s * 3.2); c.stroke();
        c.fillStyle = p.c;
        c.beginPath(); c.ellipse(0, 0, s * 0.82, s, 0, 0, TAU); c.fill();
        c.beginPath(); c.moveTo(0, s * 0.98); c.lineTo(-s * 0.14, s * 1.2); c.lineTo(s * 0.14, s * 1.2); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.beginPath(); c.ellipse(-s * 0.28, -s * 0.38, s * 0.16, s * 0.3, -0.5, 0, TAU); c.fill();
        c.restore();
    };
    D.heart = function (c, p) {
        c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.age * 1.3 + p.sp) * 0.3);
        c.fillStyle = p.c; heartPath(c, p.s); c.fill();
        c.fillStyle = 'rgba(255,255,255,.28)';
        c.beginPath(); c.ellipse(-p.s * 0.45, -p.s * 0.35, p.s * 0.2, p.s * 0.12, -0.6, 0, TAU); c.fill();
        c.restore();
    };
    D.cap = function (c, p) {
        var s = p.s;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = '#8a6d1c';
        c.beginPath(); c.moveTo(-s * 0.55, s * 0.05); c.lineTo(-s * 0.55, s * 0.55);
        c.quadraticCurveTo(0, s * 0.85, s * 0.55, s * 0.55); c.lineTo(s * 0.55, s * 0.05); c.closePath(); c.fill();
        c.fillStyle = '#d4af37';
        c.beginPath(); c.moveTo(-s * 1.1, 0); c.lineTo(0, -s * 0.5); c.lineTo(s * 1.1, 0); c.lineTo(0, s * 0.5); c.closePath(); c.fill();
        c.strokeStyle = '#ffe58a'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 0.9, s * 0.15); c.lineTo(s * 0.9, s * 0.7); c.stroke();
        c.fillStyle = '#ffe58a'; c.beginPath(); c.arc(s * 0.9, s * 0.75, s * 0.1, 0, TAU); c.fill();
        c.restore();
    };
    D.petal = function (c, p) {
        var s = p.s;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.scale(1, 0.55 + 0.45 * Math.cos(p.age * p.fs + p.sp));
        c.fillStyle = p.c;
        c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s); c.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s); c.fill();
        c.restore();
    };
    D.sampaguita = function (c, p) {
        var s = p.s;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = '#fffdf5';
        for (var i = 0; i < 5; i++) {
            c.save(); c.rotate(i * TAU / 5);
            c.beginPath(); c.ellipse(0, -s * 0.55, s * 0.28, s * 0.55, 0, 0, TAU); c.fill();
            c.restore();
        }
        c.fillStyle = '#ffe58a'; c.beginPath(); c.arc(0, 0, s * 0.2, 0, TAU); c.fill();
        c.restore();
    };
    D.drop = function (c, p) {
        c.strokeStyle = 'rgba(190,212,240,.55)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.016, p.y - p.vy * 0.016); c.stroke();
    };
    D.splash = function (c, p) {
        var k = p.age / p.life;
        c.strokeStyle = 'rgba(190,212,240,' + (0.5 * (1 - k)) + ')'; c.lineWidth = 1;
        c.beginPath(); c.ellipse(p.x, p.y, 2 + k * 9, 1 + k * 3, 0, 0, TAU); c.stroke();
    };
    D.word = function (c, p) {
        c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.age * 0.8 + p.sp) * 0.12);
        c.font = p.font; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(212,175,55,.18)'; c.fillText(p.txt, 0, 0);
        c.fillStyle = '#e6c25a'; c.fillText(p.txt, 0, 0);
        c.restore();
    };
    D.bat = function (c, p) {
        var s = p.s, fl = Math.sin(p.age * 14 + p.sp);
        c.save(); c.translate(p.x, p.y);
        if (p.vx < 0) c.scale(-1, 1);
        c.fillStyle = '#1b1030'; c.strokeStyle = '#ff8a1f'; c.lineWidth = 1.2;
        [1, -1].forEach(function (sd) {
            c.save(); c.scale(sd, 1);
            c.beginPath(); c.moveTo(s * 0.15, 0);
            c.quadraticCurveTo(s * 0.8, -s * (0.8 + fl * 0.6), s * 1.9, -s * (0.35 + fl * 0.7));
            c.quadraticCurveTo(s * 1.55, s * 0.1, s * 1.3, s * 0.15);
            c.quadraticCurveTo(s * 1.0, s * 0.35, s * 0.75, s * 0.2);
            c.quadraticCurveTo(s * 0.5, s * 0.4, s * 0.15, s * 0.3);
            c.closePath(); c.fill(); c.stroke(); c.restore();
        });
        c.beginPath(); c.ellipse(0, s * 0.1, s * 0.22, s * 0.38, 0, 0, TAU); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(-s * 0.2, -s * 0.2); c.lineTo(-s * 0.12, -s * 0.5); c.lineTo(-s * 0.02, -s * 0.25);
        c.moveTo(s * 0.2, -s * 0.2); c.lineTo(s * 0.12, -s * 0.5); c.lineTo(s * 0.02, -s * 0.25); c.fill();
        c.fillStyle = '#ff8a1f';
        c.beginPath(); c.arc(-s * 0.08, -s * 0.05, s * 0.04, 0, TAU); c.arc(s * 0.08, -s * 0.05, s * 0.04, 0, TAU); c.fill();
        c.restore();
    };
    D.pumpkin = function (c, p) {
        var s = p.s;
        c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.age * 1.1 + p.sp) * 0.1);
        glow(c, 0, 0, s * 2.2, '255,138,31', 0.25);
        c.fillStyle = '#e8650f';
        c.beginPath(); c.ellipse(-s * 0.48, 0, s * 0.5, s * 0.8, 0, 0, TAU); c.ellipse(s * 0.48, 0, s * 0.5, s * 0.8, 0, 0, TAU); c.fill();
        c.fillStyle = '#ff7a1a';
        c.beginPath(); c.ellipse(0, 0, s * 0.58, s * 0.88, 0, 0, TAU); c.fill();
        c.fillStyle = '#4a6b2a'; c.fillRect(-s * 0.09, -s * 1.1, s * 0.18, s * 0.28);
        c.fillStyle = '#2b1200';
        c.beginPath();
        c.moveTo(-s * 0.4, -s * 0.2); c.lineTo(-s * 0.15, -s * 0.2); c.lineTo(-s * 0.28, -s * 0.45);
        c.moveTo(s * 0.4, -s * 0.2); c.lineTo(s * 0.15, -s * 0.2); c.lineTo(s * 0.28, -s * 0.45);
        c.moveTo(-s * 0.45, s * 0.15); c.lineTo(-s * 0.22, s * 0.3); c.lineTo(0, s * 0.18); c.lineTo(s * 0.22, s * 0.3); c.lineTo(s * 0.45, s * 0.15);
        c.lineTo(s * 0.3, s * 0.5); c.lineTo(0, s * 0.42); c.lineTo(-s * 0.3, s * 0.5);
        c.fill();
        c.restore();
    };
    D.flame = function (c, p) {
        var s = p.s, f = 1 + 0.12 * Math.sin(p.age * 9 + p.sp) + 0.06 * Math.sin(p.age * 17 + p.sp * 2);
        c.save(); c.translate(p.x, p.y);
        glow(c, 0, -s * 0.9, s * 3.4, '255,190,80', 0.5);
        c.fillStyle = '#f3e6c4'; c.fillRect(-s * 0.32, 0, s * 0.64, s * 1.8);
        c.save(); c.translate(0, -s * 0.1); c.scale(1, f);
        c.fillStyle = '#ffb347';
        c.beginPath(); c.moveTo(0, -s * 1.7); c.quadraticCurveTo(s * 0.75, -s * 0.6, 0, 0); c.quadraticCurveTo(-s * 0.75, -s * 0.6, 0, -s * 1.7); c.fill();
        c.fillStyle = '#fff1b8';
        c.beginPath(); c.moveTo(0, -s * 1.0); c.quadraticCurveTo(s * 0.3, -s * 0.4, 0, 0); c.quadraticCurveTo(-s * 0.3, -s * 0.4, 0, -s * 1.0); c.fill();
        c.restore(); c.restore();
    };
    D.twinkle = function (c, p) {
        var k = Math.sin(Math.PI * p.age / p.life), s = p.s * (0.4 + 0.6 * k);
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.globalAlpha *= k;
        c.fillStyle = p.c;
        c.beginPath();
        for (var i = 0; i < 4; i++) {
            c.rotate(Math.PI / 2);
            c.moveTo(0, 0); c.quadraticCurveTo(s * 0.12, -s * 0.12, 0, -s); c.quadraticCurveTo(-s * 0.12, -s * 0.12, 0, 0);
        }
        c.fill(); c.restore();
    };
    D.dust = function (c, p) {
        c.save(); c.globalCompositeOperation = 'lighter';
        glow(c, p.x, p.y, p.s * 4, p.rgb || '255,210,31', 0.5);
        c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill();
        c.restore();
    };
    D.rocket = function (c, p) {
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#ffe9a3'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); c.stroke();
        c.restore();
    };
    D.spark = function (c, p) {
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = p.c; c.lineWidth = p.size; c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.px, p.py); c.lineTo(p.x, p.y); c.stroke();
        c.restore();
    };
    D.flash = function (c, p) {
        c.save(); c.globalCompositeOperation = 'lighter';
        c.globalAlpha *= 0.35 * (1 - p.age / p.life);
        glow(c, p.x, p.y, p.r, '255,236,170', 1);
        c.restore();
    };

    /* ---------- particle kinds: update ---------- */
    U.rocket = function (p, dt) {
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        acc.tr = (acc.tr || 0) + dt;
        if (acc.tr > 0.03) {
            acc.tr = 0;
            add({ k: 'dust', x: p.x, y: p.y, vx: rnd(-12, 12), vy: rnd(8, 40), s: 1.3, c: '#ffe9a3', life: 0.45, a: 0.8, drag: 0.5 });
        }
        if (p.y <= p.ty) { explode(p.x, p.y, p.pal); return false; }
        return true;
    };
    U.spark = function (p, dt) { p.px = p.x; p.py = p.y; return gUpdate(p, dt); };
    U.flash = function (p, dt) { p.age += dt; return p.age < p.life; };
    U.splash = U.flash;
    U.drop = function (p, dt) {
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y >= p.floor) { add({ k: 'splash', x: p.x, y: p.floor, life: 0.35 }); return false; }
        return true;
    };
    U.bat = function (p, dt) {
        p.age += dt; p.x += p.vx * dt; p.y = p.y0 + Math.sin(p.age * 2.2 + p.sp) * 28 * S;
        return p.x > -120 && p.x < W + 120 && p.age < p.life;
    };

    /* ---------- fireworks ---------- */
    function explode(x, y, pal) {
        var n = Math.round((mob ? 34 : 56) * rnd(0.9, 1.2)), sp = rnd(210, 350) * S, ring = Math.random() < 0.35;
        for (var i = 0; i < n; i++) {
            var a = (i / n) * TAU + rnd(-0.05, 0.05), v = ring ? sp : sp * rnd(0.25, 1);
            add({ k: 'spark', x: x, y: y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 110, drag: 1.5,
                  life: rnd(1.1, 1.8), size: rnd(1.4, 2.4), c: i % 7 === 0 ? '#ffffff' : pick(pal), fs: 1 });
        }
        add({ k: 'flash', x: x, y: y, r: 130 * S, life: 0.35 });
    }
    function launch() {
        var pal = Math.random() < 0.5 ? GOLD : MIX, x = rnd(W * 0.12, W * 0.88), ty = rnd(H * 0.16, H * 0.48);
        add({ k: 'rocket', x: x, y: H + 10, ty: ty, vx: rnd(-25, 25), vy: -(H - ty) / rnd(0.85, 1.25), pal: pal, life: 4 });
    }

    /* ---------- spawners ---------- */
    var BALLOON_COL = ['#d4af37', '#e63946', '#2a6fdb', '#f5f5f5', '#2fb36b'];
    var HEART_COL = ['#ff6b81', '#ff8fa3', '#d4af37', '#ffd9e0', '#e63950'];
    var PETAL_COL = ['#ffc2d1', '#ffe0e8', '#ffffff', '#ffb3c6'];
    var CONF_COL = ['#d4af37', '#ffd21f', '#ffffff', '#e63946', '#2a6fdb', '#2fb36b'];

    function confetti(colors, fromTop, n) {
        for (var i = 0; i < n; i++) add({ k: 'confetti', x: rnd(0, W), y: fromTop ? rnd(-30, -6) : rnd(0, H * 0.3),
            vx: rnd(-40, 40), vy: rnd(90, 210), g: 25, drag: 0.35, s: rnd(3.5, 6.5) * S, c: pick(colors), rot: rnd(0, TAU),
            vr: rnd(-5, 5), sway: 26, sf: rnd(1, 2.5), life: 14 });
    }
    function confettiPop(x, y, colors, n, a0, a1) {
        for (var i = 0; i < n; i++) {
            var a = rnd(a0, a1), v = rnd(380, 860) * S;
            add({ k: 'confetti', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 520, drag: 1.5, s: rnd(3.5, 6.5) * S,
                  c: pick(colors), rot: rnd(0, TAU), vr: rnd(-8, 8), sway: 10, life: 9 });
        }
    }
    function balloon() {
        add({ k: 'balloon', x: rnd(W * 0.04, W * 0.96), y: H + 70 * S, vy: -rnd(55, 115), s: rnd(15, 25) * S, c: pick(BALLOON_COL),
              sway: 22, sf: rnd(0.8, 1.6), life: 30 });
    }
    function heart() {
        add({ k: 'heart', x: rnd(0, W), y: H + 30, vy: -rnd(40, 95), s: rnd(8, 19) * S, c: pick(HEART_COL), a: rnd(0.55, 0.9),
              sway: 24, sf: rnd(0.8, 1.8), life: 30 });
    }
    function cap() {
        add({ k: 'cap', x: rnd(0, W), y: -30, vy: rnd(70, 130), g: 8, s: rnd(13, 20) * S, rot: rnd(-0.5, 0.5), vr: rnd(-1.8, 1.8),
              sway: 34, sf: rnd(0.8, 1.6), life: 20 });
    }
    function petal() {
        var flower = Math.random() < 0.22;
        add({ k: flower ? 'sampaguita' : 'petal', x: rnd(-20, W + 20), y: rnd(-40, -10), vx: rnd(-15, 15), vy: rnd(40, 95),
              s: (flower ? rnd(7, 11) : rnd(5, 9)) * S, c: pick(PETAL_COL), rot: rnd(0, TAU), vr: rnd(-1.5, 1.5), sway: 34,
              sf: rnd(0.9, 1.9), life: 24, a: 0.92 });
    }
    function drop() {
        add({ k: 'drop', x: rnd(-60, W + 40), y: rnd(-40, -5), vx: -95, vy: rnd(760, 1050), floor: H - rnd(0, 16), life: 4 });
    }
    function candle() {
        add({ k: 'flame', x: rnd(W * 0.04, W * 0.96), y: H + 40, vy: -rnd(24, 46), s: rnd(6, 9) * S, sway: 14, sf: rnd(0.6, 1.2), life: rnd(13, 17) });
    }
    function bat() {
        var dir = Math.random() < 0.5 ? 1 : -1, y0 = rnd(H * 0.12, H * 0.6);
        add({ k: 'bat', x: dir > 0 ? -60 : W + 60, y: y0, y0: y0, vx: dir * rnd(110, 190), s: rnd(11, 17) * S, life: 40 });
    }
    function pumpkin() {
        add({ k: 'pumpkin', x: rnd(W * 0.06, W * 0.94), y: H + 50, vy: -rnd(28, 52), s: rnd(15, 24) * S, sway: 16, sf: rnd(0.6, 1.2), life: 40 });
    }
    function twinkle(top) {
        add({ k: 'twinkle', x: rnd(0, W), y: rnd(top, H * 0.9), s: rnd(7, 16) * S, c: pick(['#fff2b0', '#ffd21f', '#ffffff']), rot: rnd(0, 1), vr: 0.3, life: rnd(1.2, 2.4) });
    }
    function sparkle() {
        add({ k: 'dust', x: rnd(0, W), y: -10, vy: rnd(30, 70), vx: rnd(-8, 8), s: rnd(1.2, 2.2) * S, c: '#ffe9a3', sway: 12, sf: rnd(1, 2), life: 22, a: 0.8 });
    }
    function rising(rgb, col) {
        add({ k: 'dust', x: rnd(0, W), y: H + 10, vy: -rnd(25, 60), vx: rnd(-8, 8), s: rnd(1.4, 2.6) * S, c: col, rgb: rgb, sway: 12, sf: rnd(1, 2), life: 22, a: 0.8 });
    }

    /* Baybayin letters (falls back to Filipino words if the device has no Baybayin font) */
    var BAYBAYIN = ['\u1700', '\u1701', '\u1702', '\u1703', '\u1704', '\u1705', '\u1706', '\u1707', '\u1708', '\u1709', '\u170A', '\u170B', '\u170C', '\u170E', '\u170F', '\u1710', '\u1711'];
    var WORDS = ['Wika', 'Bayani', 'Mabuhay', 'Sulat', 'Bayan', 'Kultura', 'Pilipinas'];
    var baybayinOK = null;
    function hasBaybayin() {
        if (baybayinOK !== null) return baybayinOK;
        try {
            var a = document.createElement('canvas'); a.width = a.height = 48;
            var x = a.getContext('2d');
            x.font = '32px "Noto Sans Tagalog","Segoe UI Historic","Segoe UI Symbol",serif'; x.textBaseline = 'alphabetic';
            var sig = function (ch) {
                x.clearRect(0, 0, 48, 48); x.fillText(ch, 4, 36);
                var d = x.getImageData(0, 0, 48, 48).data, s = 0;
                for (var i = 3; i < d.length; i += 4) s += d[i] * (((i >> 2) % 97) + 1);
                return s;
            };
            var s1 = sig('\u1703'), s2 = sig('\u1704'), tofu = sig('\u0378');
            baybayinOK = s1 > 0 && s1 !== tofu && s2 !== tofu && s1 !== s2;
        } catch (e) { baybayinOK = false; }
        return baybayinOK;
    }
    function word() {
        var b = hasBaybayin(), size = (b ? rnd(26, 46) : rnd(15, 24)) * S;
        add({ k: 'word', x: rnd(W * 0.05, W * 0.95), y: H + 30, vy: -rnd(26, 58), sway: 16, sf: rnd(0.7, 1.4), life: 30, a: 0.75,
              txt: b ? pick(BAYBAYIN) : pick(WORDS),
              font: (b ? '' : 'italic ') + size.toFixed(0) + 'px ' + (b ? '"Noto Sans Tagalog","Segoe UI Historic","Segoe UI Symbol",serif' : 'Fraunces, Georgia, serif') });
    }

    /* ---------- fixed pieces (drawn every frame) ---------- */
    function sun(c, cx, cy, r, al, rot) {
        c.save(); c.translate(cx, cy); c.globalAlpha = al;
        glow(c, 0, 0, r * 3.2, '252,209,22', 0.5);
        c.fillStyle = '#fcd116';
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.rotate(rot);
        for (var i = 0; i < 8; i++) {
            c.rotate(Math.PI / 4);
            c.beginPath(); c.moveTo(r * 1.25, -r * 0.14); c.lineTo(r * 2.4, 0); c.lineTo(r * 1.25, r * 0.14); c.closePath(); c.fill();
        }
        c.restore();
    }
    function garland(c, tm, al) {
        var n = Math.max(3, Math.round(W / 230)), seg = W / n, y0 = navB + 8, cols = ['#ffd21f', '#ff5a5f', '#4cd964', '#5ac8fa', '#ffffff'];
        c.save(); c.globalAlpha = al;
        c.strokeStyle = 'rgba(212,175,55,.5)'; c.lineWidth = 1.2;
        for (var s = 0; s < n; s++) {
            var x0 = s * seg, x1 = x0 + seg, cx = x0 + seg / 2, cy = y0 + 46 * S;
            c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y0); c.stroke();
            var bulbs = Math.max(4, Math.round(seg / 36));
            for (var b = 1; b < bulbs; b++) {
                var u = b / bulbs, iu = 1 - u;
                var bx = iu * iu * x0 + 2 * iu * u * cx + u * u * x1, by = iu * iu * y0 + 2 * iu * u * cy + u * u * y0;
                var k = 0.55 + 0.45 * Math.sin(tm * 3 + s * 1.7 + b * 2.1), col = cols[(s + b) % cols.length];
                c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = al * k;
                var g = c.createRadialGradient(bx, by + 5, 0, bx, by + 5, 15 * S);
                g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
                c.fillStyle = g; c.beginPath(); c.arc(bx, by + 5, 15 * S, 0, TAU); c.fill(); c.restore();
                c.globalAlpha = al * (0.7 + 0.3 * k); c.fillStyle = col;
                c.beginPath(); c.arc(bx, by + 5, 3 * S, 0, TAU); c.fill();
            }
        }
        c.restore();
    }
    var PAROL_COL = ['#ffd21f', '#e63946', '#2a9d5c', '#ff8a1f', '#d4af37', '#4dabf7'];
    function parols(c, tm, al) {
        var xs = mob ? [0.18, 0.5, 0.82] : [0.07, 0.2, 0.36, 0.52, 0.68, 0.82, 0.94];
        c.save(); c.globalAlpha = al;
        for (var i = 0; i < xs.length; i++) {
            var R = (mob ? 17 : 15 + (i * 7 % 13)) * S, L = (34 + (i * 53 % 80)) * S, x = xs[i] * W, y = navB;
            var sw = Math.sin(tm * 1.1 + i * 1.3) * 0.07, ex = x + Math.sin(sw) * L, ey = y + Math.cos(sw) * L;
            var col = PAROL_COL[i % PAROL_COL.length], pulse = 0.75 + 0.25 * Math.sin(tm * 2.5 + i * 1.7);
            c.strokeStyle = 'rgba(212,175,55,.55)'; c.lineWidth = 1;
            c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
            c.save(); c.translate(ex, ey + R); c.rotate(sw * 1.2);
            c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = al * pulse * 0.55;
            glow(c, 0, 0, R * 2.6, '255,200,90', 0.9); c.restore();
            c.globalAlpha = al;
            c.strokeStyle = col; c.lineWidth = 1.6;
            for (var q = 0; q < 3; q++) {   // tail streamers
                var tx = (q - 1) * R * 0.55, wob = Math.sin(tm * 3 + i + q) * R * 0.18;
                c.beginPath(); c.moveTo(tx * 0.6, R * 0.8); c.quadraticCurveTo(tx + wob, R * 1.5, tx * 1.3 + wob, R * 2.0); c.stroke();
            }
            starPath(c, R, R * 0.48, 5);
            var g = c.createRadialGradient(0, 0, 0, 0, 0, R);
            g.addColorStop(0, '#fff6c8'); g.addColorStop(0.55, col); g.addColorStop(1, 'rgba(0,0,0,.35)');
            c.fillStyle = g; c.fill();
            c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; c.stroke();
            c.restore();
        }
        c.restore();
    }

    /* ---------- the twelve themes ---------- */
    var THEMES = {
        1: { name: 'New Year', burst: 7,
             go: function () {
                 if (t < 6) { every('r', 0.55, launch); every('b', 0.6, balloon); }
                 once('c1', 5.2, function () { confettiPop(W * 0.05, H, CONF_COL, 40, -1.35, -0.9); confettiPop(W * 0.95, H, CONF_COL, 40, -2.25, -1.8); confetti(CONF_COL, true, 60); });
             } },
        2: { name: "Valentine's Day", burst: 6, persist: true,
             go: function () { every('h', 0.13, heart); },
             amb: function () { every('h', 1.1, heart); } },
        3: { name: 'Graduation', burst: 6,
             go: function () { every('c', 0.025, function () { confetti(CONF_COL, true, 1); }); every('g', 0.35, cap); once('p', 0.4, function () { confettiPop(W * 0.1, H, CONF_COL, 30, -1.3, -0.8); confettiPop(W * 0.9, H, CONF_COL, 30, -2.3, -1.8); }); } },
        4: { name: 'Summer', burst: 6, persist: true,
             fixed: function (c, tm, al) {
                 var r = (mob ? 15 : 22) * S;
                 sun(c, W - (mob ? 46 : 90) * S, navB + (mob ? 70 : 100) * S, r, al * (0.3 + 0.08 * Math.sin(tm * 1.4)), tm * 0.12);
             },
             go: function () {
                 if (day === 9) { every('f', 0.03, function () { confetti(FLAG, true, 1); }); }
                 every('d', 0.12, function () { rising('252,209,22', '#ffd21f'); });
             },
             amb: function () { every('d', 1.4, function () { rising('252,209,22', '#ffd21f'); }); } },
        5: { name: 'Flores de Mayo', burst: 6, persist: true,
             go: function () { every('p', 0.09, petal); },
             amb: function () { every('p', 1.2, petal); } },
        6: { name: 'Independence Day', burst: 7,
             fixed: function (c, tm, al) {
                 var k = tm < THEMES[6].burst ? 1 : Math.max(0, 1 - (tm - THEMES[6].burst) / 1.5);
                 sun(c, W / 2, H * 0.3, 66 * S, al * k * 0.2, tm * 0.1);
             },
             go: function () {
                 every('f', day === 12 ? 0.018 : 0.035, function () { confetti(FLAG, true, 1); });
                 once('pop', 0.5, function () { confettiPop(W * 0.08, H, FLAG, 40, -1.3, -0.85); confettiPop(W * 0.92, H, FLAG, 40, -2.3, -1.85); });
             } },
        7: { name: 'Rainy season', burst: 6, persist: true,
             go: function () { every('d', 0.007, drop); },
             amb: function () { every('d', 0.03, drop); } },
        8: { name: 'Buwan ng Wika', burst: 6, persist: true,
             go: function () { every('w', 0.28, word); },
             amb: function () { every('w', 2.2, word); } },
        9: { name: 'Ber months', burst: 5, persist: true,
             fixed: function (c, tm, al) { garland(c, tm, al); },
             go: function () { every('s', 0.14, function () { rising('255,210,31', '#ffd21f'); }); } },
        10: { name: 'Halloween', burst: 7, persist: true,
              go: function () { if (t < 5.5) { every('b', 0.8, bat); every('p', 1.1, pumpkin); } },
              amb: function () { every('b', 9, bat); every('p', 12, pumpkin); } },
        11: { name: 'Undas', burst: 6, persist: true,
              go: function () { every('c', 0.5, candle); },
              amb: function () { every('c', 1.7, candle); } },
        12: { name: 'Christmas', burst: 6, persist: true,
              fixed: function (c, tm, al) { parols(c, tm, al); },
              go: function () {
                  every('t', 0.14, function () { twinkle(navB + 10); }); every('s', 0.12, sparkle);
                  if (day >= 31) { every('r', 0.6, launch); }
              },
              amb: function () {
                  every('t', 0.7, function () { twinkle(navB + 10); }); every('s', 0.5, sparkle);
                  if (day >= 31) { every('r', 2.4, launch); }
              } }
    };
    /* New Year's Day keeps the fireworks going a bit longer */
    function themeLabel() {
        if (month === 12 && day === 31) return "New Year's Eve";
        if (month === 1 && day === 1) return "New Year's Day";
        return theme.name;
    }

    /* ---------- loop ---------- */
    function frame(ts) {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        if (!last) last = ts;
        var dt = (ts - last) / 1000;
        var ambient = t > theme.burst && theme.persist;
        if (ambient && dt < 0.033) return;          // gentle phase runs at ~30 fps to save battery
        last = ts;
        if (dt > 0.05) dt = 0.05;
        DT = dt; t += dt;

        if (t <= theme.burst) { theme.go(); } else if (theme.amb) { theme.amb(); }

        var i, p, fa = Math.min(1, t / 1.2);
        ctx.clearRect(0, 0, W, H);
        if (theme.fixed) theme.fixed(ctx, t, fa);

        for (i = P.length - 1; i >= 0; i--) {
            if (!(U[P[i].k] || gUpdate)(P[i], dt)) P.splice(i, 1);
        }
        for (i = 0; i < P.length; i++) {
            p = P[i];
            ctx.globalAlpha = Math.max(0, Math.min(1, p.a * Math.min(1, p.age / 0.35, (p.life - p.age) / 0.8)));
            D[p.k](ctx, p);
        }
        ctx.globalAlpha = 1;

        if (!theme.persist && t > theme.burst && !P.length) stop();
    }
    function start() {
        if (!enabled || !theme) return;
        started = true;
        t = 0; P.length = 0; acc = {}; last = 0;
        cv.style.display = 'block';
        if (!running) { running = true; raf = requestAnimationFrame(frame); }
    }
    function stop() {
        running = false; cancelAnimationFrame(raf);
        if (ctx) ctx.clearRect(0, 0, W, H);
        if (cv) cv.style.display = 'none';
    }

    /* ---------- setup ---------- */
    function resize() {
        W = window.innerWidth; H = window.innerHeight;
        mob = W < 700; Q = mob ? 0.55 : 1;
        dpr = Math.min(window.devicePixelRatio || 1, mob ? 1.5 : 2);
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        S = Math.max(0.6, Math.min(1.25, Math.min(W, H) / 780));
        var nb = document.querySelector('.navbar, header, nav');
        navB = nb ? Math.max(0, Math.min(120, nb.getBoundingClientRect().bottom)) : 0;
    }
    function setButton() {
        btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        var txt = themeLabel() + ' effects: ' + (enabled ? 'on' : 'off');
        btn.title = txt; btn.setAttribute('aria-label', txt);
        btn.classList.toggle('off', !enabled);
    }
    function init() {
        theme = THEMES[month];
        reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var pref = null;
        try { pref = localStorage.getItem('seasonFx'); } catch (e) {}
        enabled = qs.get('fx') === 'on' ? true : (pref ? pref === 'on' : !reduce);

        var st = document.createElement('style');
        st.textContent =
            '#season-fx{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2500;display:none}' +
            '#season-toggle{position:fixed;left:16px;bottom:16px;z-index:2600;width:42px;height:42px;border-radius:50%;cursor:pointer;' +
            'display:grid;place-items:center;padding:0;background:rgba(10,10,10,.85);border:1px solid #d4af37;color:#d4af37;' +
            'backdrop-filter:blur(4px);transition:transform .2s ease,box-shadow .2s ease,opacity .2s ease}' +
            '#season-toggle:hover,#season-toggle:focus-visible{transform:scale(1.08);box-shadow:0 0 0 3px rgba(212,175,55,.25);outline:none}' +
            '#season-toggle svg{width:20px;height:20px}' +
            '#season-toggle.off{opacity:.6}#season-toggle.off::after{content:"";position:absolute;width:26px;height:2px;background:#d4af37;transform:rotate(-45deg)}' +
            '@media (prefers-reduced-motion:reduce){#season-toggle{transition:none}}';
        document.head.appendChild(st);

        cv = document.createElement('canvas'); cv.id = 'season-fx'; cv.setAttribute('aria-hidden', 'true');
        document.body.appendChild(cv);
        ctx = cv.getContext('2d');

        btn = document.createElement('button');
        btn.id = 'season-toggle'; btn.type = 'button';
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z"/><path d="M19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" opacity=".8"/></svg>';
        document.body.appendChild(btn);
        btn.addEventListener('click', function () {
            enabled = !enabled;
            try { localStorage.setItem('seasonFx', enabled ? 'on' : 'off'); } catch (e) {}
            setButton();
            if (enabled) start(); else stop();
        });

        resize(); setButton();
        var tm; window.addEventListener('resize', function () { clearTimeout(tm); tm = setTimeout(resize, 150); });
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) { if (running) { cancelAnimationFrame(raf); } }
            else if (running) { last = 0; raf = requestAnimationFrame(frame); }
        });

        function go() { if (!started && enabled) start(); }
        if (document.body.classList.contains('is-loading')) {
            var mo = new MutationObserver(function () {
                if (!document.body.classList.contains('is-loading')) { mo.disconnect(); setTimeout(go, 450); }
            });
            mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
            setTimeout(function () { mo.disconnect(); go(); }, 9000);   // safety: never wait forever
        } else if (document.readyState === 'complete') { setTimeout(go, 300); }
        else { window.addEventListener('load', function () { setTimeout(go, 300); }); }
    }

    if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
