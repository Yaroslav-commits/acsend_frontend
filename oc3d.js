/* ================= 3D-боец (three.js, cel-shading + контур) =================
   Модель собирается процедурно из примитивов: никаких внешних файлов.
   window.OC3D.Viewer — интерактивная сцена; window.OC3D.snap() — PNG для карты 3:4.
*/
import * as THREE from './vendor/three.module.min.js';

const DEF = { hair: 'topknot', build: 'normal', extra: 'scarf', skin: '#e9b892', hair_color: '#e8e2d4', outfit: '#1f6b5a', outfit2: '#f2c14e', eyes: '#7dffe0' };
const BUILD = { lean: { w: .86, l: 1.04 }, normal: { w: 1, l: 1 }, heavy: { w: 1.24, l: .97 } };

let toonGrad = null;
function grad() {
  if (toonGrad) return toonGrad;
  const d = new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]);
  toonGrad = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  toonGrad.minFilter = toonGrad.magFilter = THREE.NearestFilter; toonGrad.needsUpdate = true;
  return toonGrad;
}
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* меш + контур («inverted hull») */
function part(parent, geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], o = {}) {
  const mat = o.emissive
    ? new THREE.MeshBasicMaterial({ color })
    : new THREE.MeshToonMaterial({ color, gradientMap: grad(), side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
  parent.add(m);
  if (o.outline !== false) {
    const ol = new THREE.Mesh(geo, OUTLINE);
    const k = o.ow ?? 1.06;
    ol.scale.set(k, k, k);
    m.add(ol);
  }
  return m;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
const sph = r => new THREE.SphereGeometry(r, 20, 16);

function buildFighter(look) {
  look = Object.assign({}, DEF, look || {});
  const B = BUILD[look.build] || BUILD.normal, w = B.w, L = B.l;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const C = c => new THREE.Color(c);
  const skin = C(look.skin), out = C(look.outfit), out2 = C(look.outfit2), hairC = C(look.hair_color);

  // ноги (широкая боевая стойка)
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(.17 * w * s, 1.0 * L, 0); hip.rotation.z = s * .16; hip.rotation.x = s * .18; body.add(hip);
    part(hip, cap(.12 * w, .34 * L), out, [0, -.26 * L, 0]);
    const knee = new THREE.Group(); knee.position.set(0, -.52 * L, 0); knee.rotation.x = -s * .22 - .05; hip.add(knee);
    part(knee, cap(.1 * w, .3 * L), out, [0, -.22 * L, 0]);
    part(knee, new THREE.BoxGeometry(.2 * w, .16, .32), out2, [0, -.47 * L, .05]);
    legs.push(hip);
  }
  // таз, пояс, торс
  part(body, cap(.22 * w, .12), out, [0, 1.06 * L, 0], [0, 0, Math.PI / 2], [1, 1, .8]);
  part(body, new THREE.CylinderGeometry(.26 * w, .27 * w, .1, 20), out2, [0, 1.16 * L, 0], [0, 0, 0], [1, 1, .78]);
  const chest = new THREE.Group(); chest.position.set(0, 1.2 * L, 0); body.add(chest);
  part(chest, cap(.25 * w, .32), out, [0, .3, 0], [0, 0, 0], [1.12, 1, .74]);
  // ворот-V
  part(chest, new THREE.ConeGeometry(.12, .22, 3), skin, [0, .52, .15], [Math.PI * 1.02, 0, 0], [1, 1, .3], { outline: false });
  // шея и голова
  part(chest, new THREE.CylinderGeometry(.08, .09, .14, 12), skin, [0, .68, 0]);
  const head = new THREE.Group(); head.position.set(0, .9, .01); chest.add(head);
  part(head, sph(.21), skin, [0, 0, 0], [0, 0, 0], [.92, 1.02, .96]);
  part(head, new THREE.ConeGeometry(.12, .14, 12), skin, [0, -.15, .06], [Math.PI, 0, 0], [1.2, 1, .9], { outline: false }); // подбородок
  // глаза — светящиеся и злые
  for (const s of [-1, 1]) {
    part(head, new THREE.BoxGeometry(.075, .026, .02), C(look.eyes), [.075 * s, .02, .19], [0, s * -.25, s * -.22], [1, 1, 1], { emissive: true, outline: false });
    part(head, new THREE.BoxGeometry(.1, .018, .02), C('#111'), [.08 * s, .07, .185], [0, s * -.25, s * -.35], [1, 1, 1], { outline: false });
  }
  // руки: передняя — кулак вперёд, задняя — у груди
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(.36 * w * s, .5, 0); chest.add(sh);
    part(sh, sph(.13 * w), out, [0, 0, 0]);
    const fwd = s === -1;
    sh.rotation.set(fwd ? -1.05 : -.55, 0, s * (fwd ? .35 : .55));
    part(sh, cap(.085 * w, .24), skin, [0, -.2, 0]);
    const el = new THREE.Group(); el.position.set(0, -.38, 0); el.rotation.x = fwd ? -.55 : -1.85; sh.add(el);
    part(el, cap(.08 * w, .22), skin, [0, -.17, 0]);
    part(el, new THREE.CylinderGeometry(.095 * w, .09 * w, .1, 14), out2, [0, -.25, 0]); // напульсник
    part(el, sph(.105 * w), out2, [0, -.38, 0], [0, 0, 0], [1, .9, 1.05]); // кулак
    arms.push(sh);
  }

  // волосы
  const hair = new THREE.Group(); head.add(hair);
  const R = rng(7);
  const capHair = () => part(hair, new THREE.SphereGeometry(.225, 20, 12, 0, Math.PI * 2, 0, Math.PI * .55), hairC, [0, .02, -.01], [-.25, 0, 0], [.98, 1.02, 1.02]);
  if (look.hair === 'spikes') {
    capHair();
    const spikes = [[0, .26, -.02, -.25, 0, .3], [-.14, .2, 0, -.1, .9, .26], [.14, .2, 0, -.1, -.9, .26], [-.2, .08, -.06, .1, 1.5, .24],
      [.2, .08, -.06, .1, -1.5, .24], [0, .2, -.16, -1.0, 0, .3], [-.11, .14, -.15, -.8, .6, .26], [.11, .14, -.15, -.8, -.6, .26], [0, .1, .18, .6, 0, .14]];
    for (const [x, y, z, rx, rz, h] of spikes) part(hair, new THREE.ConeGeometry(.075, h, 6), hairC, [x, y, z], [rx, 0, rz]);
  } else if (look.hair === 'short') {
    capHair();
    for (let i = 0; i < 6; i++) part(hair, new THREE.ConeGeometry(.05, .1, 5), hairC, [-.12 + i * .05, .12, .17], [1.5, 0, (R() - .5) * .4], [1, 1, 1], { ow: 1.1 });
  } else if (look.hair === 'flow') {
    capHair();
    part(hair, cap(.12, .5), hairC, [0, -.25, -.17], [.2, 0, 0], [1.4, 1, .6]);
    part(hair, new THREE.ConeGeometry(.08, .18, 5), hairC, [-.12, .1, .18], [1.9, 0, .3]);
    part(hair, new THREE.ConeGeometry(.08, .18, 5), hairC, [.1, .12, .18], [1.9, 0, -.4]);
  } else if (look.hair === 'mohawk') {
    for (let i = 0; i < 6; i++) part(hair, new THREE.ConeGeometry(.05, .22 - Math.abs(i - 2) * .02, 4), hairC, [0, .19 + Math.sin(i / 5 * Math.PI) * .05, .15 - i * .07], [-.4 - i * .18, 0, 0], [.6, 1, 1.3]);
  } else if (look.hair === 'topknot') {
    capHair();
    part(hair, sph(.08), hairC, [0, .27, -.06]);
    part(hair, new THREE.CylinderGeometry(.03, .03, .05, 8), out2, [0, .2, -.04]);
  }

  // аксессуары
  let flutter = null;
  if (look.extra === 'scarf') {
    part(chest, new THREE.TorusGeometry(.13, .055, 10, 20), out2, [0, .64, 0], [Math.PI / 2 + .15, 0, 0]);
    flutter = part(chest, new THREE.BoxGeometry(.12, .5, .03), out2, [.08, .5, -.2], [.9, 0, .2]);
    flutter.geometry.translate(0, -.25, 0);
  } else if (look.extra === 'pads') {
    for (const s of [-1, 1]) part(chest, new THREE.SphereGeometry(.17 * w, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), out2, [.37 * w * s, .56, 0], [0, 0, -s * .5], [1, .8, 1.05]);
  } else if (look.extra === 'cape') {
    const g = new THREE.PlaneGeometry(.75 * w, 1.15, 6, 10); g.translate(0, -.57, 0);
    flutter = part(chest, g, out2, [0, .58, -.2], [.18, 0, 0], [1, 1, 1], { double: true, outline: false });
  } else if (look.extra === 'visor') {
    part(head, new THREE.BoxGeometry(.38, .07, .06), C(look.eyes), [0, .04, .18], [0, 0, 0], [1, 1, 1], { emissive: true });
  }
  return { root, body, chest, head, arms, legs, flutter };
}

/* аура: пламя-конусы + частицы + молнии */
function buildAura(color, form) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const k = [0, .55, .85, 1.15][form] ?? 0;
  const flames = [];
  if (k > 0) {
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.ConeGeometry(.8 + i * .12, 2.6 + i * .3, 24, 1, true);
      const mat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .065 * k, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat); m.position.y = 1.3; g.add(m); flames.push(m);
    }
  }
  const N = form === 0 ? 0 : 60 + form * 50;
  const pos = new Float32Array(N * 3), sp = new Float32Array(N);
  const r = rng(3);
  for (let i = 0; i < N; i++) { const a = r() * 6.28, d = .45 + r() * .5; pos.set([Math.cos(a) * d, r() * 2.6, Math.sin(a) * d], i * 3); sp[i] = .6 + r() * 1.4; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: c.clone().lerp(new THREE.Color('#fff'), .45), size: .05, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(pts);
  let bolts = null;
  if (form >= 2) {
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(form * 6 * 3 * 2), 3));
    bolts = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: form >= 3 ? 0xffffff : c.clone().lerp(new THREE.Color('#fff'), .6), transparent: true, blending: THREE.AdditiveBlending }));
    g.add(bolts);
  }
  const light = new THREE.PointLight(c, 1.1 * k, 3.5); light.position.set(0, 1.2, .6); g.add(light);
  return { g, flames, pts, sp, bolts, N };
}
function animateAura(a, t) {
  a.flames.forEach((m, i) => { m.scale.set(1 + Math.sin(t * 9 + i) * .05, 1 + Math.sin(t * 7 + i * 2) * .08, 1 + Math.cos(t * 8 + i) * .05); m.rotation.y = t * (i % 2 ? .6 : -.6); });
  const p = a.pts.geometry.attributes.position;
  for (let i = 0; i < a.N; i++) { let y = p.getY(i) + a.sp[i] * .02; if (y > 2.7) y = 0; p.setY(i, y); }
  p.needsUpdate = true;
  if (a.bolts && Math.random() < .35) {
    const b = a.bolts.geometry.attributes.position, n = b.count / 2;
    for (let s = 0; s < n; s += 3) {
      const ang = Math.random() * 6.28, rad = .35 + Math.random() * .3; let x = Math.cos(ang) * rad, z = Math.sin(ang) * rad, y = .4 + Math.random() * 1.8;
      for (let j = 0; j < 3 && s + j < n; j++) {
        const nx = x + (Math.random() - .5) * .25, ny = y + .15 + Math.random() * .15, nz = z + (Math.random() - .5) * .25;
        b.setXYZ((s + j) * 2, x, y, z); b.setXYZ((s + j) * 2 + 1, nx, ny, nz); x = nx; y = ny; z = nz;
      }
    }
    b.needsUpdate = true; a.bolts.visible = true;
  } else if (a.bolts) a.bolts.visible = Math.random() < .5;
}

function makeScene(look, color, form) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(color), 3); rim.position.set(-2, 2, -3); scene.add(rim);
  const f = buildFighter(look); scene.add(f.root);
  const aura = buildAura(color, form); scene.add(aura.g);
  // тень
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
  const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = .01; scene.add(sh);
  return { scene, f, aura };
}
function pose(f, t, form) {
  const br = Math.sin(t * 2.2) * .015;
  f.body.position.y = br - .02;
  f.chest.rotation.x = .08 + Math.sin(t * 2.2) * .02;
  f.chest.rotation.y = -.25;
  f.head.rotation.y = .2;
  f.arms[0].rotation.x = -1.05 + Math.sin(t * 2.2 + 1) * .04;
  if (f.flutter) f.flutter.rotation.x = (f.flutter.geometry.type === 'PlaneGeometry' ? .25 : .9) + Math.sin(t * (4 + form * 2)) * (.08 + form * .05);
}
function disposeScene(scene) {
  scene.traverse(o => { o.geometry?.dispose?.(); if (o.material && o.material !== OUTLINE) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
}

class Viewer {
  constructor(el) {
    this.el = el; this.yaw = -.35; this.t = 0; this.form = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
    this.resize();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    let drag = null;
    const c = this.renderer.domElement; c.style.touchAction = 'pan-y';
    c.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: this.yaw }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (drag) this.yaw = drag.y + (e.clientX - drag.x) * .012; });
    c.addEventListener('pointerup', () => drag = null);
    this.loop = this.loop.bind(this);
  }
  resize() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 400;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.position.set(0, 1.35, 5.2); this.camera.lookAt(0, 1.15, 0); this.camera.updateProjectionMatrix();
  }
  set(look, color, form) {
    if (this.s) disposeScene(this.s.scene);
    this.form = form; this.s = makeScene(look, color, form);
  }
  start() { if (!this.raf) this.raf = requestAnimationFrame(this.loop); }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.s) return;
    this.t = now / 1000;
    this.s.f.root.rotation.y = this.yaw; this.s.aura.g.rotation.y = this.yaw;
    pose(this.s.f, this.t, this.form); animateAura(this.s.aura, this.t);
    this.renderer.render(this.s.scene, this.camera);
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.raf = 0; this.ro.disconnect();
    if (this.s) disposeScene(this.s.scene);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}

/* снимок для карты 3:4 (кэшируется) */
let snapR = null; const cache = new Map();
function snap(look, color, form = 0) {
  const key = JSON.stringify([look, color, form]);
  if (cache.has(key)) return cache.get(key);
  try {
    if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapR.setSize(360, 480, false); snapR.outputColorSpace = THREE.SRGBColorSpace; }
    const cam = new THREE.PerspectiveCamera(30, 3 / 4, .1, 50); cam.position.set(.4, 1.5, 4.6); cam.lookAt(0, 1.25, 0);
    const s = makeScene(look, color, form);
    s.f.root.rotation.y = -.45; s.aura.g.rotation.y = -.45;
    pose(s.f, .4, form); for (let i = 0; i < 25; i++) animateAura(s.aura, i * .05);
    snapR.setClearColor(0x000000, 0); snapR.render(s.scene, cam);
    const url = snapR.domElement.toDataURL('image/png');
    disposeScene(s.scene); cache.set(key, url);
    return url;
  } catch (e) { console.warn('3D snapshot failed', e); cache.set(key, ''); return ''; }
}

window.OC3D = { Viewer, snap, DEF };
window.dispatchEvent(new Event('oc3d-ready'));
