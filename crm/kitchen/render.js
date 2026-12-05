/* Юрку · 3D и фото: сцена «как на сайте» — серая стена, бетонный пол, тень окна с листьями слева */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const COL = window.KCOL, KC = window.KPROD_CORE.K, B = window.KPROD_BUILD;
const lin = hex => new THREE.Color(hex); // three переводит sRGB → linear
const BIRCH = '#e6cfa4', OAK = '#c79f6e', OAK_SMOKED = '#6e5038', DARK = '#3b3b39';

// ---------- текстуры: берёзовый шпон, дуб, торец фанеры со слоями ----------
function mkRand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function valueNoise(seed, n) { const r = mkRand(seed), t = new Float32Array(n * n); for (let i = 0; i < n * n; i++) t[i] = r();
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (a, b) => t[((b % n + n) % n) * n + ((a % n + n) % n)]; const a0 = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * sx, a1 = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * sx; return a0 + (a1 - a0) * sy; }; }
function canvasTex(w, h, fn) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = (y * w + x) * 4; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// 1 повтор = 1000 × 1000 мм, волокна вдоль x
function woodTex(kind) {
  const N = 1024, n1 = valueNoise(kind === 'oak' ? 5 : 3, 256), n2 = valueNoise(kind === 'oak' ? 9 : 7, 256), n3 = valueNoise(kind === 'oak' ? 17 : 11, 512);
  const base = kind === 'oak' ? [190, 152, 106] : [232, 212, 172];
  return canvasTex(N, N, (x, y) => {
    const u = x / N, v = y / N; // 1 м × 1 м, волокна вдоль u
    const warp = (n1(u * 3, v * 6) - 0.5) * (kind === 'oak' ? 0.012 : 0.02) + (n2(u * 0.8, v * 2) - 0.5) * 0.02;
    const vv = v + warp;
    let k = 1 + (n2(u * 2, vv * 40) - 0.5) * 0.08 + (n1(u * 0.6 + 7, v * 1.5) - 0.5) * 0.08;
    if (kind === 'oak') {
      const ring = 0.5 + 0.5 * Math.sin(vv * 2 * Math.PI * 190 + n1(u * 6, vv * 30) * 4);
      k -= Math.pow(ring, 6) * 0.1;
      k -= (n3(u * 60, vv * 700) > 0.82 ? 0.12 : 0) * (0.5 + 0.5 * ring);
    } else {
      k += (n3(u * 4, vv * 120) - 0.5) * 0.05;
    }
    return base.map((c, i) => Math.max(0, Math.min(255, c * k * (i === 2 ? 0.985 : 1))));
  });
}
// торец: по u 200 мм, по v 15 мм — 11 слоёв шпона по ~1,36 мм с тёмными клеевыми швами
function plyEdgeTex() {
  const W = 512, H = 352, n = valueNoise(13, 256), L = 15 / 1.36;
  return canvasTex(W, H, (x, y) => {
    const l = y / H * L, f = l - Math.floor(l), layer = Math.floor(l), alt = layer % 2;
    const glue = Math.min(f, 1 - f) < 0.07 ? 1 : 0, streak = n(x / W * 40 + layer * 17, layer * 3.1) - 0.5;
    const base = alt ? [214, 186, 140] : [230, 206, 163], k = 1 + streak * 0.1 + (n(x / W * 6, layer * 7) - 0.5) * 0.08;
    return glue ? [112, 84, 52] : base.map(c => Math.min(255, c * k));
  });
}

// ---------- геометрия детали: грани и торцы в разных группах, UV в миллиметрах ----------
function partGeometry(src, ai, tmin, split, grainAxis) {
  const geos = (Array.isArray(src) ? src : [src]).map(g => g.index ? g.toNonIndexed() : g);
  const others = [0, 1, 2].filter(k => k !== ai), ext = others.map(k => { let lo = 1e9, hi = -1e9; for (const g of geos) { const p = g.attributes.position.array; for (let i = k; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } } return hi - lo; });
  let gA = ext[0] >= ext[1] ? others[0] : others[1]; if (grainAxis != null && others.includes(grainAxis)) gA = grainAxis; const hA = gA === others[0] ? others[1] : others[0];
  const F = { p: [], n: [], uv: [] }, E = { p: [], n: [], uv: [] };
  for (const g of geos) {
    const P = g.attributes.position.array, Nn = g.attributes.normal.array;
    for (let t = 0; t < P.length; t += 9) {
      const na = (Math.abs(Nn[t + ai]) + Math.abs(Nn[t + 3 + ai]) + Math.abs(Nn[t + 6 + ai])) / 3, edge = split && na < 0.5, B = edge ? E : F;
      for (let k = 0; k < 9; k += 3) {
        const i = t + k, pos = [P[i], P[i + 1], P[i + 2]], nor = [Nn[i], Nn[i + 1], Nn[i + 2]];
        B.p.push(...pos); B.n.push(...nor);
        if (edge) { const e = Math.abs(nor[others[0]]) < Math.abs(nor[others[1]]) ? others[0] : others[1]; B.uv.push(pos[e] / 200, (pos[ai] - tmin) / 15); }
        else B.uv.push(pos[gA] / 1000, pos[hA] / 1000);
      }
    }
  }
  const out = new THREE.BufferGeometry(), fc = F.p.length / 3, ec = E.p.length / 3;
  out.setAttribute('position', new THREE.Float32BufferAttribute([...F.p, ...E.p], 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute([...F.n, ...E.n], 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute([...F.uv, ...E.uv], 2));
  out.addGroup(0, fc, 0); if (ec) out.addGroup(fc, ec, 1);
  return out;
}
// бокс минус пазы и четверти — чтобы фанера в углах корпуса стыковалась, а не пересекалась
const ovB = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3]), Math.min(a[4], b[4]), Math.min(a[5], b[5])];
const dimB = o => [o[3] - o[0], o[4] - o[1], o[5] - o[2]];
function subB(b, q) { const o = ovB(b, q); if (dimB(o).some(v => v <= 0.05)) return [b]; const out = []; const r = b.slice();
  for (let k = 0; k < 3; k++) { if (r[k] < o[k] - 0.05) { const p = r.slice(); p[k + 3] = o[k]; out.push(p); r[k] = o[k]; } if (r[k + 3] > o[k + 3] + 0.05) { const p = r.slice(); p[k] = o[k + 3]; out.push(p); r[k + 3] = o[k + 3]; } }
  return out; }
function carve(b, qs) { let L = [b]; for (const q of qs) L = L.flatMap(x => subB(x, q)); return L.filter(x => dimB(x).every(v => v > 0.05)); }
const boxGeo = b => new THREE.BoxGeometry(b[3] - b[0], b[4] - b[1], b[5] - b[2]).translate((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
function roundRect(path, x0, y0, x1, y1, r) {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0); path.lineTo(x1, y1 - r); path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  path.lineTo(x0 + r, y1); path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI); path.lineTo(x0, y0 + r); path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5); return path;
}
// плита с отверстиями: tax z — отверстия в плоскости xy; tax y — вырезы в плоскости xz
function slabWithHoles(b, tax, holes) {
  if (tax === 'z') {
    const s = new THREE.Shape(); s.moveTo(b[0], b[1]); s.lineTo(b[3], b[1]); s.lineTo(b[3], b[4]); s.lineTo(b[0], b[4]); s.lineTo(b[0], b[1]);
    for (const h of holes) { const p = new THREE.Path(); p.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true); s.holes.push(p); }
    return new THREE.ExtrudeGeometry(s, { depth: b[5] - b[2], bevelEnabled: false, curveSegments: 28 }).translate(0, 0, b[2]);
  }
  const s = new THREE.Shape(); s.moveTo(b[0], b[2]); s.lineTo(b[3], b[2]); s.lineTo(b[3], b[5]); s.lineTo(b[0], b[5]); s.lineTo(b[0], b[2]);
  for (const h of holes) s.holes.push(roundRect(new THREE.Path(), h.x0, h.z0, h.x1, h.z1, h.r || 10));
  // форма в (x, z) → поворот: y формы → z, выдавливание → −y
  return new THREE.ExtrudeGeometry(s, { depth: b[4] - b[1], bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2).translate(0, b[4], 0);
}
function cabMatrix(M, c) {
  const o = B.runXZ(M, c.run, c.u0, c.v0), u = B.runXZ(M, c.run, c.u0 + 1, c.v0), v = B.runXZ(M, c.run, c.u0, c.v0 + 1);
  return new THREE.Matrix4().set(u[0] - o[0], 0, v[0] - o[0], o[0], 0, 1, 0, c.y0, u[1] - o[1], 0, v[1] - o[1], o[1], 0, 0, 0, 1);
}

// ---------- процедурные текстуры: бетон и штукатурка ----------
function noiseTex(size, base, amp, joints) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), im = g.createImageData(size, size);
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const blot = new Float32Array(size * size); for (let k = 0; k < 90; k++) { const cx = rnd() * size, cy = rnd() * size, r = 12 + rnd() * size / 6, a = (rnd() - 0.5) * amp * 1.4;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let dx = Math.abs(x - cx), dy = Math.abs(y - cy); dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy); const d = (dx * dx + dy * dy) / (r * r); if (d < 1) blot[y * size + x] += a * (1 - d) * (1 - d); } }
  for (let i = 0; i < size * size; i++) { let v = base + blot[i] + (rnd() - 0.5) * amp; const x = i % size, y = (i / size) | 0; if (joints && (x === 0 || y === 0)) v -= 9; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = Math.max(0, Math.min(255, v)); im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- листья для тени окна ----------
function goboGeometry(seed) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, geos = [];
  const leaf = (x, y, a, L) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(L * 0.5, L * 0.28, L, 0); sh.quadraticCurveTo(L * 0.5, -L * 0.28, 0, 0); return new THREE.ShapeGeometry(sh, 6).rotateZ(a).translate(x, y, 0); };
  const twig = (x, y, a, len, w) => new THREE.PlaneGeometry(len, w).translate(len / 2, 0, 0).rotateZ(a).translate(x, y, 0);
  for (let b = 0; b < 5; b++) {
    let x = -0.9 + rnd() * 0.5, y = -1.1 + b * 0.45 + rnd() * 0.2, a = 0.35 + rnd() * 0.5;
    for (let k = 0; k < 9; k++) { const len = 0.13 + rnd() * 0.08; geos.push(twig(x, y, a, len, 0.012));
      const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
      for (const sd of [1, -1]) if (rnd() > 0.2) geos.push(leaf(nx, ny, a + sd * (0.6 + rnd() * 0.7), 0.1 + rnd() * 0.09));
      x = nx; y = ny; a += (rnd() - 0.5) * 0.5; }
  }
  geos.push(new THREE.PlaneGeometry(0.07, 3.2).translate(0.55, 0, 0)); // импост окна
  geos.push(new THREE.PlaneGeometry(2.6, 0.06).translate(0, 0.25, 0));
  return mergeGeos(geos);
}
function mergeGeos(list) {
  let n = 0; for (const g of list) n += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(n * 3); let o = 0;
  for (let g of list) { if (g.index) g = g.toNonIndexed(); pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeVertexNormals(); return out;
}

// =====================================================================================
// three r160 ещё не знает поворотов фона — трассировщик их читает
for (const k of ['backgroundRotation', 'environmentRotation']) if (!(k in new THREE.Scene())) Object.defineProperty(THREE.Scene.prototype, k, { configurable: true, get() { return this['_' + k] || (this['_' + k] = new THREE.Euler()); }, set(v) { this['_' + k] = v; } });
// мягкое небо (equirect, HDR): светлый верх, серый пол, яркое окно слева-спереди
function skyTexture() {
  const W = 256, H = 128, d = new Float32Array(W * H * 4);
  const win = new THREE.Vector3(-0.75, 0.35, 0.55).normalize();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const th = (y + 0.5) / H * Math.PI, ph = (x + 0.5) / W * Math.PI * 2 - Math.PI, s = Math.sin(th);
    const v = new THREE.Vector3(Math.cos(ph) * s, Math.cos(th), Math.sin(ph) * s), up = v.y;
    let c = up > 0 ? [0.95 + 0.25 * up, 0.98 + 0.25 * up, 1.04 + 0.3 * up] : [0.42, 0.42, 0.41];
    const w = Math.pow(Math.max(0, v.dot(win)), 24) * 5.0; c = c.map((q, i) => q + w * [1, 0.97, 0.92][i]);
    const i = ((H - 1 - y) * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 1;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export async function createRenderer(host, { onPick } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.88; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene(); scene.background = lin('#c9cacb');
  scene.environment = skyTexture();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.05, 80);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = false; controls.maxPolarAngle = Math.PI * 0.495;

  const sun = new THREE.DirectionalLight(lin('#fff2df'), 2.4); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.004; sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const goboMat = new THREE.MeshStandardMaterial({ color: 0x222222, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  const gobo = new THREE.Mesh(goboGeometry(11), goboMat); gobo.castShadow = true; scene.add(gobo);

  const room = new THREE.Group(), kit = new THREE.Group(); kit.scale.setScalar(0.001); scene.add(room, kit);
  const wallMat = new THREE.MeshStandardMaterial({ color: lin('#c4c7cb'), roughness: 0.95, map: noiseTex(256, 236, 10), envMapIntensity: 0.7 });
  const floorMat = new THREE.MeshStandardMaterial({ color: lin('#b9babb'), roughness: 0.72, map: noiseTex(512, 212, 9, true), envMapIntensity: 0.8 });
  const TX = { birch: woodTex('birch'), oak: woodTex('oak'), edge: plyEdgeTex() };
  const edgeMat = new THREE.MeshStandardMaterial({ map: TX.edge, roughness: 0.68, envMapIntensity: 0.8 });
  const matCache = new Map();
  function mats(L, partsHue) {
    if (partsHue) { const k = 'h' + partsHue.getHexString(); if (!matCache.has(k)) matCache.set(k, [new THREE.MeshStandardMaterial({ color: partsHue, roughness: 0.7 })]); const m = matCache.get(k)[0]; return [m, m]; }
    const k = [L.hex, L.rough, L.wood, L.edge, L.edgeHex].join('|');
    if (!matCache.has(k)) {
      const f = new THREE.MeshStandardMaterial({ color: L.wood ? lin(L.tint || '#ffffff') : lin(L.hex), map: L.wood ? TX[L.wood] : null, roughness: L.rough ?? 0.55, envMapIntensity: 0.85 });
      const e = L.edge ? edgeMat : L.edgeHex ? new THREE.MeshStandardMaterial({ color: lin(L.edgeHex), roughness: 0.5 }) : f;
      matCache.set(k, [f, e]);
    }
    return matCache.get(k);
  }
  const steel = new THREE.MeshStandardMaterial({ color: lin('#c2c5c8'), metalness: 1, roughness: 0.32, envMapIntensity: 1.1 });
  const ringMat = new THREE.MeshStandardMaterial({ color: lin('#3a3a3c'), roughness: 0.3 });
  const steelIn = new THREE.MeshStandardMaterial({ color: lin('#b5b8bb'), metalness: 1, roughness: 0.4, side: THREE.BackSide, envMapIntensity: 1.0 });
  const glass = new THREE.MeshPhysicalMaterial({ color: lin('#050506'), roughness: 0.08, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 0.35 });
  const ovenWin = new THREE.MeshStandardMaterial({ color: lin('#1a1612'), emissive: lin('#3a2610'), emissiveIntensity: 0.6, roughness: 0.2 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: lin('#fff4e0'), emissiveIntensity: 3 });

  let hoodLights = [], lastDir = new THREE.Vector3(-1, 1, 1).normalize(), lastTarget = new THREE.Vector3(), PT = null, stopFlag = false;
  let M = null, pr = null, opts = {}, preset = '', dirty = true, A = 3000, Bw = 2200, picks = [];
  let busy = false;
  const need = () => { dirty = true; };
  controls.addEventListener('change', need);
  (function loop() { requestAnimationFrame(loop); if (dirty && !busy) { dirty = false; renderer.render(scene, camera); } })();
  new ResizeObserver(() => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; if (preset === 'site') frameSite(camera.aspect); camera.updateProjectionMatrix(); need(); }).observe(host);

  // ---------- цвета по проекту ----------
  const frontHex = (f, c, l) => f === 'lino' ? COL.hex(COL.LINO, l) : f === 'paint' ? COL.hex(COL.PAINTS, c) : f === 'hpl' ? '#ecebe6' : BIRCH;
  const roughOf = f => f === 'lino' ? 0.78 : f === 'paint' ? 0.42 : f === 'hpl' ? 0.5 : 0.5;
  function look(p, c) {
    const up = p.mat === 'frontU', f = up && pr.tone === 'two' ? pr.finishUp : pr.finish;
    const fh = up && pr.tone === 'two' ? frontHex(pr.finishUp, pr.colorUp, pr.linoUp) : frontHex(pr.finish, pr.color, pr.lino);
    switch (p.mat) {
      case 'frontL': case 'frontU': return { hex: fh, rough: roughOf(f), wood: f === 'oil' ? 'birch' : null, edge: true };
      case 'plinth': return pr.plinth === 'dark' ? { hex: DARK, rough: 0.6, edge: false } : pr.plinth === 'ply' ? { hex: BIRCH, rough: 0.5, wood: 'birch', edge: true } : { hex: frontHex(pr.finish, pr.color, pr.lino), rough: roughOf(pr.finish), edge: true };
      case 'top15': case 'topExt': return pr.counter === 'lino' ? { hex: COL.hex(COL.LINO, pr.linoTop), rough: 0.75, edge: true } : pr.counter === 'hpl' ? { hex: '#efeeea', rough: 0.45, edge: false, edgeHex: '#2c2c2c' } : pr.counter === 'stone' ? { hex: '#efede8', rough: 0.18, edge: false } : pr.counter === 'steel' ? { steel: true } : { hex: BIRCH, rough: 0.38, wood: 'birch', edge: true };
      case 'oak15': case 'oakKor': return { hex: OAK, rough: 0.5, wood: 'oak', tint: pr.boxes === 'smoked' ? '#8d7b69' : '#ffffff', edge: false };
      default: return { hex: BIRCH, rough: 0.55, wood: 'birch', edge: true };
    }
  }
  const hue = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return new THREE.Color().setHSL((h % 360) / 360, 0.45, 0.68); };

  // ---------- сборка сцены ----------
  function clear(g) { for (const o of [...g.children]) { g.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); }); } }
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.02, ior: 1.5, thickness: 0.004, metalness: 0, transparent: true, opacity: 0.25 });
  const frameMat = new THREE.MeshStandardMaterial({ color: lin('#f1f0ec'), roughness: 0.5 });
  // стена с проёмами: в своих координатах x — вдоль стены, y — вверх, z — толщина (out: −1 наружу в −z, +1 в +z)
  function wallGroup(len, H, T, holes, out) {
    const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, H); s.lineTo(0, H); s.lineTo(0, 0);
    for (const h of holes) { const x0 = Math.max(0.02, h.x), x1 = Math.min(len - 0.02, h.x + h.w), y0 = Math.max(0, h.y), y1 = Math.min(H - 0.02, h.y + h.h); if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue; const p = new THREE.Path(); p.moveTo(x0, y0); p.lineTo(x0, y1); p.lineTo(x1, y1); p.lineTo(x1, y0); p.lineTo(x0, y0); s.holes.push(p); Object.assign(h, { x0, x1, y0, y1 }); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: 1 }); if (out < 0) geo.translate(0, 0, -T);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.6);
    const m = new THREE.Mesh(geo, wallMat); m.castShadow = m.receiveShadow = true; g.add(m);
    for (const h of holes) {
      if (h.x0 == null) continue;
      const zc = out < 0 ? -T / 2 : T / 2, fw = 0.05;
      if (h.type === 'window') {
        const box = (x0, y0, x1, y1, z0, z1, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mat); b.castShadow = mat !== glassMat; b.receiveShadow = true; g.add(b); };
        const z0 = zc - 0.035, z1 = zc + 0.035;
        box(h.x0, h.y0, h.x1, h.y0 + fw, z0, z1, frameMat); box(h.x0, h.y1 - fw, h.x1, h.y1, z0, z1, frameMat);
        box(h.x0, h.y0, h.x0 + fw, h.y1, z0, z1, frameMat); box(h.x1 - fw, h.y0, h.x1, h.y1, z0, z1, frameMat);
        if (h.x1 - h.x0 > 0.9) { const xm = (h.x0 + h.x1) / 2; box(xm - fw / 2, h.y0, xm + fw / 2, h.y1, z0, z1, frameMat); }
        box(h.x0 + fw, h.y0 + fw, h.x1 - fw, h.y1 - fw, zc - 0.003, zc + 0.003, glassMat);
        const inside = out < 0 ? [0, 0.22] : [-0.22, 0]; box(h.x0 - 0.05, h.y0 - 0.03, h.x1 + 0.05, h.y0, inside[0], inside[1], frameMat);   // подоконник
      }
    }
    return g;
  }
  function buildRoom() {
    clear(room); const R = pr.room || {};
    if (R.on) {
      wallMat.map.repeat.set(1, 1);
      const W = R.W / 1000, D = R.D / 1000, H = R.H / 1000, x0 = -R.x / 1000, x1 = x0 + W, T = 0.12, op = R.open || [];
      const hs = wall => op.filter(o => o.wall === wall).map(o => ({ type: o.type, x: o.x / 1000, w: o.w / 1000, y: o.type === 'door' ? 0 : (o.y || 0) / 1000, h: o.h / 1000 }));
      const back = wallGroup(W, H, T, hs('back'), -1); back.position.set(x0, 0, 0); room.add(back);
      const left = wallGroup(D, H, T, hs('left'), 1); left.rotation.y = -Math.PI / 2; left.position.set(x0, 0, 0); room.add(left);
      const right = wallGroup(D, H, T, hs('right'), -1); right.rotation.y = -Math.PI / 2; right.position.set(x1, 0, 0); room.add(right);
      if (opts.cam === 'top') { const front = wallGroup(W, H, T, hs('front'), 1); front.position.set(x0, 0, D); room.add(front); }
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, 0, D / 2); fl.receiveShadow = true; room.add(fl);
      floorMat.map.repeat.set(40 / 1.2, 40 / 0.6);
      return;
    }
    const leg = pr.layout !== 'straight', isU = pr.layout === 'u', H = 2.7, a = A / 1000, b = Bw / 1000, c = (pr.C || pr.B) / 1000;
    const x0 = leg ? 0 : -6, x1 = isU ? a : a + 6;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, H), wallMat); back.position.set((x0 + x1) / 2, H / 2, 0); back.receiveShadow = true; room.add(back);
    wallMat.map.repeat.set((x1 - x0) / 1.6, H / 1.6);
    if (leg) { const w = new THREE.Mesh(new THREE.PlaneGeometry(b + 2.5, H), wallMat); w.rotation.y = Math.PI / 2; w.position.set(0, H / 2, (b + 2.5) / 2); w.receiveShadow = true; room.add(w); }
    if (isU) { const w = new THREE.Mesh(new THREE.PlaneGeometry(c + 2.5, H), wallMat); w.rotation.y = -Math.PI / 2; w.position.set(a, H / 2, (c + 2.5) / 2); w.receiveShadow = true; room.add(w); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set(a / 2, 0, 10); fl.receiveShadow = true; room.add(fl);
    floorMat.map.repeat.set(40 / 1.2, 40 / 0.6);
  }
  function addMesh(grp, geo, mat, info) {
    // одна деталь — один или два меша (грани и торцы), без массивов материалов: так надёжнее для трассировщика
    if (Array.isArray(mat)) {
      if (mat[0] === mat[1] || geo.groups.length < 2) { geo.clearGroups(); return addMesh(grp, geo, mat[0], info); }
      let first = null;
      for (const g of geo.groups) { const part = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) part.setAttribute(k, new THREE.BufferAttribute(a.array.slice(g.start * a.itemSize, (g.start + g.count) * a.itemSize), a.itemSize)); const m = addMesh(grp, part, mat[g.materialIndex], info); first = first || m; }
      geo.dispose(); return first;
    }
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; if (info) { m.userData = info; picks.push(m); } grp.add(m); return m;
  }

  function buildKitchen() {
    clear(kit); picks = []; if (!M) return;
    const partsMode = opts.show === 'parts', noF = opts.noFronts, gripD = KC.gripD;
    for (const c of M.cabs) {
      const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.matrix.copy(cabMatrix(M, c)); kit.add(grp);
      c.parts.forEach((p, i) => {
        if (noF && (p.role === 'front' || p.role === 'korushka')) return;
        const b = p.box, L = look(p, c), tax = p.tax || 'z', ai = { x: 0, y: 1, z: 2 }[tax];
        const dims = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
        const holes = p.ops.filter(o => o.k === 'hole' && o.d === gripD).map(o => ({ x: o.p[0], y: o.p[1], r: o.d / 2 }));
        const cuts = p.role === 'top' ? p.ops.filter(o => o.k === 'cut').map(o => ({ x0: o.box[0], z0: o.box[2], x1: o.box[3], z1: o.box[5], r: 10 })) : [];
        const pockets = p.ops.filter(o => (o.k === 'pocket' || (o.k === 'cut' && p.role !== 'top')) && o.box).map(o => o.box);
        const src = holes.length && tax === 'z' ? slabWithHoles(b, 'z', holes) : cuts.length && tax === 'y' ? slabWithHoles(b, 'y', cuts) : pockets.length ? carve(b, pockets).map(boxGeo) : boxGeo(b);
        const info = { code: `${c.id}-${String(i + 1).padStart(2, '0')}`, cab: c.id, part: p, mat: p.mat, name: `${c.name}: ${p.name}`, size: dims.slice().sort((x, y) => y - x).map(v => Math.round(v * 10) / 10).join(' × ') + ' мм' };
        if (L.steel && !partsMode) { addMesh(grp, partGeometry(src, ai, b[ai], false), steel, info); return; }
        // фасады и торцевые панели: волокна у всех в одну сторону — по высоте (или вдоль кухни), как задано в проекте
        const isFront = p.mat === 'frontL' || p.mat === 'frontU', gAx = isFront ? ((pr.grain || 'v') === 'v' ? 1 : (ai === 0 ? 2 : 0)) : null;
        const geo = partGeometry(src, ai, b[ai], !partsMode && (L.edge || !!L.edgeHex), gAx);
        addMesh(grp, geo, mats(L, partsMode ? hue(c.id + p.role) : null), info);
        if (p.role === 'top' && !partsMode) cuts.forEach(ct => sink(grp, ct, b));
      });
      if (!partsMode) appliances(grp, c);
      if (!partsMode && c.kind === 'top' && c.run !== 'islandTop' && pr.splash !== 'none') splash(grp, c);
    }
    if (!partsMode && pr.uppers === 'none') { const hob = M.cabs.find(c => c.type === 'hob' && c.run !== 'island'); if (hob) chimney(hob); }
  }
  function sink(grp, ct, b) {
    const y = b[4], d = 190;
    addMesh(grp, boxGeo([ct.x0, y - d, ct.z0, ct.x1, y - 0.5, ct.z1]), steelIn);
    addMesh(grp, boxGeo([ct.x0 + 2, y - d, ct.z0 + 2, ct.x1 - 2, y - d + 1, ct.z1 - 2]), steel);
    const rim = new THREE.Shape(); roundRect(rim, ct.x0 - 12, ct.z0 - 12, ct.x1 + 12, ct.z1 + 12, 14); rim.holes.push(roundRect(new THREE.Path(), ct.x0, ct.z0, ct.x1, ct.z1, 10));
    addMesh(grp, new THREE.ExtrudeGeometry(rim, { depth: 1.2, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2).translate(0, y + 1.2, 0), steel);
    const dr = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 1, 24), new THREE.MeshStandardMaterial({ color: '#222', metalness: 1, roughness: 0.3 })); dr.position.set((ct.x0 + ct.x1) / 2, y - d + 1.5, (ct.z0 + ct.z1) / 2 + 60); grp.add(dr);
    // смеситель
    const tx = (ct.x0 + ct.x1) / 2 + (ct.x1 - ct.x0) * 0.28, tz = Math.max(35, ct.z0 - 55);
    addMesh(grp, new THREE.CylinderGeometry(15, 17, 260, 28).translate(tx, y + 130, tz), steel);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(70, 9, 14, 30, Math.PI), steel); arc.position.set(tx, y + 260, tz + 70); arc.rotation.y = Math.PI / 2; arc.castShadow = true; grp.add(arc);
    addMesh(grp, new THREE.CylinderGeometry(9, 10, 70, 20).translate(tx, y + 225, tz + 140), steel);
    addMesh(grp, new THREE.CylinderGeometry(4, 4, 60, 10).rotateZ(Math.PI / 2).translate(tx + 40, y + 200, tz), steel);
  }
  function appliances(grp, c) {
    const noF = opts.noFronts;
    for (const e of c.env.filter(e => e.appl)) {
      const b = e.box;
      if (/духов|микровол/.test(e.name) && !noF) {
        const z = b[5], H = b[4] - b[1];
        addMesh(grp, boxGeo([b[0] - 1, b[1], z, b[3] + 1, b[4], z + 18]), glass);
        if (H > 500) { addMesh(grp, boxGeo([b[0] + 70, b[1] + 70, z + 18, b[3] - 70, b[4] - 150, z + 18.4]), ovenWin);
          for (const k of [0, 1]) addMesh(grp, boxGeo([b[0] + 85, b[1] + 150 + k * 110, z + 18.5, b[3] - 85, b[1] + 152 + k * 110, z + 19]), steel); }
        addMesh(grp, new THREE.CylinderGeometry(7, 7, b[3] - b[0] - 90, 16).rotateZ(Math.PI / 2).translate((b[0] + b[3]) / 2, b[4] - 55, z + 48), steel);
        for (const sx of [b[0] + 60, b[3] - 60]) addMesh(grp, boxGeo([sx - 5, b[4] - 62, z + 18, sx + 5, b[4] - 48, z + 48]), steel);
      }
      if (/варочн/.test(e.name)) {
        const cx = (b[0] + b[3]) / 2, y = c.H + KC.t;
        addMesh(grp, boxGeo([cx - 290, y, 35, cx + 290, y + 5, 545]), glass);
        for (const [dx, dz, r] of [[-140, 150, 90], [140, 150, 75], [-140, 400, 75], [140, 400, 95]]) { const ring = new THREE.Mesh(new THREE.RingGeometry(r - 1.5, r, 48).rotateX(-Math.PI / 2), ringMat); ring.position.set(cx + dx, y + 5.2, dz); grp.add(ring); }
      }
    }
    if (c.type === 'hood' && c.kind === 'wall') addMesh(grp, boxGeo([1, -45, 0, c.W - 1, 0, c.D + 15]), steel);
  }
  function splash(grp, c) {
    const top = c.parts.find(p => p.role === 'top'); if (!top) return; const b = top.box, y = b[4];
    const yTop = pr.uppers === 'none' ? y + 600 : KC.uY0 - c.y0;
    const mat = { ply: { hex: BIRCH, grain: true, edge: true, rough: 0.45 }, hpl: { hex: '#cfd0cf', rough: 0.5 }, stone: { hex: '#ecebe6', rough: 0.2 } }[pr.splash];
    const geo = boxGeo([b[0] + 20, y, 0, b[3] - 20, yTop, 10]);
    if (pr.splash === 'steel' || !mat) addMesh(grp, geo, steel);
    else addMesh(grp, partGeometry(geo, 2, 0, !!mat.edge), mats({ hex: mat.hex, rough: mat.rough, wood: mat.grain ? 'birch' : null, edge: !!mat.edge }));
  }
  function chimney(c) {
    const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.matrix.copy(cabMatrix(M, c)); kit.add(grp);
    const cx = c.W / 2, y0 = 1560 - c.y0, top = ((pr.room && pr.room.on && pr.room.H) || 2700) - c.y0, w = Math.max(600, Math.min(900, c.W + 300));
    addMesh(grp, boxGeo([cx - w / 2, y0, 0, cx + w / 2, y0 + 50, 500]), steel);
    addMesh(grp, boxGeo([cx - 130, y0 + 50, 0, cx + 130, top, 240]), steel);
    for (const dx of [-w / 4, w / 4]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(22, 24).rotateX(Math.PI / 2), lamp); d.position.set(cx + dx, y0 - 0.5, 300); grp.add(d);
      const L = new THREE.SpotLight(lin('#ffe3bd'), 1.6, 0, 1.05, 1, 2); const pw = new THREE.Vector3(cx + dx, y0 - 5, 300).applyMatrix4(grp.matrix).multiplyScalar(0.001);
      L.position.copy(pw); L.target.position.copy(pw).add(new THREE.Vector3(0, -1, 0)); grp.userData.lights = (grp.userData.lights || []); hoodLights.push(L, L.target);
    }
  }

  // ---------- камера и солнце ----------
  function bounds() { const leg = pr.layout !== 'straight'; return { a: A / 1000, depth: Math.max(leg ? Bw / 1000 : 0.7, pr.island.on ? pr.island.z0 / 1000 + 1.1 : 0, 0.7) }; }
  function frameSite(aspect) {
    const R = pr.room || {};
    if (R.on) {   // в комнате: камера у передней стены, смотрит на стену с кухней
      // вся стена с кухней в кадре по краю фасадов (0,6 м от стены); камера может стоять за передней стеной — она в 3D срезана
      const W = R.W / 1000, H = R.H / 1000, cx = W / 2 - R.x / 1000, fovV = 40, t = Math.tan(THREE.MathUtils.degToRad(fovV / 2));
      const dist = Math.max(0.6 + (W / 2 + 0.05) / (t * aspect), (H / 2 + 0.1) / t);
      camera.fov = fovV; camera.position.set(cx, Math.min(1.3, H / 2), dist); controls.target.set(cx, Math.min(1.3, H / 2), 0); camera.lookAt(controls.target); return;
    }
    const { a } = bounds(), vH = 2.85, w = a + 0.7, half = THREE.MathUtils.degToRad(11);
    camera.fov = 22; const d = Math.max((vH / 2) / Math.tan(half), (w / 2) / (Math.tan(half) * aspect));
    camera.position.set(a / 2, 1.2, d + 0.02); controls.target.set(a / 2, 1.2, 0); camera.lookAt(controls.target);
  }
  function setPreset(p) {
    preset = p; const { a, depth } = bounds();
    if (p === 'site') frameSite(camera.aspect);
    else if (p === 'three' && pr.room && pr.room.on) { const R = pr.room, x0 = -R.x / 1000, W = R.W / 1000, D = R.D / 1000; camera.fov = 62; camera.position.set(x0 + W - 0.25, Math.min(2.1, R.H / 1000 - 0.3), D - 0.25); controls.target.set(x0 + W * 0.4, 0.8, D * 0.25); }
    else if (p === 'top' && pr.room && pr.room.on) { const R = pr.room, cx = R.W / 2000 - R.x / 1000, D = R.D / 1000; camera.fov = 40; camera.position.set(cx, Math.max(R.W, R.D) / 1000 * 1.5 + 1, D / 2 + 0.2); controls.target.set(cx, 0, D / 2); }
    else if (p === 'three') { camera.fov = 34; camera.position.set(a * 0.92 + 0.6, 2.25, depth + Math.max(a, 2.5) * 0.95); controls.target.set(a * 0.42, 0.85, depth * 0.35); }
    else { camera.fov = 34; camera.position.set(a / 2, Math.max(a, depth) * 1.7 + 1.5, depth / 2 + 0.25); controls.target.set(a / 2, 0, depth / 2); }
    camera.updateProjectionMatrix(); controls.update();
  }
  function placeSun(jx = 0, jy = 0) {
    const t = opts.sun ?? 0.35, az = THREE.MathUtils.lerp(0.35, 1.05, t), el = THREE.MathUtils.lerp(0.42, 0.75, t);
    const dir = new THREE.Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    const { a } = bounds(), target = new THREE.Vector3(a / 2, 1.0, 0.6);
    sun.target.position.copy(target); sun.position.copy(target).addScaledVector(dir, 9);
    if (jx || jy) { const r = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, dir); sun.position.addScaledVector(r, jx * 0.22).addScaledVector(u, jy * 0.22); }
    const S = Math.max(a, 3) * 0.75 + 1.5; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 22 }); sun.shadow.camera.updateProjectionMatrix();
    sun.intensity = opts.sunOn === false ? 0 : 2.6; gobo.visible = opts.sunOn !== false;
    // листья — у левого края стены, между солнцем и стеной
    const spot = new THREE.Vector3(0.35, 1.35, 0); gobo.position.copy(spot).addScaledVector(dir, 5.5); gobo.scale.setScalar(0.5); lastDir = dir.clone(); lastTarget = target.clone(); gobo.lookAt(gobo.position.clone().add(dir));
  }

  // ---------- выбор детали: подсветка в кухне ----------
  let down = null, selCode = null, hl = []; const ray = new THREE.Raycaster();
  const hlMat = new THREE.LineBasicMaterial({ color: 0xe8902a, depthTest: false, transparent: true, opacity: 0.95 });
  const meshesOf = code => picks.filter(m => m.userData.code === code);
  function highlight(code) {
    for (const l of hl) { l.parent && l.parent.remove(l); l.geometry.dispose(); } hl = []; selCode = code;
    for (const m of meshesOf(code)) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 25), hlMat); l.renderOrder = 10; m.parent.add(l); hl.push(l); }
    need();
  }
  function select(code) { const ms = code ? meshesOf(code) : []; highlight(ms.length ? code : null); const info = ms.length ? ms[0].userData : null; onPick && onPick(info); if (insp) insp.show(info); return info; }
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const hit = ray.intersectObjects(picks, false)[0]; select(hit ? hit.object.userData.code : null);
  });

  // ---------- второе окно: одна деталь, крутится мышью ----------
  let insp = null;
  function inspector(host2) {
    const R2 = new THREE.WebGLRenderer({ antialias: true }); R2.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    R2.toneMapping = THREE.ACESFilmicToneMapping; R2.toneMappingExposure = 0.95; R2.outputColorSpace = THREE.SRGBColorSpace;
    host2.prepend(R2.domElement);
    const S = new THREE.Scene(); S.background = lin('#e9e7e2'); S.environment = scene.environment;
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1, 2, 1.5); S.add(key);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.005, 50), ctl = new OrbitControls(cam, R2.domElement); ctl.enableDamping = true; ctl.autoRotateSpeed = 2.2;
    const holder = new THREE.Group(); holder.scale.setScalar(0.001); S.add(holder);
    const markMat = { cup: new THREE.MeshBasicMaterial({ color: 0x2b2b2b, side: THREE.DoubleSide }), hole: new THREE.MeshBasicMaterial({ color: 0x3d5a80, side: THREE.DoubleSide }), edge: new THREE.MeshBasicMaterial({ color: 0xb3261e, side: THREE.DoubleSide }) };
    let cur = null, dirty2 = true, size = 1;
    ctl.addEventListener('change', () => { dirty2 = true; });
    (function loop() { requestAnimationFrame(loop); if (!host2.isConnected || host2.offsetParent === null) return; const moved = ctl.update(); if (dirty2 || moved || ctl.autoRotate) { dirty2 = false; R2.render(S, cam); } })();
    new ResizeObserver(() => { const w = host2.clientWidth, h = host2.clientHeight; if (!w || !h) return; R2.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty2 = true; }).observe(host2);
    function clearHolder() { for (const o of [...holder.children]) { holder.remove(o); if (o.userData.own) o.geometry.dispose(); } }
    function show(info) {
      clearHolder(); cur = info; if (!info) { dirty2 = true; return; }
      const ms = meshesOf(info.code), box = new THREE.Box3();
      for (const m of ms) { const k = new THREE.Mesh(m.geometry, m.material); holder.add(k); m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); }
      // отметки отверстий: синие — сверление в пласть, красные — в торец, тёмные — чашки петель Ø35
      const p = info.part, gd = KC.gripD, ai = { x: 0, y: 1, z: 2 }[p.tax || 'z'], T = p.box[ai + 3] - p.box[ai];
      for (const op of p.ops) {
        if (op.k !== 'hole' || op.d === gd) continue;
        const dir = new THREE.Vector3(...op.dir), edge = Math.abs(dir.getComponent(ai)) < 0.5, m = op.d >= 30 ? markMat.cup : edge ? markMat.edge : markMat.hole;
        const disc = (pt, n) => { const g = new THREE.CircleGeometry(op.d / 2, 24); const d = new THREE.Mesh(g, m); d.userData.own = true; d.position.copy(pt).addScaledVector(n, 0.35); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); holder.add(d); };
        const p0 = new THREE.Vector3(...op.p); disc(p0, dir.clone().negate());
        if (!edge && op.depth >= T - 0.1) disc(p0.clone().addScaledVector(dir, op.depth), dir.clone());
      }
      const c = box.getCenter(new THREE.Vector3()); holder.position.copy(c).multiplyScalar(-0.001);
      size = box.getSize(new THREE.Vector3()).length() * 0.001;
      const w = host2.clientWidth, h = host2.clientHeight; if (w && h) { R2.setSize(w, h); cam.aspect = w / h; }
      view('iso'); return; ctl.target.set(0, 0, 0); cam.near = size / 200; cam.far = size * 20; cam.updateProjectionMatrix(); ctl.update(); dirty2 = true;
    }
    function view(v) {
      // расстояние, чтобы деталь целиком помещалась и по высоте, и по ширине окна
      const r = size / 2, half = THREE.MathUtils.degToRad(cam.fov / 2), hx = Math.atan(Math.tan(half) * Math.min(cam.aspect, 1)), d = r / Math.sin(Math.min(half, hx)) * 1.08;
      const D = { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0.0001], iso: [0.55, 0.38, 0.75] }[v] || [0.55, 0.38, 0.75];
      cam.position.set(...D).normalize().multiplyScalar(d); cam.near = d / 100; cam.far = d * 10; cam.updateProjectionMatrix(); ctl.target.set(0, 0, 0); ctl.update(); dirty2 = true;
    }
    return { show, view, spin: on => { ctl.autoRotate = on; dirty2 = true; } };
  }

  // ---------- публичное ----------
  function update(m, p, o, camChanged) {
    M = m; pr = p; opts = o || {}; if (!M || !pr) return;
    const RR = pr.room || {}, sizeKey = [pr.A, pr.B, pr.C, pr.layout, pr.island.on, pr.island.z0, RR.on, RR.W, RR.D, RR.H, RR.x, opts.cam].join();
    A = pr.A; Bw = pr.B;
    for (const L of hoodLights) scene.remove(L); hoodLights = [];
    buildRoom(); buildKitchen(); for (const L of hoodLights) scene.add(L);
    if (selCode) { if (meshesOf(selCode).length) { highlight(selCode); if (insp) insp.show(meshesOf(selCode)[0].userData); } else select(null); }
    if (camChanged || !preset || update._k !== sizeKey) setPreset(opts.cam || 'site'); update._k = sizeKey;
    placeSun(); need();
  }
  async function photoRaster(W, H, N, prog) {
    busy = true; const keep = { aspect: camera.aspect, pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, tgt: controls.target.clone() };
    try {
      camera.aspect = W / H; if (preset === 'site') frameSite(W / H); camera.updateProjectionMatrix();
      const opt = { type: THREE.HalfFloatType, depthBuffer: true }, rt = new THREE.WebGLRenderTarget(W, H, opt), acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }), out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
      rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
      const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); qs.add(quad);
      const addMat = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: 1 / N } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb * k, 1.); }', blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
      const outMat = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture }, ex: { value: renderer.toneMappingExposure } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `uniform sampler2D t; uniform float ex; varying vec2 v;
vec3 fit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
  const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602)); c *= ex/0.6; c = I*c; c = fit(c); c = O*c; return clamp(c, 0., 1.); }
vec3 srgb(vec3 c){ return mix(pow(c, vec3(0.41666))*1.055-0.055, c*12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
void main(){ gl_FragColor = vec4(srgb(aces(texture2D(t, v).rgb)), 1.); }`, depthTest: false, depthWrite: false, toneMapped: false });
      renderer.setRenderTarget(acc); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.setClearColor(0x000000, 0);
      const rnd = (() => { let s = 3; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
      for (let i = 0; i < N; i++) {
        const jx = rnd() - 0.5, jy = rnd() - 0.5; camera.setViewOffset(W, H, jx, jy, W, H);
        let sx, sy; do { sx = rnd() * 2 - 1; sy = rnd() * 2 - 1; } while (sx * sx + sy * sy > 1); placeSun(sx, sy);
        renderer.setRenderTarget(rt); renderer.render(scene, camera);
        quad.material = addMat; renderer.setRenderTarget(acc); renderer.autoClear = false; renderer.render(qs, quadCam); renderer.autoClear = true;
        if (i % 4 === 3) { prog && prog((i + 1) / N); await new Promise(r => setTimeout(r, 0)); }
      }
      camera.clearViewOffset(); placeSun();
      quad.material = outMat; renderer.setRenderTarget(out); renderer.render(qs, quadCam);
      const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(out, 0, 0, W, H, px); renderer.setRenderTarget(null);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H), row = W * 4;
      for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
      g.putImageData(im, 0, 0);
      for (const x of [rt, acc, out]) x.dispose(); addMat.dispose(); outMat.dispose(); quad.geometry.dispose();
      prog && prog(1);
      return await new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('PNG не создался')), 'image/png'));
    } finally {
      camera.aspect = keep.aspect; camera.fov = keep.fov; camera.position.copy(keep.pos); camera.quaternion.copy(keep.q); controls.target.copy(keep.tgt); camera.updateProjectionMatrix();
      busy = false; need();
    }
  }

  // ---------- фотореалистичный рендер: трассировка путей (three-gpu-pathtracer) ----------
  const toneFrag = `uniform sampler2D t; uniform float ex; varying vec2 v;
vec3 fit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
  const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602)); c *= ex/0.6; c = I*c; c = fit(c); c = O*c; return clamp(c, 0., 1.); }
vec3 srgb(vec3 c){ return mix(pow(c, vec3(0.41666))*1.055-0.055, c*12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
void main(){ vec4 s = texture2D(t, v); gl_FragColor = vec4(srgb(aces(s.a > 0.0 ? s.rgb / max(s.a, 1e-4) * min(s.a, 1.0) : s.rgb)), 1.); }`;
  function toPNG(tex, W, H) {
    const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene();
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: tex }, ex: { value: renderer.toneMappingExposure } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: toneFrag, depthTest: false, depthWrite: false, toneMapped: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); qs.add(q);
    renderer.setRenderTarget(out); renderer.render(qs, cam);
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(out, 0, 0, W, H, px); renderer.setRenderTarget(null);
    out.dispose(); m.dispose(); q.geometry.dispose();
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), im = g.createImageData(W, H), row = W * 4;
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * row, (H - y) * row), y * row);
    g.putImageData(im, 0, 0);
    return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('PNG не создался')), 'image/png'));
  }
  async function photoPT(W, H, N, prog) {
    const { WebGLPathTracer } = await import('three-gpu-pathtracer');
    const keepPR = renderer.getPixelRatio(), keepSize = renderer.getSize(new THREE.Vector2());
    // солнце для трассировки — далёкий источник с радиусом, тени листьев получаются мягкими
    const D = 40, ptSun = new THREE.SpotLight(sun.color, sun.intensity * D * D, 0, 0.09, 0, 2);
    ptSun.position.copy(lastTarget).addScaledVector(lastDir, D); ptSun.target.position.copy(lastTarget); ptSun.radius = 0.55;
    const sunWas = sun.parent; scene.remove(sun); if (opts.sunOn !== false) scene.add(ptSun, ptSun.target);
    gobo.visible = opts.sunOn !== false;
    try {
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      if (!PT) { PT = new WebGLPathTracer(renderer); }
      Object.assign(PT, { renderDelay: 0, fadeDuration: 0, minSamples: 1, renderToCanvas: false, rasterizeScene: false, dynamicLowRes: false, synchronizeRenderSize: true, renderScale: 1 });
      PT.bounces = 6; PT.filterGlossyFactor = 0.4; PT.tiles.set(W > 2000 ? 3 : 2, W > 2000 ? 3 : 2);
      prog && prog(0, 'Готовлю сцену…'); await new Promise(r => setTimeout(r, 30));
      if (window.__noMaps) scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { if (m.map && m.map !== window.__keep(m)) m.map = null; }); });
      if (window.__dbg) { const ms = new Set(); scene.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => ms.add(m)); }); console.warn('mats', ms.size, [...ms].map(m => m.type + ':' + (m.map ? m.map.image.width : '-') + ':' + m.color.getHexString()).join(' ')); }
      scene.environmentIntensity = 0.5;
      PT.setScene(scene, camera);
      let guard = 0; const t0 = performance.now();
      while (PT.samples < N && !stopFlag && guard++ < N * 20 + 400) {
        PT.renderSample();
        if (guard % 2 === 0) { const s = PT.samples; prog && prog(Math.min(1, s / N), s >= 1 ? `Фото: ${Math.floor(s)} из ${N} проходов` : 'Собираю шейдер…'); await new Promise(r => setTimeout(r, 0)); }
        if (PT.samples < 1 && performance.now() - t0 > 120000) throw new Error('видеокарта не справилась');
      }
      if (PT.samples < 1) throw new Error('нет ни одного прохода');
      return await toPNG(PT.target.texture, W, H);
    } finally {
      scene.remove(ptSun, ptSun.target); if (sunWas) scene.add(sun);
      renderer.setPixelRatio(keepPR); renderer.setSize(keepSize.x, keepSize.y, false);
    }
  }
  async function photo(W, H, N, prog, mode) {
    busy = true; stopFlag = false; const keep = { aspect: camera.aspect, pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, tgt: controls.target.clone() };
    try {
      camera.aspect = W / H; if (preset === 'site') frameSite(W / H); camera.updateProjectionMatrix();
      if (mode !== 'raster') { try { return await photoPT(W, H, N, prog); } catch (e) { console.warn('path tracer:', e); if (stopFlag) throw e; prog && prog(0, 'Трассировка недоступна — делаю быстрое фото'); } }
      return await photoRaster(W, H, Math.min(N, 96), prog);
    } finally {
      camera.clearViewOffset(); camera.aspect = keep.aspect; camera.fov = keep.fov; camera.position.copy(keep.pos); camera.quaternion.copy(keep.q); controls.target.copy(keep.tgt); camera.updateProjectionMatrix();
      placeSun(); busy = false; need();
    }
  }
  return { update, photo, select, openInspector: h => (insp = insp || inspector(h)), inspector: () => insp, stop: () => { stopFlag = true; }, look: (p, t) => { camera.position.set(...p); controls.target.set(...t); camera.fov = 34; camera.updateProjectionMatrix(); controls.update(); need(); } };
}
