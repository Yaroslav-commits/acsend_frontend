/* ================= ASCEND · FX (canvas-частицы) и SFX (синтез звука, без файлов) ================= */
(function () {
  'use strict';
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('ascend:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ascend:' + k, JSON.stringify(v)); } catch (e) {} },
  };
  window.LS = LS;

  /* ───────────── FX ───────────── */
  let cv, ctx, W = 0, H = 0, dpr = 1, running = false;
  const parts = [], beams = [], rings = [], orbs = [];

  function init() {
    cv = document.getElementById('fx');
    if (!cv) return;
    ctx = cv.getContext('2d');
    resize();
    addEventListener('resize', resize);
  }
  function resize() {
    if (!cv) return;
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function kick() { if (!running && ctx) { running = true; requestAnimationFrame(loop); } }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };

  function loop() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const now = performance.now();
    // лучи
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i], t = (now - b.t0) / b.dur;
      if (t >= 1) { beams.splice(i, 1); continue; }
      const grow = Math.min(1, t / .25), fade = t > .7 ? 1 - (t - .7) / .3 : 1;
      const ex = b.a.x + (b.b.x - b.a.x) * grow, ey = b.a.y + (b.b.y - b.a.y) * grow;
      const wv = b.w * fade * (0.85 + Math.random() * .3);
      ctx.lineCap = 'round';
      ctx.strokeStyle = b.color; ctx.globalAlpha = .35 * fade; ctx.lineWidth = wv * 2.2;
      ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.globalAlpha = .9 * fade; ctx.lineWidth = wv;
      ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = wv * .38;
      ctx.beginPath(); ctx.moveTo(b.a.x, b.a.y); ctx.lineTo(ex, ey); ctx.stroke();
      if (Math.random() < .7) spawn(ex, ey, b.color, 3, 7);
    }
    // сферы
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i], t = Math.min(1, (now - o.t0) / o.dur);
      const e = t * t * (3 - 2 * t);
      const x = o.a.x + (o.b.x - o.a.x) * e, y = o.a.y + (o.b.y - o.a.y) * e - Math.sin(t * Math.PI) * 30;
      o.trail.push({ x, y }); if (o.trail.length > 14) o.trail.shift();
      o.trail.forEach((p, k) => {
        const a = k / o.trail.length;
        glow(p.x, p.y, o.r * a, o.color, a * .6);
      });
      glow(x, y, o.r * 1.6, o.color, .9); glow(x, y, o.r * .7, '#ffffff', 1);
      if (t >= 1) { orbs.splice(i, 1); o.done(); }
    }
    // кольца
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i], t = (now - r.t0) / r.dur;
      if (t >= 1) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - t; ctx.strokeStyle = r.color; ctx.lineWidth = r.lw * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.2 + t * .8), 0, 6.283); ctx.stroke();
    }
    // частицы
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= 1;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy;
      const a = p.life / p.max;
      ctx.globalAlpha = a;
      if (p.type === 'streak') {
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size * a + .5;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 2.6, p.y - p.vy * 2.6); ctx.stroke();
      } else if (p.type === 'plus') {
        ctx.fillStyle = p.color; const s = p.size;
        ctx.fillRect(p.x - s, p.y - s / 3, s * 2, s / 1.5); ctx.fillRect(p.x - s / 3, p.y - s, s / 1.5, s * 2);
      } else {
        glow(p.x, p.y, p.size * (0.5 + a), p.color, a);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (parts.length || beams.length || rings.length || orbs.length) requestAnimationFrame(loop);
    else { running = false; ctx.clearRect(0, 0, W, H); }
  }
  function glow(x, y, r, color, a) {
    if (r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  function spawn(x, y, color, n, speed, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rnd(-o.spread, o.spread) : rnd(0, 6.283), v = rnd(speed * .35, speed);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? .12, drag: o.drag ?? .94, life: o.life ?? rnd(22, 40),
        max: o.life ?? 40, color: Math.random() < .25 ? '#ffffff' : color, size: o.size ?? rnd(1.5, 3.5), type: o.type || 'streak' });
    }
    kick();
  }

  const FX = {
    init, center,
    sparks(x, y, color, n = 26, speed = 9) { spawn(x, y, color, n, speed); },
    burst(x, y, color, big = 1) {
      spawn(x, y, color, Math.round(30 * big), 10 * big);
      spawn(x, y, color, Math.round(10 * big), 3 * big, { type: 'dot', g: 0, size: 14 * big, life: 22 });
      rings.push({ x, y, r: 70 * big, lw: 8 * big, color, t0: performance.now(), dur: 380 });
      kick();
    },
    ring(x, y, color, r = 80) { rings.push({ x, y, r, lw: 6, color, t0: performance.now(), dur: 450 }); kick(); },
    rise(el, color, n = 34) {
      const c = center(el);
      for (let i = 0; i < n; i++) {
        parts.push({ x: c.x + rnd(-c.w / 2, c.w / 2), y: c.y + c.h / 2 - rnd(0, 20), vx: rnd(-.3, .3), vy: -rnd(1.5, 4.5), g: -.02, drag: .99,
          life: rnd(30, 60), max: 60, color: Math.random() < .3 ? '#ffffff' : color, size: rnd(2, 5), type: 'dot' });
      }
      kick();
    },
    flames(el, color = '#ff7a1a', n = 18) {
      const c = center(el);
      for (let i = 0; i < n; i++) parts.push({ x: c.x + rnd(-c.w / 2.5, c.w / 2.5), y: c.y + rnd(0, c.h / 3), vx: rnd(-.4, .4), vy: -rnd(1, 3),
        g: -.03, drag: .97, life: rnd(20, 40), max: 40, color: Math.random() < .5 ? color : '#ffd23a', size: rnd(4, 9), type: 'dot' });
      kick();
    },
    heal(el) {
      const c = center(el);
      for (let i = 0; i < 14; i++) parts.push({ x: c.x + rnd(-c.w / 2, c.w / 2), y: c.y + rnd(-c.h / 3, c.h / 3), vx: 0, vy: -rnd(.6, 1.8), g: 0, drag: 1,
        life: rnd(30, 50), max: 50, color: '#5dff9a', size: rnd(3, 6), type: 'plus' });
      kick();
    },
    orb(a, b, color, dur = 420, r = 16) { return new Promise(done => { orbs.push({ a, b, color, dur, r, t0: performance.now(), trail: [], done }); kick(); }); },
    beam(a, b, color, w = 26, dur = 700) { beams.push({ a, b, color, w, dur, t0: performance.now() }); kick(); return new Promise(r => setTimeout(r, dur * .3)); },
    clear() { parts.length = beams.length = rings.length = orbs.length = 0; },
  };
  window.FX = FX;

  /* ───────────── SFX ───────────── */
  let ac = null, noiseBuf = null, master = null;
  const SFX = { on: LS.get('sound', true) };
  function A() {
    if (!SFX.on) return null;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = .55; master.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { return null; }
    return ac;
  }
  function env(g, t, vol, att, dur) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone({ type = 'sine', f = 440, f2, dur = .15, vol = .2, att = .005, delay = 0 }) {
    const a = A(); if (!a) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, vol, att, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
  }
  function noise({ dur = .2, vol = .3, type = 'lowpass', f = 1200, f2, q = 1, delay = 0, att = .003 }) {
    const a = A(); if (!a) return;
    const t = a.currentTime + delay, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, vol, att, dur); s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  }
  const bank = {
    tap: () => tone({ type: 'square', f: 700, f2: 950, dur: .05, vol: .04 }),
    whoosh: () => noise({ type: 'bandpass', f: 400, f2: 2400, q: 1.5, dur: .25, vol: .25 }),
    reveal: () => { noise({ type: 'bandpass', f: 300, f2: 3000, q: 1, dur: .2, vol: .3 }); tone({ f: 90, f2: 45, dur: .25, vol: .5, delay: .12 }); },
    hit: () => { noise({ f: 2200, f2: 250, dur: .18, vol: .55 }); tone({ f: 140, f2: 45, dur: .2, vol: .6 }); },
    crit: () => { bank.hit(); tone({ type: 'square', f: 1400, f2: 500, dur: .12, vol: .12 }); noise({ type: 'highpass', f: 3000, dur: .1, vol: .2, delay: .03 }); },
    block: () => { tone({ type: 'triangle', f: 1100, dur: .18, vol: .25 }); tone({ type: 'triangle', f: 1650, dur: .12, vol: .15 }); noise({ type: 'highpass', f: 4000, dur: .06, vol: .2 }); },
    charge: () => { tone({ type: 'sawtooth', f: 90, f2: 300, dur: .55, vol: .07, att: .05 }); tone({ f: 220, f2: 880, dur: .55, vol: .07, att: .08 }); noise({ type: 'bandpass', f: 500, f2: 3000, q: 3, dur: .5, vol: .08 }); },
    blast: () => { noise({ type: 'bandpass', f: 600, f2: 3500, q: 1, dur: .35, vol: .35 }); tone({ type: 'sawtooth', f: 180, f2: 900, dur: .3, vol: .12 }); },
    boom: () => { noise({ f: 900, f2: 80, dur: .5, vol: .7 }); tone({ f: 80, f2: 30, dur: .5, vol: .7 }); },
    ult: () => { noise({ f: 300, f2: 5000, dur: 1.0, vol: .45, att: .1 }); tone({ type: 'sawtooth', f: 70, f2: 35, dur: 1.1, vol: .25, att: .1 }); tone({ type: 'square', f: 300, f2: 1400, dur: .7, vol: .06, att: .2 }); },
    cutin: () => { noise({ type: 'bandpass', f: 1500, f2: 200, q: .8, dur: .35, vol: .35 }); tone({ type: 'square', f: 660, dur: .08, vol: .08 }); tone({ type: 'square', f: 990, dur: .12, vol: .08, delay: .08 }); },
    transform: () => { [330, 440, 554, 660, 880].forEach((f, i) => tone({ type: 'triangle', f, dur: .5, vol: .1, delay: i * .07 })); noise({ type: 'highpass', f: 1500, f2: 6000, dur: .8, vol: .15, att: .2 }); },
    ko: () => { tone({ f: 220, f2: 30, dur: .7, vol: .6 }); noise({ f: 700, f2: 60, dur: .6, vol: .5 }); },
    read: () => { tone({ type: 'square', f: 880, dur: .07, vol: .09 }); tone({ type: 'square', f: 1320, dur: .1, vol: .09, delay: .07 }); },
    bad: () => { tone({ type: 'square', f: 300, f2: 200, dur: .15, vol: .08 }); tone({ type: 'square', f: 200, f2: 120, dur: .2, vol: .08, delay: .12 }); },
    heal: () => { tone({ f: 660, f2: 990, dur: .25, vol: .1 }); tone({ f: 990, f2: 1320, dur: .25, vol: .06, delay: .1 }); },
    dodge: () => noise({ type: 'bandpass', f: 2500, f2: 600, q: 2, dur: .18, vol: .25 }),
    swap: () => noise({ type: 'bandpass', f: 300, f2: 1800, q: 1.2, dur: .3, vol: .25 }),
    awaken: () => { [262, 330, 392, 523, 659, 784].forEach((f, i) => tone({ type: 'sawtooth', f, dur: .6, vol: .05, delay: i * .05 })); noise({ f: 200, f2: 6000, dur: 1, vol: .25, att: .3 }); },
    event: () => { tone({ type: 'triangle', f: 392, dur: .2, vol: .12 }); tone({ type: 'triangle', f: 523, dur: .3, vol: .12, delay: .15 }); },
    clash: () => noise({ type: 'bandpass', f: 800 + Math.random() * 1200, q: 4, dur: .08, vol: .2 }),
    surge: () => tone({ type: 'square', f: 1200, f2: 1800, dur: .12, vol: .1 }),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'triangle', f, dur: .35, vol: .15, delay: i * .12 })),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone({ type: 'triangle', f, dur: .4, vol: .12, delay: i * .15 })),
    summon: () => { tone({ type: 'sawtooth', f: 110, f2: 880, dur: 1.0, vol: .06, att: .3 }); noise({ type: 'bandpass', f: 200, f2: 4000, q: 2, dur: 1, vol: .15, att: .3 }); },
    rare: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => tone({ f, dur: .4, vol: .08, delay: i * .06 })),
    coin: () => { tone({ type: 'square', f: 988, dur: .06, vol: .06 }); tone({ type: 'square', f: 1319, dur: .18, vol: .06, delay: .06 }); },
  };
  SFX.play = name => { try { bank[name] && bank[name](); } catch (e) {} };
  SFX.toggle = () => { SFX.on = !SFX.on; LS.set('sound', SFX.on); if (SFX.on) SFX.play('tap'); return SFX.on; };
  SFX.unlock = () => A();
  window.SFX = SFX;
})();
