// Сборка чанка в 3D: только видимые грани, мягкие тени в углах, свет неба и от факелов/лавы.
import * as THREE from 'three';
import { BLOCKS } from './blocks.js?v=0.4.0';
import { CS, H } from './worldgen.js?v=0.4.0';
import { boxesOf, OPAQUE, AO, LIGHT, LIQUID } from './shapes.js?v=0.4.0';

const PW = CS + 2;
const AO_LEVEL = [0.45, 0.65, 0.83, 1.0];

// грани: направление, углы (низ-лево, низ-право, верх-право, верх-лево), какая картинка, яркость
const FACES = [
  { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8 },
  { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8 },
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1.0 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.55 },
  { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.68 },
  { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.68 },
];
const pIdx = (dx, dy, dz) => (dy * PW + dz) * PW + dx;
for (const f of FACES) {
  f.n = pIdx(...f.d);
  const na = f.d.findIndex((v) => v !== 0);
  const ax = [0, 1, 2].filter((a) => a !== na);
  f.v = f.c.map((c) => {
    const o1 = [0, 0, 0], o2 = [0, 0, 0];
    o1[ax[0]] = c[ax[0]] ? 1 : -1;
    o2[ax[1]] = c[ax[1]] ? 1 : -1;
    const s1 = [f.d[0] + o1[0], f.d[1] + o1[1], f.d[2] + o1[2]];
    const s2 = [f.d[0] + o2[0], f.d[1] + o2[1], f.d[2] + o2[2]];
    const cc = [f.d[0] + o1[0] + o2[0], f.d[1] + o1[1] + o2[1], f.d[2] + o1[2] + o2[2]];
    return [pIdx(...s1), pIdx(...s2), pIdx(...cc)];
  });
}
// какая грань — «перёд» для поворота facing (0: -z, 1: +x, 2: +z, 3: -x)
const FRONT_FACE = [5, 0, 4, 1];

function faceUV(fi, x, y, z) {
  switch (fi) {
    case 0: return [1 - z, y];
    case 1: return [z, y];
    case 2: return [x, 1 - z];
    case 3: return [x, z];
    case 4: return [x, y];
    default: return [1 - x, y];
  }
}

class Buf {
  constructor() { this.pos = []; this.uv = []; this.light = []; this.idx = []; this.n = 0; }
  quad(p, uv, l, flip) {
    const n = this.n;
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      this.uv.push(uv[i * 2], uv[i * 2 + 1]);
      this.light.push(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]);
    }
    if (flip) this.idx.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
    else this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.n += 4;
  }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('light', new THREE.Float32BufferAttribute(this.light, 3));
    g.setIndex(this.n > 65000 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// nb — 9 чанков вокруг (индекс (dz+1)*3 + (dx+1)), центр — nb[4]
export function buildMesh(nb, atlas, opts = {}) {
  const ch = nb[4];
  const PH = Math.min(H, ch.top + 3);
  const P = new Uint16Array(PW * PW * PH);
  for (let y = 0; y < PH; y++) for (let z = -1; z <= CS; z++) {
    const czi = z < 0 ? 0 : z >= CS ? 2 : 1, lz = (z + CS) & 15;
    for (let x = -1; x <= CS; x++) {
      const c = nb[czi * 3 + (x < 0 ? 0 : x >= CS ? 2 : 1)];
      P[(y * PW + z + 1) * PW + x + 1] = c.data[(y * CS + lz) * CS + ((x + CS) & 15)];
    }
  }
  // небо: самый верхний непрозрачный блок в каждом столбце
  const sky = new Int16Array(PW * PW);
  for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) {
    const c = nb[(z < 0 ? 0 : z >= CS ? 2 : 1) * 3 + (x < 0 ? 0 : x >= CS ? 2 : 1)];
    const lx = (x + CS) & 15, lz = (z + CS) & 15;
    let y = c.top;
    while (y > 0 && !OPAQUE[c.data[(y * CS + lz) * CS + lx] & 4095]) y--;
    sky[(z + 1) * PW + x + 1] = y;
  }
  const noSky = !!opts.noSky;
  const skyAt = (pi) => {
    if (noSky) return 1;
    const y = (pi / (PW * PW)) | 0;
    const t = sky[pi - y * PW * PW];
    return y > t ? 1 : Math.max(0.12, 1 - (t - y) * 0.17);
  };
  // свет от факелов, ламп, лавы
  let lightGrid = null, LX0 = 0, LW = 0, LY = 0;
  if (nb.some((c) => c.lights > 0)) {
    LX0 = -15; LW = CS + 30; LY = Math.min(H, PH + 15);
    const N = LW * LW * LY;
    const L = new Uint8Array(N), op = new Uint8Array(N);
    const q = new Int32Array(N);
    let qh = 0, qt = 0;
    for (let y = 0; y < LY; y++) for (let z = 0; z < LW; z++) {
      const wz = z + LX0, czi = wz < 0 ? 0 : wz >= CS ? 2 : 1, lz = (wz + 32) & 15;
      for (let x = 0; x < LW; x++) {
        const wx = x + LX0;
        const v = nb[czi * 3 + (wx < 0 ? 0 : wx >= CS ? 2 : 1)].data[(y * CS + lz) * CS + ((wx + 32) & 15)] & 4095;
        const i = (y * LW + z) * LW + x;
        if (OPAQUE[v]) op[i] = 1;
        if (LIGHT[v]) { L[i] = LIGHT[v]; op[i] = 2; }
      }
    }
    // источники: только те, у кого рядом есть пустота
    const NB6 = [1, -1, LW, -LW, LW * LW, -LW * LW];
    for (let i = 0; i < N; i++) {
      if (op[i] !== 2) continue;
      for (const d of NB6) { const j = i + d; if (j >= 0 && j < N && op[j] === 0) { q[qt++] = i; break; } }
    }
    while (qh < qt) {
      const i = q[qh++];
      const l = L[i] - 1;
      if (l <= 0) continue;
      const x = i % LW, z = ((i / LW) | 0) % LW;
      for (let k = 0; k < 6; k++) {
        if ((k === 0 && x === LW - 1) || (k === 1 && x === 0) || (k === 2 && z === LW - 1) || (k === 3 && z === 0)) continue;
        const j = i + NB6[k];
        if (j < 0 || j >= N || op[j] || L[j] >= l) continue;
        L[j] = l;
        q[qt++] = j;
      }
    }
    lightGrid = L;
  }
  const blkAt = (pi) => {
    if (!lightGrid) return 0;
    const y = (pi / (PW * PW)) | 0;
    if (y >= LY) return 0;
    const r = pi - y * PW * PW, z = ((r / PW) | 0) - 1, x = (r % PW) - 1;
    return lightGrid[(y * LW + z - LX0) * LW + x - LX0] / 15;
  };

  const bufs = { solid: new Buf(), cutout: new Buf(), trans: new Buf() };
  const pos = new Float32Array(12), uv = new Float32Array(8), lt = new Float32Array(12);
  const uvr = atlas.uv;
  const ox = ch.cx * CS, oz = ch.cz * CS;
  const stands = [];

  for (let y = 0; y <= ch.top && y < H; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const pi = ((y * PW) + z + 1) * PW + x + 1;
    const v = P[pi];
    const id = v & 4095;
    if (!id) continue;
    const b = BLOCKS[id];
    if (!b || b.shape === 'none') continue;
    const st = v >> 12;
    if (b.stand) stands.push([ox + x, y, oz + z, st & 3]);
    const buf = bufs[b.pass];
    const glow = b.light >= 10 ? 1 : 0;

    if (b.shape === 'cross') {
      const r = uvr[b.stages ? b.stages[st & 3] : b.tex.side];
      const s = skyAt(pi), bl = blkAt(pi);
      for (const [ax, az, bx, bz] of [[0.15, 0.15, 0.85, 0.85], [0.85, 0.15, 0.15, 0.85]]) {
        pos.set([ox + x + ax, y, oz + z + az, ox + x + bx, y, oz + z + bz, ox + x + bx, y + 1, oz + z + bz, ox + x + ax, y + 1, oz + z + az]);
        uv.set([r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]]);
        for (let i = 0; i < 4; i++) { lt[i * 3] = s; lt[i * 3 + 1] = bl; lt[i * 3 + 2] = 0.9; }
        buf.quad(pos, uv, lt, false);
      }
      continue;
    }

    if (b.shape === 'cube' || b.shape === 'liquid') {
      const liquid = b.shape === 'liquid';
      const above = P[pi + PW * PW] & 4095;
      const lh = liquid && above !== id ? 0.875 : 1;
      for (let fi = 0; fi < 6; fi++) {
        const f = FACES[fi];
        if (fi === 3 && y === 0) continue;
        const nv = P[pi + f.n] & 4095;
        if (OPAQUE[nv]) continue;
        if (b.cullSame && nv === id) continue;
        if (liquid && LIQUID[nv] && fi !== 2) continue;
        if (liquid && fi === 2 && LIQUID[nv]) continue;
        // какая картинка
        let tk = fi === 2 ? 'top' : fi === 3 ? 'bottom' : 'side';
        let rot = false;
        if (b.rot === 'axis' && st) {
          const axis = st; // 1 — по x, 2 — по z
          if ((axis === 1 && fi <= 1) || (axis === 2 && fi >= 4)) tk = 'top';
          else { tk = 'side'; rot = axis === 1 ? fi >= 2 : (fi <= 1 || fi === 2 || fi === 3); }
        } else if (b.rot === 'facing' && fi === FRONT_FACE[st & 3]) tk = 'front';
        const r = uvr[b.tex[tk]];
        const ni = pi + f.n;
        for (let k = 0; k < 4; k++) {
          const c = f.c[k];
          const py = c[1] ? (liquid ? lh : 1) : 0;
          pos[k * 3] = ox + x + c[0]; pos[k * 3 + 1] = y + py; pos[k * 3 + 2] = oz + z + c[2];
          let [u, w] = faceUV(fi, c[0], py, c[2]);
          if (rot) { const t = u; u = w; w = 1 - t; }
          uv[k * 2] = r[0] + (r[2] - r[0]) * u; uv[k * 2 + 1] = r[1] + (r[3] - r[1]) * w;
          // мягкие тени и сглаженный свет
          const [d1, d2, d3] = f.v[k];
          const o1 = AO[P[pi + d1] & 4095], o2 = AO[P[pi + d2] & 4095], o3 = AO[P[pi + d3] & 4095];
          const ao = o1 && o2 ? 0 : 3 - o1 - o2 - o3;
          let sSum = skyAt(ni), bSum = blkAt(ni), cnt = 1;
          if (!OPAQUE[P[pi + d1] & 4095]) { sSum += skyAt(pi + d1); bSum += blkAt(pi + d1); cnt++; }
          if (!OPAQUE[P[pi + d2] & 4095]) { sSum += skyAt(pi + d2); bSum += blkAt(pi + d2); cnt++; }
          if (!(o1 && o2) && !OPAQUE[P[pi + d3] & 4095]) { sSum += skyAt(pi + d3); bSum += blkAt(pi + d3); cnt++; }
          lt[k * 3] = sSum / cnt;
          lt[k * 3 + 1] = glow ? 1 : bSum / cnt;
          lt[k * 3 + 2] = (glow ? 1 : AO_LEVEL[ao]) * f.s;
        }
        const a0 = lt[2], a1 = lt[5], a2 = lt[8], a3 = lt[11];
        buf.quad(pos, uv, lt, a0 + a2 < a1 + a3);
      }
      continue;
    }

    // плиты, ступеньки, факел — из коробок
    const s0 = skyAt(pi), b0 = glow ? 1 : blkAt(pi);
    let bs = st;
    if (b.fence) {
      const c = (d) => { const n = BLOCKS[P[pi + d] & 4095]; return n && (OPAQUE[n.id] || n.fence); };
      bs = (c(-PW) ? 1 : 0) | (c(1) ? 2 : 0) | (c(PW) ? 4 : 0) | (c(-1) ? 8 : 0);
    }
    for (const bx of boxesOf(b, bs)) {
      for (let fi = 0; fi < 6; fi++) {
        const f = FACES[fi];
        const onEdge = (fi === 0 && bx[3] === 1) || (fi === 1 && bx[0] === 0) || (fi === 2 && bx[4] === 1) || (fi === 3 && bx[1] === 0) || (fi === 4 && bx[5] === 1) || (fi === 5 && bx[2] === 0);
        if (onEdge && OPAQUE[P[pi + f.n] & 4095]) continue;
        const r = uvr[b.tex[fi === 2 ? 'top' : fi === 3 ? 'bottom' : 'side']];
        const sl = onEdge ? skyAt(pi + f.n) : s0, blv = onEdge ? Math.max(b0, blkAt(pi + f.n)) : b0;
        for (let k = 0; k < 4; k++) {
          const c = f.c[k];
          const lx = c[0] ? bx[3] : bx[0], ly = c[1] ? bx[4] : bx[1], lz = c[2] ? bx[5] : bx[2];
          pos[k * 3] = ox + x + lx; pos[k * 3 + 1] = y + ly; pos[k * 3 + 2] = oz + z + lz;
          const [u, w] = faceUV(fi, lx, ly, lz);
          uv[k * 2] = r[0] + (r[2] - r[0]) * u; uv[k * 2 + 1] = r[1] + (r[3] - r[1]) * w;
          lt[k * 3] = sl; lt[k * 3 + 1] = b.shape === 'torch' ? 1 : blv; lt[k * 3 + 2] = f.s;
        }
        buf.quad(pos, uv, lt, false);
      }
    }
  }
  return { solid: bufs.solid.geometry(), cutout: bufs.cutout.geometry(), trans: bufs.trans.geometry(), stands };
}

// материалы: свой простой шейдер (текстура × свет неба/факелов × тени + туман)
const VS = `
attribute vec3 light;
varying vec2 vUv; varying vec3 vL; varying float vDist;
void main() {
  vUv = uv; vL = light;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D map; uniform float uDay; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar;
uniform float uAlpha; uniform float uCut; uniform float uBright;
varying vec2 vUv; varying vec3 vL; varying float vDist;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < uCut) discard;
  float sky = vL.x * uDay;
  float bl = vL.y;
  float l = max(max(sky, bl), uBright) * vL.z;
  vec3 warm = mix(vec3(1.0), vec3(1.12, 0.98, 0.82), clamp((bl - sky) * 1.5, 0.0, 1.0));
  vec3 c = t.rgb * (l * 0.97 + 0.03) * warm;
  float f = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(c, uFog, f), t.a * uAlpha);
}`;

export function makeMaterials(texture) {
  const shared = {
    uDay: { value: 1 }, uFog: { value: new THREE.Color(0x9fd0ff) }, uFogNear: { value: 40 }, uFogFar: { value: 90 }, uBright: { value: 0.03 },
  };
  const mk = (cut, alpha, extra) => new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS,
    uniforms: { ...shared, map: { value: texture }, uAlpha: { value: alpha }, uCut: { value: cut } },
    ...extra,
  });
  return {
    shared,
    solid: mk(0.5, 1, {}),
    cutout: mk(0.5, 1, { side: THREE.DoubleSide }),
    trans: mk(0.02, 0.82, { transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
}
