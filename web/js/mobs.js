// Животные и монстры Кубокрафта (все свои). Таблица всех существ — в mobdata.js, здесь — тела и поведение.
// Здесь же — фигурка игрока (для друга и вида со стороны).
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.4.0';
import { BLOCKS, BY_KEY, ITEMS, COLORS } from './blocks.js?v=0.4.0';
import { move, touching } from './physics.js?v=0.4.0';
import { SEA, H } from './worldgen.js?v=0.4.0';
import { lvl, armorMax } from './enchant.js?v=0.4.0';
import { diff } from './player.js?v=0.4.0';
import { MOBS } from './mobdata.js?v=0.4.0';
import { addFx, fxL, tickFx } from './effects.js?v=0.4.0';

const matCache = new Map();
function mat(color, emissive, alpha) {
  const k = color + '|' + (emissive || '') + '|' + (alpha || '');
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, emissive: emissive || 0x000000, transparent: !!alpha, opacity: alpha || 1 }));
  return matCache.get(k);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, emissive, alpha) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, emissive, alpha));
  m.position.set(x, y, z);
  return m;
}
function pivot(child, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); g.add(child); return g; }

// ---------- виды ----------
export const KINDS = MOBS;

// ---------- заготовки тел ----------
// Каждая получает параметры из mobdata.js и B = { g, legs, anim, leg(), m }.
// Существо смотрит в сторону −z, ноги стоят на y = 0.
const TPL = {
  quad(o, B) {
    const [bw, bh, bd] = o.body, lh = o.legH, lw = o.legW || 0.2;
    const by = lh + bh / 2;
    B.g.add(box(bw, bh, bd, o.c, 0, by, 0, o.em));
    const [hw, hh, hd] = o.head;
    const head = new THREE.Group();
    head.position.set(0, by + bh * (o.headY ?? 0.35), -(bd / 2 + hd / 2 - (o.headIn ?? 0.12)));
    head.add(box(hw, hh, hd, o.hc ?? o.c, 0, 0, 0, o.em));
    if (o.eyes !== false) for (const s of [-1, 1]) head.add(box(0.08, 0.08, 0.02, o.ec ?? 0x111111, s * hw * 0.28, hh * 0.12, -hd / 2 - 0.01, o.eem));
    B.g.add(head);
    const lx = bw / 2 - lw / 2, lz = bd / 2 - lw / 2;
    for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) B.leg(x, z, lh, o.lc ?? o.c, lw);
    B.head = head; B.by = by;
  },
  biped(o, B) {
    const s = o.s || 1, L = 0.75 * s, Bh = 0.75 * s, Hd = 0.5 * s, w = (o.limbW || 0.25) * s, bw = 0.5 * s;
    const skin = o.hc ?? o.c, shirt = o.sc ?? o.c, pants = o.pc ?? o.c;
    for (const x of [-0.125 * s, 0.125 * s]) B.leg(x, 0, L, pants, w);
    B.g.add(box(bw, Bh, 0.26 * s, shirt, 0, L + Bh / 2, 0));
    const aL = 0.72 * s;
    for (const sx of [-1, 1]) {
      const arm = pivot(box(w, aL, w, o.ac ?? shirt, 0, -aL / 2, 0), sx * (bw / 2 + w / 2), L + Bh - 0.04 * s, 0);
      if (o.armsUp) arm.rotation.x = -1.45; else B.legs.push(arm);
      if (sx > 0 && (o.bow || o.sword || o.axe)) arm.children[0].add(o.bow ? box(0.06, 0.6 * s, 0.06, 0x7a5a30, 0, -0.3 * s, -0.15) : box(0.08, 0.08, 0.7 * s, o.sword ? 0x3a3a3a : 0x8a8a8a, 0, -0.32 * s, -0.3 * s));
      B.g.add(arm);
    }
    const head = new THREE.Group(); head.position.set(0, L + Bh + Hd / 2, 0);
    head.add(box(Hd * (o.headW || 1), Hd, Hd, skin, 0, 0, 0));
    for (const sx of [-1, 1]) head.add(box(0.08 * s, 0.08 * s, 0.02, o.ec ?? 0x1c2a4a, sx * 0.11 * s, 0.03 * s, -Hd / 2 - 0.01, o.eem));
    B.g.add(head); B.head = head; B.by = L + Bh / 2;
  },
  tall(o, B) {
    const L = 1.35, Bh = 0.75, Hd = 0.5, w = 0.13;
    for (const x of [-0.1, 0.1]) B.leg(x, 0, L, o.c, w);
    B.g.add(box(0.42, Bh, 0.22, o.c, 0, L + Bh / 2, 0));
    for (const sx of [-1, 1]) { const a = pivot(box(w, 1.3, w, o.c, 0, -0.65, 0), sx * 0.28, L + Bh - 0.04, 0); B.legs.push(a); B.g.add(a); }
    const head = new THREE.Group(); head.position.set(0, L + Bh + Hd / 2, 0);
    head.add(box(Hd, Hd, Hd, o.c));
    for (const sx of [-1, 1]) head.add(box(0.14, 0.05, 0.02, o.ec, sx * 0.12, 0, -0.26, o.ec));
    B.g.add(head); B.head = head; B.by = L + Bh / 2;
  },
  robe(o, B) {
    for (const x of [-0.12, 0.12]) B.leg(x, 0, 0.55, o.pc ?? 0x2a2a2a, 0.18);
    B.g.add(box(0.52, 1.0, 0.32, o.c, 0, 1.05, 0));
    B.g.add(box(0.6, 0.2, 0.22, o.ac ?? o.c, 0, 1.25, -0.2));
    if (o.bow) B.g.add(box(0.06, 0.06, 0.6, 0x7a5a30, 0.2, 1.3, -0.45));
    if (o.axe) B.g.add(box(0.06, 0.6, 0.06, 0x7a5a30, 0.25, 1.35, -0.35), box(0.06, 0.2, 0.26, 0xb0b0b0, 0.25, 1.6, -0.46));
    const head = new THREE.Group(); head.position.set(0, 1.78, 0);
    head.add(box(0.46, 0.5, 0.46, o.hc ?? 0xe6b48a));
    head.add(box(0.1, 0.2, 0.1, o.nose ?? 0xd8a070, 0, -0.08, -0.28));
    for (const sx of [-1, 1]) head.add(box(0.07, 0.07, 0.02, o.ec ?? 0x2a5a2a, sx * 0.1, 0.04, -0.24));
    B.g.add(head); B.head = head; B.by = 1.05;
  },
  cube(o, B) {
    const s = 0.52 * (B.m.size || 1);
    const body = box(s, s, s, o.c, 0, s / 2, 0, o.em, o.alpha);
    B.g.add(body);
    B.g.add(box(s * 0.55, s * 0.55, s * 0.55, o.core, 0, s / 2, 0, o.coreEm));
    for (const sx of [-1, 1]) B.g.add(box(s * 0.16, s * 0.16, 0.02, 0x111111, sx * s * 0.22, s * 0.66, -s / 2 - 0.01));
    B.g.add(box(s * 0.12, s * 0.06, 0.02, 0x111111, 0, s * 0.36, -s / 2 - 0.01));
    B.m.squash = body;
  },
  spider(o, B) {
    const s = o.s || 1, y = 0.42 * s;
    B.g.add(box(0.6 * s, 0.46 * s, 0.6 * s, o.c, 0, y, 0));
    B.g.add(box(0.9 * s, 0.7 * s, 1.0 * s, o.c, 0, y + 0.1 * s, 0.75 * s));
    B.g.add(box(0.52 * s, 0.44 * s, 0.46 * s, o.c, 0, y, -0.5 * s));
    for (const [x, yy] of [[-0.14, 0.06], [0.14, 0.06], [-0.07, 0.14], [0.07, 0.14]]) B.g.add(box(0.07 * s, 0.07 * s, 0.02, o.ec, x * s, y + yy * s, -0.74 * s, o.ec));
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) {
      const l = pivot(box(1.0 * s, 0.09 * s, 0.09 * s, o.c, sd * 0.5 * s, 0, 0), sd * 0.28 * s, y, (-0.25 + i * 0.17) * s);
      l.rotation.z = -sd * 0.45;
      B.g.add(l);
      B.anim.push({ o: l, ax: 'y', amp: 0.35, f: 2, ph: i * 1.6 + (sd > 0 ? Math.PI : 0), base: 0, mode: 'walk' });
    }
    B.by = y;
  },
  fish(o, B) {
    const [w, h, l] = o.body, y = h / 2 + 0.05;
    B.g.add(box(w, h, l, o.c, 0, y, 0));
    B.g.add(box(w * 0.9, h * 0.35, l * 0.8, o.belly ?? o.c, 0, y - h * 0.3, 0));
    if (o.stripes) for (const z of [-0.1, 0.1]) B.g.add(box(w * 1.05, h * 1.02, l * 0.1, o.stripes, 0, y, z * l * 2));
    const tail = pivot(box(0.04, h * 0.9, l * 0.35, o.c, 0, 0, l * 0.17), 0, y, l / 2);
    B.g.add(tail);
    B.anim.push({ o: tail, ax: 'y', amp: 0.5, f: 9, ph: 0, base: 0, mode: 'time' });
    if (o.fin) B.g.add(box(0.06, h * 0.5, l * 0.25, o.c, 0, y + h * 0.6, 0));
    for (const sx of [-1, 1]) B.g.add(box(0.02, 0.06, 0.06, 0x111111, sx * (w / 2 + 0.01), y + h * 0.15, -l * 0.35));
    B.by = y;
  },
  puffer(o, B) {
    const s = 0.5, y = 0.3;
    B.g.add(box(s, s, s, o.c, 0, y, 0));
    for (const [x, yy, z] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0]]) B.g.add(box(0.06, 0.06, 0.06, 0xf2f2e0, x * 0.3, y + yy * 0.3, z * 0.3));
    for (const sx of [-1, 1]) B.g.add(box(0.08, 0.08, 0.02, 0x111111, sx * 0.12, y + 0.08, -0.26));
    B.by = y;
  },
  eyefish(o, B) {
    const y = 0.45;
    B.g.add(box(0.8, 0.8, 0.8, o.c, 0, y, 0));
    B.g.add(box(0.3, 0.3, 0.04, 0xf2f2f2, 0, y, -0.41), box(0.14, 0.14, 0.04, 0xf17d30, 0, y, -0.43, 0x6a2a00));
    for (const [x, yy, z] of [[0.45, 0.3, 0], [-0.45, 0.3, 0], [0, 0.5, 0.3], [0.45, -0.3, 0.2], [-0.45, -0.3, 0.2], [0, -0.48, 0]]) B.g.add(box(0.1, 0.1, 0.1, o.spike, x, y + yy, z));
    const tail = pivot(box(0.2, 0.2, 0.6, o.c, 0, 0, 0.3), 0, y, 0.4);
    B.g.add(tail);
    B.anim.push({ o: tail, ax: 'y', amp: 0.4, f: 5, ph: 0, base: 0, mode: 'time' });
    B.by = y;
  },
  bird(o, B) {
    const [w, h, d] = o.body, lh = o.legH || 0, y = o.y ?? lh + h / 2;
    B.g.add(box(w, h, d, o.c, 0, y, 0, o.em));
    let head = null;
    if (o.head) {
      const [hw, hh, hd] = o.head;
      head = new THREE.Group(); head.position.set(0, y + h * 0.35, -d / 2 - hd / 2 + 0.06);
      head.add(box(hw, hh, hd, o.hc ?? o.c, 0, 0, 0, o.em));
      for (const sx of [-1, 1]) head.add(box(0.06, 0.06, 0.02, o.ec ?? 0x111111, sx * hw * 0.28, hh * 0.1, -hd / 2 - 0.01, o.eem));
      B.g.add(head);
    }
    for (const sx of [-1, 1]) {
      const wing = pivot(box(o.wing[0], 0.05, o.wing[1], o.wc ?? o.c, sx * o.wing[0] / 2, 0, 0, null, o.wingAlpha), sx * w / 2, y + h * 0.25, 0);
      B.g.add(wing);
      B.anim.push({ o: wing, ax: 'z', amp: 0.8, f: 16, ph: 0, base: 0, sign: sx, mode: 'time' });
    }
    if (lh) for (const x of [-0.06, 0.06]) B.g.add(box(0.04, lh, 0.04, 0x333333, x, lh / 2, 0));
    B.head = head; B.by = y;
  },
  squid(o, B) {
    const y = 0.85;
    B.g.add(box(0.75, 0.9, 0.75, o.c, 0, y, 0, o.em));
    for (const sx of [-1, 1]) B.g.add(box(0.02, 0.1, 0.1, 0xf2f2f2, sx * 0.38, y - 0.15, -0.2));
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const t = pivot(box(0.1, 0.7, 0.1, o.c, 0, -0.35, 0, o.em), Math.cos(a) * 0.26, y - 0.45, Math.sin(a) * 0.26);
      B.g.add(t);
      B.anim.push({ o: t, ax: i % 2 ? 'x' : 'z', amp: 0.4, f: 4, ph: i, base: 0, mode: 'time' });
    }
    B.by = y;
  },
  ghast(o, B) {
    const y = 2.3;
    B.g.add(box(2.6, 2.6, 2.6, o.c, 0, y, 0));
    for (const sx of [-1, 1]) B.g.add(box(0.5, 0.12, 0.02, 0x555555, sx * 0.6, y + 0.35, -1.31));
    B.g.add(box(0.6, 0.18, 0.02, 0x555555, 0, y - 0.45, -1.31));
    for (let i = 0; i < 9; i++) {
      const L = 0.8 + ((i * 37) % 7) / 7;
      const t = pivot(box(0.22, L, 0.22, o.c, 0, -L / 2, 0), ((i % 3) - 1) * 0.75, y - 1.3, (Math.floor(i / 3) - 1) * 0.75);
      B.g.add(t);
      B.anim.push({ o: t, ax: 'x', amp: 0.3, f: 2, ph: i, base: 0, mode: 'time' });
    }
    B.by = y;
  },
  golem(o, B) {
    for (const x of [-0.25, 0.25]) B.leg(x, 0, 0.9, o.c, 0.34);
    B.g.add(box(1.1, 0.95, 0.6, o.c, 0, 1.38, 0));
    B.g.add(box(0.6, 0.3, 0.45, o.c, 0, 0.98, 0));
    for (const sx of [-1, 1]) { const a = pivot(box(0.3, 1.5, 0.3, o.c, 0, -0.75, 0), sx * 0.7, 1.8, 0); B.legs.push(a); B.g.add(a); }
    const head = new THREE.Group(); head.position.set(0, 2.15, -0.15);
    head.add(box(0.5, 0.6, 0.5, o.c), box(0.12, 0.25, 0.12, o.c, 0, -0.15, -0.3));
    for (const sx of [-1, 1]) head.add(box(0.08, 0.06, 0.02, 0x8a1a1a, sx * 0.12, 0.06, -0.26));
    B.g.add(head);
    B.g.add(box(0.3, 0.5, 0.05, o.v, 0.2, 1.3, -0.31), box(0.08, 0.4, 0.05, o.v, -0.35, 1.5, -0.31));
    B.head = head; B.by = 1.38;
  },
  snowman(o, B) {
    B.g.add(box(0.75, 0.75, 0.75, 0xf4f8fa, 0, 0.38, 0), box(0.6, 0.6, 0.6, 0xf4f8fa, 0, 1.05, 0));
    const head = new THREE.Group(); head.position.set(0, 1.62, 0);
    head.add(box(0.5, 0.5, 0.5, 0xe8902a));
    for (const sx of [-1, 1]) head.add(box(0.1, 0.1, 0.02, 0x3a1a00, sx * 0.11, 0.06, -0.26, 0xffa000));
    head.add(box(0.26, 0.06, 0.02, 0x3a1a00, 0, -0.1, -0.26, 0xffa000));
    B.g.add(head);
    for (const sx of [-1, 1]) { const a = pivot(box(0.06, 0.06, 0.7, 0x6a4a2a, 0, 0, 0), sx * 0.3, 1.15, 0); a.rotation.y = sx * 1.2; a.rotation.z = sx * 0.4; B.g.add(a); }
    B.head = head; B.by = 1;
  },
  creeper(o, B) {
    for (const [x, z] of [[-0.13, -0.18], [0.13, -0.18], [-0.13, 0.18], [0.13, 0.18]]) B.leg(x, z, 0.36, o.c, 0.24);
    const body = new THREE.Group();
    body.add(box(0.5, 0.9, 0.3, o.c, 0, 0.81, 0));
    const head = new THREE.Group(); head.position.set(0, 1.51, 0);
    head.add(box(0.5, 0.5, 0.5, o.c));
    for (const sx of [-1, 1]) head.add(box(0.12, 0.12, 0.02, 0x111111, sx * 0.12, 0.08, -0.26));
    head.add(box(0.12, 0.18, 0.02, 0x111111, 0, -0.08, -0.26), box(0.06, 0.14, 0.02, 0x111111, -0.09, -0.12, -0.26), box(0.06, 0.14, 0.02, 0x111111, 0.09, -0.12, -0.26));
    body.add(head);
    for (let i = 0; i < 8; i++) body.add(box(0.08, 0.08, 0.02, 0x3a8a2a, ((i * 13) % 5 - 2) * 0.09, 0.5 + ((i * 7) % 6) * 0.13, -0.16));
    B.g.add(body); B.m.swell = body; B.head = head; B.by = 0.8;
  },
  shulker(o, B) {
    B.g.add(box(1, 0.5, 1, o.c, 0, 0.25, 0));
    const lid = pivot(box(1, 0.45, 1, o.c, 0, 0.22, 0), 0, 0.52, 0);
    B.g.add(lid);
    B.anim.push({ o: lid, ax: 'py', amp: 0.12, f: 2, ph: 0, base: 0.62, mode: 'time' });
    const head = new THREE.Group(); head.position.set(0, 0.55, 0);
    head.add(box(0.5, 0.45, 0.5, o.hc));
    for (const sx of [-1, 1]) head.add(box(0.07, 0.07, 0.02, 0x111111, sx * 0.1, 0.04, -0.26));
    B.g.add(head); B.head = head; B.by = 0.5;
  },
  worm(o, B) {
    const seg = [[0.3, 0.24, 0.26, -0.36], [0.4, 0.3, 0.32, -0.07], [0.3, 0.24, 0.26, 0.24], [0.2, 0.16, 0.2, 0.46]];
    seg.forEach(([w, h, d, z], i) => {
      const s = pivot(box(w, h, d, o.c, 0, 0, 0, o.em), 0, h / 2, z);
      B.g.add(s);
      B.anim.push({ o: s, ax: 'y', amp: 0.3, f: 8, ph: i, base: 0, mode: 'time' });
    });
    B.g.add(box(0.05, 0.05, 0.02, 0x111111, -0.08, 0.15, -0.5), box(0.05, 0.05, 0.02, 0x111111, 0.08, 0.15, -0.5));
    B.by = 0.15;
  },
  breeze(o, B) {
    const head = new THREE.Group(); head.position.set(0, 1.4, 0);
    head.add(box(0.55, 0.55, 0.55, o.c));
    for (const sx of [-1, 1]) head.add(box(0.12, 0.08, 0.02, o.ec, sx * 0.12, 0.02, -0.28, o.ec));
    B.g.add(head);
    const ring = new THREE.Group(); ring.position.y = 0.8;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; ring.add(box(0.1, 0.5, 0.1, 0xd8e8ff, Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4)); }
    B.g.add(ring);
    B.anim.push({ o: ring, ax: 'y', f: 4, mode: 'spin' });
    const swirl = box(0.45, 0.6, 0.45, 0xc8d8ff, 0, 0.3, 0, null, 0.5);
    B.g.add(swirl);
    B.anim.push({ o: swirl, ax: 'y', f: -6, mode: 'spin' });
    B.head = head; B.by = 1;
  },
  strider(o, B) {
    for (const x of [-0.25, 0.25]) B.leg(x, 0, 0.95, 0x5a4a4a, 0.2);
    B.g.add(box(0.9, 0.85, 0.9, o.c, 0, 1.38, 0));
    for (let i = 0; i < 6; i++) B.g.add(box(0.06, 0.35, 0.06, 0x5a2a2a, ((i % 3) - 1) * 0.3, 1.95, (i < 3 ? -0.2 : 0.2)));
    for (const sx of [-1, 1]) B.g.add(box(0.08, 0.08, 0.02, 0x111111, sx * 0.18, 1.5, -0.46));
    B.by = 1.38;
  },
  wither(o, B) {
    const c = o.c;
    B.g.add(box(0.26, 1.4, 0.26, c, 0, 1.3, 0));
    for (const y of [1.15, 1.4, 1.65]) B.g.add(box(0.9, 0.09, 0.4, c, 0, y, 0));
    B.g.add(box(2.2, 0.3, 0.3, c, 0, 2.05, 0));
    const tail = pivot(box(0.22, 0.8, 0.22, c, 0, -0.4, 0), 0, 0.62, 0);
    tail.rotation.x = 0.5;
    B.g.add(tail);
    B.anim.push({ o: tail, ax: 'x', amp: 0.2, f: 2, ph: 0, base: 0.5, mode: 'time' });
    const heads = [];
    for (const [x, y, s] of [[0, 2.55, 0.66], [-0.95, 2.35, 0.48], [0.95, 2.35, 0.48]]) {
      const hd = new THREE.Group(); hd.position.set(x, y, 0);
      hd.add(box(s, s, s, 0x2a2a2a));
      for (const sx of [-1, 1]) hd.add(box(s * 0.2, s * 0.12, 0.02, 0xbfe8ff, sx * s * 0.22, s * 0.08, -s / 2 - 0.01, 0x8ad8ff));
      hd.add(box(s * 0.5, s * 0.08, 0.02, 0x111111, 0, -s * 0.22, -s / 2 - 0.01));
      B.g.add(hd); heads.push(hd);
    }
    B.g.userData.heads = heads;
    B.head = heads[0]; B.by = 1.3;
  },
  dragon(o, B) {
    const c = o.c, y = 1.3;
    B.g.add(box(1.5, 1.2, 2.8, c, 0, y, 0));
    for (let i = 0; i < 5; i++) B.g.add(box(0.12, 0.3, 0.3, 0x3a3a44, 0, y + 0.72, -1 + i * 0.5));
    for (let i = 0; i < 3; i++) B.g.add(box(0.55 - i * 0.05, 0.55, 0.6, c, 0, y + 0.15 + i * 0.12, -1.7 - i * 0.55));
    const head = new THREE.Group(); head.position.set(0, y + 0.45, -3.6);
    head.add(box(0.95, 0.6, 1.2, c), box(0.7, 0.25, 0.7, c, 0, -0.35, -0.2), box(0.5, 0.3, 0.6, c, 0, 0.05, -0.85));
    for (const sx of [-1, 1]) { head.add(box(0.2, 0.1, 0.02, o.ec, sx * 0.25, 0.1, -0.61, o.ec)); head.add(box(0.1, 0.3, 0.1, 0x3a3a44, sx * 0.3, 0.42, 0.35)); }
    B.g.add(head);
    for (let i = 0; i < 6; i++) {
      const s = 0.5 - i * 0.05;
      B.g.add(box(s, s, 0.6, c, 0, y - i * 0.08, 1.7 + i * 0.6));
    }
    for (const sx of [-1, 1]) {
      const wing = pivot(box(3.8, 0.08, 2.2, 0x5a4870, sx * 1.9, 0, 0.4), sx * 0.7, y + 0.5, -0.5);
      B.g.add(wing);
      B.anim.push({ o: wing, ax: 'z', amp: 0.55, f: 3, ph: 0, base: 0, sign: sx, mode: 'time' });
    }
    for (const [x, z] of [[-0.6, -0.9], [0.6, -0.9], [-0.6, 0.9], [0.6, 0.9]]) B.leg(x, z, 0.75, c, 0.3);
    B.head = head; B.by = y;
  },
};

function buildModel(kind, m) {
  const g = new THREE.Group();
  const legs = [];
  const anim = [];
  const leg = (x, z, h, c, w = 0.16) => { const l = pivot(box(w, h, w, c, 0, -h / 2, 0), x, h, z); g.add(l); legs.push(l); };
  const k = MOBS[kind];
  if (k.body) {
    const [tpl, o] = k.body;
    const Bd = { g, legs, anim, leg, m, head: null, by: 0 };
    TPL[tpl](o, Bd);
    for (const [part, w, h, d, c, x, y, z, em] of o.x || []) {
      if (part === 'h' && Bd.head) Bd.head.add(box(w, h, d, c, x, y, z, em));
      else g.add(box(w, h, d, c, x, y + (part === 'b' ? Bd.by : 0), z, em));
    }
    if (m.tame && Bd.head) Bd.head.add(box(0.5, 0.08, 0.5, 0xd02a2a, 0, -0.2, 0.05));
    g.userData.head = Bd.head;
  } else if (kind === 'fluff') {
    const col = (COLORS.find((c) => c[0] === (m.color || 'white')) || COLORS[0])[2];
    g.add(box(0.8, 0.6, 1.0, col, 0, 0.6, 0));
    g.add(box(0.46, 0.42, 0.4, col, 0, 0.85, -0.6));
    g.add(box(0.1, 0.4, 0.06, col, -0.14, 1.2, -0.62), box(0.1, 0.4, 0.06, col, 0.14, 1.2, -0.62));
    g.add(box(0.08, 0.08, 0.02, 0x222222, -0.11, 0.9, -0.81), box(0.08, 0.08, 0.02, 0x222222, 0.11, 0.9, -0.81), box(0.08, 0.06, 0.02, 0xff8fb0, 0, 0.8, -0.81));
    for (const [x, z] of [[-0.25, -0.35], [0.25, -0.35], [-0.25, 0.35], [0.25, 0.35]]) leg(x, z, 0.32, 0xd8d0c8);
  } else if (kind === 'cow') {
    g.add(box(0.9, 0.75, 1.3, 0x6b4a2b, 0, 0.95, 0));
    g.add(box(0.5, 0.3, 0.5, 0xf2efe8, 0.2, 1.15, 0.2), box(0.4, 0.3, 0.4, 0xf2efe8, -0.25, 0.9, -0.3));
    g.add(box(0.55, 0.5, 0.45, 0x6b4a2b, 0, 1.25, -0.82));
    g.add(box(0.4, 0.2, 0.1, 0xe8b0a0, 0, 1.08, -1.06));
    g.add(box(0.08, 0.2, 0.08, 0xf2e8c8, -0.22, 1.58, -0.8), box(0.08, 0.2, 0.08, 0xf2e8c8, 0.22, 1.58, -0.8));
    g.add(box(0.08, 0.08, 0.02, 0x111111, -0.14, 1.32, -1.05), box(0.08, 0.08, 0.02, 0x111111, 0.14, 1.32, -1.05));
    for (const [x, z] of [[-0.3, -0.45], [0.3, -0.45], [-0.3, 0.45], [0.3, 0.45]]) leg(x, z, 0.6, 0x4a3019, 0.2);
  } else if (kind === 'chicken') {
    g.add(box(0.4, 0.35, 0.5, 0xf6f6f2, 0, 0.45, 0));
    g.add(box(0.26, 0.3, 0.24, 0xf6f6f2, 0, 0.72, -0.26));
    g.add(box(0.1, 0.08, 0.12, 0xf2b22a, 0, 0.7, -0.44), box(0.06, 0.1, 0.1, 0xe02a2a, 0, 0.9, -0.28));
    g.add(box(0.05, 0.05, 0.02, 0x111111, -0.08, 0.77, -0.39), box(0.05, 0.05, 0.02, 0x111111, 0.08, 0.77, -0.39));
    for (const [x, z] of [[-0.1, 0], [0.1, 0]]) leg(x, z, 0.28, 0xf2b22a, 0.06);
  } else if (kind === 'villager') {
    const robe = [0x8a5a2e, 0x3f6ab0, 0x4c7a26, 0x8a3cbc][m.look || 0];
    g.add(box(0.5, 0.9, 0.32, robe, 0, 1.05, 0));
    g.add(box(0.46, 0.46, 0.46, 0xe6b48a, 0, 1.75, 0));
    g.add(box(0.5, 0.12, 0.5, 0xb08850, 0, 2.02, 0), box(0.32, 0.18, 0.32, 0xb08850, 0, 2.15, 0));
    g.add(box(0.36, 0.16, 0.04, 0xd8d8d8, 0, 1.56, -0.24));
    g.add(box(0.07, 0.07, 0.02, 0x2a1a0a, -0.1, 1.8, -0.24), box(0.07, 0.07, 0.02, 0x2a1a0a, 0.1, 1.8, -0.24));
    g.add(box(0.6, 0.18, 0.2, robe, 0, 1.25, -0.2));
    for (const x of [-0.12, 0.12]) leg(x, 0, 0.6, 0x3a2a1a, 0.18);
  } else if (kind === 'shadow') {
    const body = box(0.8, 0.8, 0.8, 0x23163a, 0, 0.4, 0);
    g.add(body);
    g.add(box(0.14, 0.14, 0.04, 0x6ff2ff, -0.18, 0.55, -0.41, 0x6ff2ff), box(0.14, 0.14, 0.04, 0x6ff2ff, 0.18, 0.55, -0.41, 0x6ff2ff));
    g.add(box(0.3, 0.06, 0.04, 0x6ff2ff, 0, 0.3, -0.41, 0x2a8a9a));
    m.squash = body;
  } else if (kind === 'firefly') {
    g.add(box(0.6, 0.6, 0.6, 0xff7a1a, 0, 0.75, 0, 0xc04000));
    g.add(box(0.4, 0.4, 0.4, 0xffd04a, 0, 1.25, 0, 0xffa000));
    g.add(box(0.1, 0.1, 0.04, 0x2a0a00, -0.13, 0.8, -0.31), box(0.1, 0.1, 0.04, 0x2a0a00, 0.13, 0.8, -0.31));
    const ring = new THREE.Group(); ring.position.y = 0.55;
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; ring.add(box(0.1, 0.45, 0.1, 0xffc02a, Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5, 0xff8000)); }
    g.add(ring);
    anim.push({ o: ring, ax: 'y', f: 3, mode: 'spin' });
  } else if (kind === 'guardian') {
    g.add(box(0.9, 1.1, 0.5, 0x0f2a33, 0, 1.6, 0));
    g.add(box(0.3, 0.3, 0.05, 0x5ef2e0, 0, 1.75, -0.27, 0x3ad0c0));
    g.add(box(0.7, 0.6, 0.6, 0x0f2a33, 0, 2.45, 0));
    g.add(box(0.12, 0.3, 0.12, 0x5ef2e0, -0.25, 2.85, 0, 0x3ad0c0), box(0.12, 0.3, 0.12, 0x5ef2e0, 0.25, 2.85, 0, 0x3ad0c0));
    const arm = (x) => { const a = pivot(box(0.25, 1.2, 0.25, 0x0f2a33, 0, -0.6, 0), x, 2.1, 0); g.add(a); legs.push(a); };
    arm(-0.6); arm(0.6);
    for (const x of [-0.22, 0.22]) leg(x, 0, 1.05, 0x0b1f26, 0.3);
  }
  g.userData.legs = legs;
  g.userData.anim = anim;
  return g;
}
// ---------- фигурка игрока ----------
const ARMOR_COL = { leather: 0xa0663a, iron: 0xd5d9de, gold: 0xf2c230, diamond: 0x62d6d4, peklit: 0x5a4854 };
export function makeAvatar(look = {}) {
  const g = new THREE.Group();
  const skin = look.skin || 0xe6b48a, shirt = look.shirt || 0xef7f22, pants = look.pants || 0x3550b4, hair = look.hair || 0x5a3a1a;
  const head = new THREE.Group(); head.position.y = 1.5;
  head.add(box(0.5, 0.5, 0.5, skin, 0, 0.25, 0));
  head.add(box(0.52, 0.16, 0.52, hair, 0, 0.46, 0), box(0.52, 0.3, 0.1, hair, 0, 0.33, 0.22));
  head.add(box(0.08, 0.08, 0.02, 0x1c2a4a, -0.11, 0.28, -0.26), box(0.08, 0.08, 0.02, 0x1c2a4a, 0.11, 0.28, -0.26));
  g.add(head);
  g.add(box(0.5, 0.75, 0.26, shirt, 0, 1.125, 0));
  const limb = (x, y, c, w = 0.24) => { const p = pivot(box(w, 0.72, w, c, 0, -0.36, 0), x, y, 0); g.add(p); return p; };
  const armL = limb(-0.37, 1.48, shirt), armR = limb(0.37, 1.48, shirt);
  armL.children[0].add(box(0.25, 0.22, 0.25, skin, 0, -0.26, 0));
  armR.children[0].add(box(0.25, 0.22, 0.25, skin, 0, -0.26, 0));
  const legL = limb(-0.125, 0.75, pants), legR = limb(0.125, 0.75, pants);
  const name = makeLabel(look.nick || '');
  name.position.y = 2.25;
  g.add(name);
  g.userData = { head, armL, armR, legL, legR, armor: [], name };
  return g;
}
// стойка для брони: человечек из палочек, на него надевается одежда так же, как на игрока
export function makeStand() {
  const g = new THREE.Group();
  const W = 0xb5874f, D = 0x8a6235;
  const head = new THREE.Group(); head.position.y = 1.5;
  head.add(box(0.12, 0.42, 0.12, W, 0, 0.21, 0));
  g.add(head);
  g.add(box(0.12, 0.8, 0.12, W, 0, 1.1, 0), box(0.8, 0.12, 0.12, D, 0, 1.44, 0), box(0.56, 0.1, 0.12, D, 0, 0.78, 0));
  const limb = (x, y) => { const p = pivot(box(0.1, 0.68, 0.1, W, 0, -0.34, 0), x, y, 0); g.add(p); return p; };
  const armL = limb(-0.37, 1.44), armR = limb(0.37, 1.44);
  armL.rotation.x = armR.rotation.x = -0.15;
  const legL = limb(-0.125, 0.75), legR = limb(0.125, 0.75);
  g.userData = { head, armL, armR, legL, legR, armor: [] };
  return g;
}
export function dressAvatar(av, armor) {
  const u = av.userData;
  for (const a of u.armor) a.parent.remove(a);
  u.armor = [];
  (armor || []).forEach((s, slot) => {
    if (!s) return;
    const it = ITEMS[s.k];
    if (!it) return;
    const matKey = s.k.split('_')[0];
    let col = ARMOR_COL[matKey] || 0x888888;
    if (it.dyeable && s.c) col = new THREE.Color((COLORS.find((c) => c[0] === s.c) || [])[2] || '#a0663a').getHex();
    const add = (parent, m) => { parent.add(m); u.armor.push(m); };
    if (slot === 0) add(u.head, box(0.58, 0.3, 0.58, col, 0, 0.42, 0));
    if (slot === 1) { add(av, box(0.56, 0.8, 0.32, col, 0, 1.13, 0)); add(u.armL.children[0], box(0.3, 0.3, 0.3, col, 0, 0.2, 0)); add(u.armR.children[0], box(0.3, 0.3, 0.3, col, 0, 0.2, 0)); }
    if (slot === 2) { add(u.legL.children[0], box(0.28, 0.5, 0.28, col, 0, 0.1, 0)); add(u.legR.children[0], box(0.28, 0.5, 0.28, col, 0, 0.1, 0)); }
    if (slot === 3) { add(u.legL.children[0], box(0.3, 0.2, 0.32, col, 0, -0.27, -0.02)); add(u.legR.children[0], box(0.3, 0.2, 0.32, col, 0, -0.27, -0.02)); }
  });
}
export function animateAvatar(av, walk, swing) {
  const u = av.userData;
  const s = Math.sin(walk * 2.2) * 0.7;
  u.legL.rotation.x = s; u.legR.rotation.x = -s;
  u.armL.rotation.x = -s * 0.8; u.armR.rotation.x = s * 0.8 - swing * 1.6;
}
export function makeLabel(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const g = c.getContext('2d');
  g.font = 'bold 28px sans-serif';
  const w = Math.min(250, g.measureText(text).width + 20);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect((256 - w) / 2, 4, w, 40);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.6, 0.3, 1);
  s.visible = !!text;
  return s;
}


// ---------- помощники ----------
const V = new THREE.Vector3();
const isSolid = (w, x, y, z) => BLOCKS[w.get(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
function skyOpen(w, m) {
  const x = Math.floor(m.pos.x), z = Math.floor(m.pos.z);
  for (let y = Math.floor(m.pos.y + m.h); y < Math.min(H, m.pos.y + 60); y++) { const b = BLOCKS[w.get(x, y, z)]; if (b.opaque || b.liquid) return false; }
  return true;
}
function groundBelow(w, m, max) {
  for (let d = 0; d < max; d++) if (isSolid(w, m.pos.x, m.pos.y - d - 0.1, m.pos.z) || BLOCKS[w.get(Math.floor(m.pos.x), Math.floor(m.pos.y - d - 0.1), Math.floor(m.pos.z))].liquid) return d;
  return max;
}
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// бартер Хрякина: за золото — случайная вещь
const BARTER = [['ender_pearl', 1, 2], ['string', 3, 8], ['obsidian', 1, 2], ['quartz', 4, 10], ['potion_fire_res', 1, 1], ['soul_sand', 2, 6], ['leather', 2, 4], ['glowstone_dust', 2, 5], ['iron', 2, 4], ['magma_cream', 1, 2]];

// ---------- все существа ----------
export class Mobs {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.spawnT = 0;
    this.lookT = 0;
    this.creakT = 0;
    this.boss = null;
  }
  clear() { for (const m of this.list) this.scene.remove(m.mesh); this.list = []; this.boss = null; if (G.ui && G.ui.bossBar) G.ui.bossBar(null); }

  spawn(kind, x, y, z, extra = {}) {
    const k = MOBS[kind];
    if (!k) return null;
    const m = { kind, k, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), hw: k.hw, h: k.h, eye: k.h * 0.8, hp: k.hp, yaw: Math.random() * 6.28, onGround: false, t: 0, think: 0, dir: null, hurt: 0, cool: 1, rcool: 1 + Math.random() * 2, walk: 0, panic: 0, angry: 0, undead: !!k.undead, home: new THREE.Vector3(x, y, z), ...extra };
    if (k.sized) {
      m.size = m.size || [1, 2, 4][Math.random() * 3 | 0];
      m.hw = k.hw * m.size; m.h = k.h * m.size; m.hp = k.hp * m.size * m.size; m.eye = m.h * 0.6;
    }
    if (kind === 'visor' && m.summon) { m.charge = 6; m.hp = 1; }
    m.maxHp = kind === 'visor' ? k.hp : m.hp;
    m.mesh = buildModel(kind, m);
    m.mesh.position.copy(m.pos);
    if (m.baby) m.mesh.scale.setScalar(0.55);
    this.scene.add(m.mesh);
    this.list.push(m);
    return m;
  }

  rebuild(m) {
    this.scene.remove(m.mesh);
    m.mesh = buildModel(m.kind, m);
    if (m.baby) m.mesh.scale.setScalar(0.55);
    this.scene.add(m.mesh);
  }

  raycast(o, d, max) {
    let best = null;
    for (const m of this.list) {
      const mn = [m.pos.x - m.hw, m.pos.y, m.pos.z - m.hw], mx = [m.pos.x + m.hw, m.pos.y + m.h, m.pos.z + m.hw];
      let t0 = 0, t1 = max;
      const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < mn[a] || oo[a] > mx[a]) { ok = false; break; } continue; }
        let ta = (mn[a] - oo[a]) / dd[a], tb = (mx[a] - oo[a]) / dd[a];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && (!best || t0 < best.t)) best = { mob: m, t: t0 };
    }
    return best;
  }
  at(p, r, not) {
    for (const m of this.list) if (m !== not && Math.abs(p.x - m.pos.x) < m.hw + r && Math.abs(p.z - m.pos.z) < m.hw + r && p.y > m.pos.y - r && p.y < m.pos.y + m.h + r) return m;
    return null;
  }
  blocking(x, y, z) {
    return this.list.some((m) => m.pos.x + m.hw > x && m.pos.x - m.hw < x + 1 && m.pos.z + m.hw > z && m.pos.z - m.hw < z + 1 && m.pos.y + m.h > y && m.pos.y < y + 1);
  }

  // перенести существо в случайное место рядом (Долговяз, Ракушник)
  teleport(m, c, r = 12) {
    const w = G.world;
    for (let i = 0; i < 20; i++) {
      const x = Math.floor(c.x + (Math.random() - 0.5) * 2 * r), z = Math.floor(c.z + (Math.random() - 0.5) * 2 * r);
      for (let y = Math.floor(c.y) + 6; y > c.y - 8; y--) {
        if (isSolid(w, x, y - 1, z) && !BLOCKS[w.get(x, y, z)].solid && !BLOCKS[w.get(x, y + 1, z)].solid && !BLOCKS[w.get(x, y + 2, z)].solid && !BLOCKS[w.get(x, y, z)].liquid) {
          G.ui.particles(m.pos.x, m.pos.y + 1, m.pos.z, BLOCKS[BY_KEY.obsidian.id]);
          m.pos.set(x + 0.5, y, z + 0.5); m.vel.set(0, 0, 0);
          G.sfx.play('teleport');
          return true;
        }
      }
    }
    return false;
  }

  hit(m, dmg, dir, opt = {}) {
    if (m.dead || m.hurt > 0.25 || m.charge > 0) return;
    const k = m.k;
    // Скрипень не умирает, пока цело его сердце
    if (k.creaking && m.heart && (G.world.get(m.heart.x, m.heart.y, m.heart.z) & 4095) === BY_KEY.creaking_heart.id) {
      m.hurt = 0.5; G.sfx.play('creak');
      G.ui.particles(m.pos.x, m.pos.y + 1.5, m.pos.z, BLOCKS[BY_KEY.resin_block.id]);
      return;
    }
    dmg *= 1 - Math.min(0.8, fxL(m, 'resist') * 0.2);
    m.hp -= dmg;
    m.hurt = 0.5;
    const kb = 6 * (1 + (opt.kb || 0) * 0.8) * (1 - (k.kb || 0));
    if (dir) { m.vel.x += dir.x * kb; m.vel.z += dir.z * kb; if (!k.fly && !k.still) m.vel.y = 4 * (1 - (k.kb || 0)); }
    if (opt.fire && !k.fireproof) m.burn = 4 * opt.fire;
    if (opt.loot) m.loot = opt.loot;
    m.panic = 5;
    m.target = true;
    if (k.neutral && opt.byPlayer !== false) {
      m.angry = 30;
      if (k.pack) for (const o of this.list) if (o.kind === m.kind && o !== m && o.pos.distanceTo(m.pos) < 20 && !o.tame) o.angry = 30;
    }
    if (m.tame && opt.byPlayer) m.angry = 0;
    if (fxL(m, 'infest') && Math.random() < 0.1) this.spawn('silverfish', m.pos.x, m.pos.y, m.pos.z);
    G.sfx.play(k.sound);
    if (m.hp <= 0) { this.kill(m); return; }
    if (k.tele && Math.random() < 0.6) this.teleport(m, m.pos, 12);
  }

  kill(m) {
    if (m.dead) return;
    m.dead = true;
    const I = G.items, k = m.k;
    const lootB = (m.loot || 0) + fxL(G.player, 'luck');
    const at = (key, n) => { n += lootB ? Math.floor(Math.random() * (lootB + 1)) : 0; if (n > 0 && ITEMS[key]) I.drop(m.pos.x, m.pos.y + 0.5, m.pos.z, { k: key, n }); };
    if (m.kind === 'fluff') { at('fluff_' + (m.color || 'white'), R(1, 2)); at('raw_meat', R(0, 1)); }
    if (!m.baby) for (const [key, a, b, ch] of k.drops || []) if (ch === undefined || Math.random() < ch) at(key, R(a, b));
    const xp = k.boss ? (m.kind === 'dragon' ? 500 : 60) : k.hostile ? 5 + (m.size || 1) : k.neutral ? 3 : 1 + (Math.random() * 2 | 0);
    if (!m.baby) I.orb(m.pos.x, m.pos.y + 0.5, m.pos.z, xp);
    G.ui.particles(m.pos.x, m.pos.y + 0.5, m.pos.z, BLOCKS[BY_KEY.fluff_white.id]);
    // слизни делятся на маленьких
    if (k.split && m.size > 1) for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) this.spawn(m.kind, m.pos.x + (Math.random() - 0.5), m.pos.y + 0.3, m.pos.z + (Math.random() - 0.5), { size: m.size / 2 });
    // тайные эффекты
    if (fxL(m, 'ooze')) for (let i = 0; i < 2; i++) this.spawn('slime', m.pos.x, m.pos.y + 0.3, m.pos.z, { size: 2 });
    if (fxL(m, 'weave')) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1]]) { const x = Math.floor(m.pos.x) + dx, z = Math.floor(m.pos.z) + dz, y = Math.floor(m.pos.y); if (G.world.get(x, y, z) === 0) G.world.set(x, y, z, BY_KEY.cobweb.id); }
    if (fxL(m, 'wind')) G.tnt.explode(m.pos.x, m.pos.y + 0.5, m.pos.z, 2, { noBlocks: true, dmg: 0 });
    if (m.kind === 'dragon' && G.ender) G.ender.dragonDead(m);
    if (m.kind === 'visor') { G.ui.toast('Визор побеждён! Он оставил Звезду Пекла', 4000); G.sfx.play('level'); }
    if (G.ender && G.ender.onKill) G.ender.onKill(m);
    this.remove(m);
  }
  remove(m) { m.dead = true; this.scene.remove(m.mesh); const i = this.list.indexOf(m); if (i >= 0) this.list.splice(i, 1); if (this.boss === m) { this.boss = null; G.ui.bossBar(null); } }

  // правая кнопка по существу
  use(m, it, p) {
    const k = m.k;
    if (m.kind === 'fluff' && it && it.dye) {
      m.color = it.dye; this.rebuild(m); p.useHeld(); G.sfx.play('fluff'); return true;
    }
    if (m.kind === 'villager' || k.trades) {
      // тайный обмен: житель за изумруд дарит случайную вещь
      if (it && it.key === 'emerald') {
        const GIFTS = [['diamond', 1], ['golden_apple', 1], ['iron', 6], ['bread', 6], ['portal_key', 1], ['leather_chest', 1], ['dye_pink', 4], ['torch', 16], ['cooked_meat', 6], ['ender_pearl', 2], ['glass_bottle', 4], ['carrot', 6], ['potion_heal', 1], ['book', 3]];
        const [key, n] = GIFTS[Math.random() * GIFTS.length | 0];
        p.useHeld(); G.items.drop(m.pos.x, m.pos.y + 1.2, m.pos.z, { k: key, n });
        G.ui.toast(`${k.name}: «Спасибо! Держи — ${ITEMS[key].name}»`);
        G.sfx.play('level');
      } else G.ui.toast(`${k.name}: «Принеси изумруд — дам подарок!»`);
      return true;
    }
    // Хрякин меняется: дай ему золото
    if (k.barter && it && it.key === 'gold') {
      p.useHeld(); G.sfx.play('pig');
      G.ui.toast('Хрякин рассматривает золото…', 1500);
      setTimeout(() => {
        if (m.dead) return;
        const [key, a, b] = BARTER[Math.random() * BARTER.length | 0];
        if (ITEMS[key]) G.items.drop(m.pos.x, m.pos.y + 1.2, m.pos.z, { k: key, n: R(a, b) });
      }, 1800);
      return true;
    }
    // приручить: волку — кость, котику — рыбу
    if (k.tameWith && it && it.key === k.tameWith && !m.tame) {
      p.useHeld();
      if (Math.random() < 0.4) { m.tame = true; m.angry = 0; this.rebuild(m); G.ui.toast(`${k.name} теперь твой друг! Он будет ходить за тобой`, 3000); G.sfx.play('level'); }
      else { G.ui.particles(m.pos.x, m.pos.y + 1, m.pos.z, BLOCKS[BY_KEY.cobweb.id]); G.ui.toast('Не получилось — попробуй ещё раз', 1200); }
      return true;
    }
    const food = k.breed;
    if (food && it && (it.key === food || ((m.kind === 'cow' || m.kind === 'fluff' || m.kind === 'chicken' || m.kind === 'goat') && (it.key === 'wheat' || it.key === 'seeds')))) {
      // накормить — рядом появится малыш
      p.useHeld(); G.sfx.play(k.sound);
      this.spawn(m.kind, m.pos.x + 0.5, m.pos.y + 0.2, m.pos.z, { color: m.color, baby: 1 });
      return true;
    }
    return false;
  }

  // удар существа по игроку или по другому существу
  strike(m, tgt, mob) {
    const k = m.k, p = G.player;
    const dmg = (k.dmg || 1) * (m.size || 1) ** 0.6 * (1 + fxL(m, 'strength') * 0.5);
    const dx = tgt.x - m.pos.x, dz = tgt.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
    if (mob) { this.hit(mob, dmg, new THREE.Vector3(dx / d, 0, dz / d), { byPlayer: false }); return; }
    p.damage(dmg * diff().mob, 'mob');
    if (k.hitFx) addFx(p, ...k.hitFx);
    const th = armorMax(p, 'thorns');
    if (th && Math.random() < 0.15 * th) { this.hit(m, 1 + Math.floor(Math.random() * 4), null, { byPlayer: true }); }
    const res = 1 - Math.min(0.9, 0.3 * lvl(p.armor[1], 'steady'));
    p.vel.x += dx / d * 6 * res * (k.ram ? 2 : 1); p.vel.z += dz / d * 6 * res * (k.ram ? 2 : 1); p.vel.y = 4 * res;
    G.sfx.play(k.sound);
  }

  update(dt) {
    const p = G.player, w = G.world;
    const tday = ((G.time / DAY_LEN) % 1 + 1) % 1;
    const night = G.dim === 'overworld' && (tday > 0.53 && tday < 0.97);
    const day = G.dim === 'overworld' && !night;
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1; this.trySpawn(night); }
    this.creakT -= dt;
    if (this.creakT <= 0) { this.creakT = 4; this.creakingTick(night); }
    this.lookT -= dt;
    const lookNow = this.lookT <= 0;
    if (lookNow) this.lookT = 0.2;
    const eye = p.eyePos(), look = p.lookDir();
    const pOk = !p.dead && !p.creative && !p.spectator;
    const invis = fxL(p, 'invis') > 0;
    let boss = null, bossD = 1e9;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      if (!m || m.dead) continue;
      const k = m.k;
      const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dy = p.pos.y - m.pos.y;
      const dist = Math.hypot(dx, dz);
      if (!k.dragon && ((dist > (k.boss ? 200 : 90) && !m.tame) || !w.loaded(m.pos.x, m.pos.z))) {
        if (m.tame && w.loaded(p.pos.x, p.pos.z)) { m.pos.set(p.pos.x + 1, p.pos.y, p.pos.z + 1); m.vel.set(0, 0, 0); } else { this.remove(m); continue; }
      }
      if (k.boss && dist < bossD) { boss = m; bossD = dist; }
      m.t += dt; m.hurt = Math.max(0, m.hurt - dt);
      // эффекты (яд, иссушение, восстановление)
      if (m.fx) tickFx(m, dt, { heal: (n) => { m.hp = Math.min(m.maxHp, m.hp + n); }, hurt: (n) => { m.hp -= n; if (m.hp <= 0) this.kill(m); }, hp: () => m.hp });
      if (m.dead) continue;
      // горит
      if (m.burn > 0 && !k.fireproof) {
        m.burn -= dt; m.burnT = (m.burnT || 0) + dt;
        if (m.burnT > 1) { m.burnT = 0; m.hp -= 1; if (Math.random() < 0.5) G.ui.particles(m.pos.x, m.pos.y + m.h, m.pos.z, BLOCKS[BY_KEY.lava.id]); if (m.hp <= 0) { this.kill(m); continue; } }
      }
      m.cool = Math.max(0, m.cool - dt); m.rcool = Math.max(0, m.rcool - dt); m.panic = Math.max(0, m.panic - dt); m.angry = Math.max(0, m.angry - dt);
      if (m.baby && (m.baby += dt) > 120) { m.baby = 0; m.mesh.scale.setScalar(1); }
      // Визор набирает силу, потом взрывается
      if (m.charge > 0) {
        m.charge -= dt; m.hp = m.maxHp * (1 - m.charge / 6);
        m.mesh.position.copy(m.pos); m.mesh.rotation.y += dt * 2;
        if (m.charge <= 0) { m.hp = m.maxHp; G.tnt.explode(m.pos.x, m.pos.y + 1.5, m.pos.z, 5, { dmg: 0.6 }); G.ui.toast('Визор проснулся!', 2500); }
        continue;
      }
      // солнце жжёт
      if (k.burn && day) {
        m.skyT = (m.skyT || 0) - dt;
        if (m.skyT <= 0) { m.skyT = 1; if (!m.inWater && skyOpen(w, m)) m.burn = Math.max(m.burn || 0, 3); }
      }
      if (m.kind === 'shadow' && day && m.pos.y > SEA - 4 && w.get(Math.floor(m.pos.x), Math.floor(m.pos.y + 1.5), Math.floor(m.pos.z)) === 0) { m.hp -= dt * 4; if (m.hp <= 0) { this.remove(m); continue; } }
      if (k.creaking && (day || G.dim !== 'overworld' || (m.heart && (w.get(m.heart.x, m.heart.y, m.heart.z) & 4095) !== BY_KEY.creaking_heart.id))) { G.ui.particles(m.pos.x, m.pos.y + 1, m.pos.z, BLOCKS[BY_KEY.resin_block.id]); this.remove(m); continue; }
      // смотрит ли игрок на существо
      if (lookNow && pOk) {
        V.set(m.pos.x - eye.x, m.pos.y + m.h * 0.85 - eye.y, m.pos.z - eye.z);
        const L = V.length();
        const dot = V.dot(look) / (L || 1);
        m.seen = dot > 0.55 && L < 40;
        if (k.stare && !m.angry && dot > 0.985 && L < 40 && !w.raycast(eye, V.clone().normalize(), L - 0.5)) { m.angry = 30; G.sfx.play('lanky'); this.teleport(m, p.pos, 5); }
      }
      if (k.dragon) { this.dragonAI(m, dt, p, pOk); continue; }

      // ---------- цель ----------
      let goal = null, prey = null, chase = false;
      const under = m.pos.y < SEA - 8;
      const angryNow = (k.hostile && !(k.nightOnly && day && !under && !m.angry)) || ((k.neutral) && m.angry > 0);
      const reach = k.far ? 44 : k.boss ? 60 : k.ranged ? k.ranged[2] + 6 : 16;
      if (angryNow && !m.tame && pOk && dist < (invis ? 4 : reach) && Math.abs(dy) < (k.fly ? 40 : 10)) { goal = p.pos; chase = true; }
      if ((k.guard || m.tame) && !chase) {
        m.huntT = (m.huntT || 0) - dt;
        if (m.huntT <= 0) {
          m.huntT = 1; m.prey = null;
          let bd = 14;
          for (const o of this.list) if (o.k.hostile && !o.dead && !o.k.boss && o !== m) { const d = o.pos.distanceTo(m.pos); if (d < bd) { bd = d; m.prey = o; } }
        }
        if (m.prey && !m.prey.dead) { prey = m.prey; goal = prey.pos; } else m.prey = null;
      }
      let follow = false;
      if (m.tame && !goal && dist > 4) { goal = p.pos; follow = true; if (dist > 24) { m.pos.set(p.pos.x + 1, p.pos.y + 0.5, p.pos.z); m.vel.set(0, 0, 0); } }
      // Шипун боится котиков
      let flee = null;
      if (k.explode) for (const o of this.list) if (o.k.scaresCreeper && o.pos.distanceTo(m.pos) < 8) { flee = o.pos; break; }

      let tx = 0, tz = 0, spd = k.speed * (1 + fxL(m, 'speed') * 0.2) * (1 - Math.min(0.9, fxL(m, 'slow') * 0.15));
      const frozen = (k.creaking && m.seen) || k.still;
      if (flee) {
        const fx = m.pos.x - flee.x, fz = m.pos.z - flee.z, fd = Math.hypot(fx, fz) || 1;
        tx = fx / fd; tz = fz / fd; spd *= 1.6; m.fuse = 0;
      } else if (goal && !frozen) {
        const gx = goal.x - m.pos.x, gz = goal.z - m.pos.z, gd = Math.hypot(gx, gz) || 1;
        tx = gx / gd; tz = gz / gd;
        if (k.ranged && !k.dmg && !prey) {
          const rr = k.ranged[2];
          if (gd < rr * 0.35) { tx = -tx; tz = -tz; } else if (gd < rr * 0.75) { const s = Math.sin(m.t * 0.7) > 0 ? 1 : -1; const ox = tx; tx = -tz * s * 0.5; tz = ox * s * 0.5; }
        }
        if (k.fly && k.ranged && !k.dmg && gd < (k.far ? 14 : 8)) { tx *= -0.3; tz *= -0.3; }
        if (follow && gd < 3) { tx = tz = 0; }
        if (m.kind === 'creeper' && gd < 2.2) { tx = tz = 0; }
      } else if (!frozen) {
        m.think -= dt;
        if (m.think <= 0) {
          m.think = 2 + Math.random() * 5;
          m.dir = Math.random() < 0.55 ? Math.random() * Math.PI * 2 : null;
          if (k.fly || k.swim) m.vy = (Math.random() - 0.5) * 1.4;
          if (Math.random() < 0.15) G.sfx.play(k.sound);
        }
        if (m.panic > 0 && !k.hostile) { if (!m.dir || Math.random() < dt) m.dir = Math.atan2(-dx, -dz) + (Math.random() - 0.5); spd *= 2.2; }
        if (m.dir !== null) { tx = Math.sin(m.dir); tz = Math.cos(m.dir); }
      }
      // не прыгать с обрыва и в воду (для мирных)
      if (!k.hostile && !k.fly && !k.swim && (tx || tz) && !follow) {
        const ax = Math.floor(m.pos.x + tx * 0.8), az = Math.floor(m.pos.z + tz * 0.8);
        let drop = 0;
        while (drop < 4 && !BLOCKS[w.get(ax, Math.floor(m.pos.y) - 1 - drop, az)].solid) drop++;
        const wet = !k.swimOk && (BLOCKS[w.get(ax, Math.floor(m.pos.y), az)].liquid || BLOCKS[w.get(ax, Math.floor(m.pos.y) - 1, az)].liquid);
        if ((drop >= 3 && !k.lavaWalk) || (wet && m.panic <= 0)) { tx = tz = 0; m.dir = null; }
      }
      // прыгуны двигаются только в прыжке
      if (k.hop && m.onGround && (tx || tz)) {
        m.hopT = (m.hopT || 0) - dt;
        if (m.hopT <= 0) { m.hopT = 0.5 + Math.random() * 0.8; m.vel.y = 6 + (m.size || 1) * 0.6; } else { tx = tz = 0; }
      }
      // ---------- удары ----------
      if (goal && !frozen && !flee) {
        const tgt = prey ? prey.pos : p.pos;
        const tdx = tgt.x - m.pos.x, tdz = tgt.z - m.pos.z, td = Math.hypot(tdx, tdz), tdy = tgt.y - m.pos.y;
        if (k.dmg && !follow && td < m.hw + (prey ? prey.hw : 0.3) + 0.7 && Math.abs(tdy) < Math.max(1.8, m.h) && m.cool <= 0) { m.cool = 1.1; this.strike(m, tgt, prey); }
        if (k.ranged && !follow && m.rcool <= 0 && td < k.ranged[2] && (td > 2.5 || !k.dmg)) {
          m.rcool = k.ranged[1] * (0.8 + Math.random() * 0.4);
          const from = new THREE.Vector3(m.pos.x, m.pos.y + m.h * 0.75, m.pos.z);
          const to = new THREE.Vector3(tgt.x, tgt.y + (prey ? prey.h : p.h) * 0.6, tgt.z);
          if (G.shots) G.shots.fire(k.ranged[0], from, to, m);
          if (m.kind === 'visor' && m.hp < m.maxHp / 2 && G.shots) for (const s of [-1, 1]) G.shots.fire('skull', from.clone().add(new THREE.Vector3(s, 0, 0)), to, m);
        }
        if (k.explode && !prey) {
          if (td < 3 && Math.abs(tdy) < 3) { if (!m.fuse) G.sfx.play('fuse'); m.fuse = (m.fuse || 0) + dt; } else m.fuse = Math.max(0, (m.fuse || 0) - dt);
          if (m.fuse > 1.5) { this.remove(m); G.tnt.explode(m.pos.x, m.pos.y + 0.6, m.pos.z, k.explode, { dmg: 0.9 }); continue; }
        }
      } else if (k.explode) m.fuse = Math.max(0, (m.fuse || 0) - dt);
      if (k.touchFx && pOk && dist < m.hw + 0.6 && Math.abs(dy) < 1.2 && m.cool <= 0) { m.cool = 1.5; addFx(p, ...k.touchFx); p.damage(1, 'mob'); }

      // ---------- движение ----------
      const kk = 1 - Math.exp(-dt * (k.fly || k.swim ? 3 : 8));
      m.vel.x += (tx * spd - m.vel.x) * kk;
      m.vel.z += (tz * spd - m.vel.z) * kk;
      const touch = touching(w, m);
      m.inWater = touch.water;
      if (k.fly) {
        let ty;
        if (goal && !follow) {
          const want = k.far ? 8 : m.kind === 'visor' ? 4 : k.swoop ? ((m.t % 8) < 2.5 ? 0.5 : 10) : 1;
          ty = goal.y + want - m.pos.y;
        } else {
          const g = groundBelow(w, m, 10);
          ty = g > (k.small ? 4 : 7) ? -1 : g < 2 ? 1.2 : (m.vy || 0);
          if (m.pos.y > H - 6) ty = -1;
        }
        const ly = fxL(m, 'levitate');
        m.vel.y += (Math.max(-3, Math.min(3, ty * 2)) + ly - m.vel.y) * kk;
      } else if (k.swim && touch.water) {
        let vy = goal ? Math.max(-2, Math.min(2, (goal.y - m.pos.y))) : (m.vy || 0);
        if (BLOCKS[w.get(Math.floor(m.pos.x), Math.floor(m.pos.y + m.h + 0.2), Math.floor(m.pos.z))].id === 0 && vy > 0) vy = -0.4;
        m.vel.y += (vy - m.vel.y) * kk;
        // не выплывать из воды
        const ax = Math.floor(m.pos.x + tx * 0.9), az = Math.floor(m.pos.z + tz * 0.9);
        if (!BLOCKS[w.get(ax, Math.floor(m.pos.y + 0.2), az)].liquid && !goal) { m.dir = m.dir !== null ? m.dir + Math.PI : null; m.vel.x *= -0.5; m.vel.z *= -0.5; }
        m.dry = 0;
      } else if (touch.water && !k.swim) {
        m.vel.y = Math.min(m.vel.y + 22 * dt, 2.2);
      } else if (touch.lava && k.lavaWalk) {
        m.vel.y = Math.min(m.vel.y + 30 * dt, 2);
      } else {
        m.vel.y -= 28 * dt;
        if (m.kind === 'shadow' && m.onGround && (tx || tz) && Math.random() < dt * 3) m.vel.y = 7;
        if (fxL(m, 'levitate')) m.vel.y = 1 + fxL(m, 'levitate');
        if (k.swim) { m.dry = (m.dry || 0) + dt; if (m.onGround && Math.random() < dt * 2) m.vel.y = 4; if (k.fish && m.dry > 8) { m.dry = 7; m.hp -= 1; if (m.hp <= 0) { this.kill(m); continue; } } }
      }
      if (!k.still) move(w, m, dt, { step: 0.6 });
      if (m.hitWall && (tx || tz)) {
        if (k.climb) m.vel.y = 3;
        else if (m.onGround && !k.hop) m.vel.y = 8.2;
      }
      if (touch.lava && !k.fireproof) { m.hp -= dt * 8; if (m.hp <= 0) { this.kill(m); continue; } }
      // ---------- поворот и анимация ----------
      const faceTo = (goal && !frozen && (k.ranged || k.still || chase)) ? goal : null;
      if (faceTo) {
        const want = Math.atan2(-(faceTo.x - m.pos.x), -(faceTo.z - m.pos.z));
        let d = want - m.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        m.yaw += d * Math.min(1, dt * 6);
      } else if (Math.abs(m.vel.x) + Math.abs(m.vel.z) > 0.1 && !frozen) {
        const want = Math.atan2(-m.vel.x, -m.vel.z);
        let d = want - m.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        m.yaw += d * Math.min(1, dt * 8);
      }
      if (!frozen) m.walk += dt * Math.hypot(m.vel.x, m.vel.z) * 3;
      this.animate(m, dt);
    }
    if (boss !== this.boss) this.boss = boss;
    if (G.ui.bossBar) G.ui.bossBar(boss && bossD < 120 ? boss : null);
  }

  animate(m) {
    m.mesh.position.copy(m.pos);
    m.mesh.rotation.y = m.yaw;
    const legs = m.mesh.userData.legs;
    legs.forEach((l, i) => { l.rotation.x = Math.sin(m.walk + (i % 2 ? Math.PI : 0)) * 0.6; });
    for (const a of m.mesh.userData.anim) {
      if (a.mode === 'spin') { a.o.rotation[a.ax] = m.t * a.f; continue; }
      const v = a.base + (a.sign || 1) * Math.sin((a.mode === 'walk' ? m.walk : m.t) * a.f + a.ph) * a.amp;
      if (a.ax === 'py') a.o.position.y = v; else a.o.rotation[a.ax] = v;
    }
    if (m.squash) m.squash.scale.y = 1 + Math.sin(m.t * 8) * 0.08 * (m.onGround ? 1 : 0);
    if (m.swell) m.swell.scale.setScalar(1 + Math.min(1.5, m.fuse || 0) * 0.15 + (m.fuse ? Math.sin(m.t * 30) * 0.03 : 0));
    if (m.mesh.userData.head && m.k.body && G.player && !m.k.dragon) {
      const hd = m.mesh.userData.head;
      if (m.seen !== undefined) hd.rotation.x = -Math.max(-0.5, Math.min(0.5, (G.player.pos.y - m.pos.y) * 0.08));
    }
    m.mesh.visible = !(fxL(m, 'invis') > 0);
    if (m.hurt > 0) m.mesh.position.y += Math.sin(m.hurt * 40) * 0.03;
  }

  // Дракон Эндермира: кружит над островом, иногда пикирует на игрока и плюётся огнём
  dragonAI(m, dt, p, pOk) {
    const c = m.center || (m.center = { x: 0, y: 72, z: 0 });
    m.st = m.st || 'circle'; m.stT = (m.stT || 0) + dt;
    let target;
    if (m.st === 'circle') {
      m.ang = (m.ang || 0) + dt * 0.28;
      target = new THREE.Vector3(c.x + Math.cos(m.ang) * 34, c.y + Math.sin(m.ang * 1.7) * 6, c.z + Math.sin(m.ang) * 34);
      if (pOk && m.stT > 11 && p.pos.distanceTo(m.pos) < 90) { m.st = 'dive'; m.stT = 0; G.sfx.play('roar'); }
      if (pOk && m.rcool <= 0 && p.pos.distanceTo(m.pos) < 60 && G.shots) { m.rcool = 5 + Math.random() * 3; G.shots.fire('dragon_fire', m.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), p.pos.clone().add(new THREE.Vector3(0, 1, 0)), m); }
    } else {
      target = p.pos.clone().add(new THREE.Vector3(0, 1, 0));
      if (m.stT > 6 || !pOk || m.pos.distanceTo(target) < 2.5) { m.st = 'circle'; m.stT = 0; }
    }
    const v = target.sub(m.pos);
    const d = v.length() || 1;
    const sp = m.st === 'dive' ? 13 : 9;
    const kk = 1 - Math.exp(-dt * 1.5);
    m.vel.x += (v.x / d * sp - m.vel.x) * kk; m.vel.y += (v.y / d * sp - m.vel.y) * kk; m.vel.z += (v.z / d * sp - m.vel.z) * kk;
    m.pos.addScaledVector(m.vel, dt);
    if (pOk && p.pos.distanceTo(m.pos) < 3.2 && m.cool <= 0) { m.cool = 1.5; this.strike(m, p.pos, null); p.vel.y = 9; }
    // кристаллы на столбах лечат дракона
    m.healT = (m.healT || 0) - dt;
    if (m.healT <= 0) {
      m.healT = 1;
      const n = G.ender ? G.ender.crystalsLeft() : 0;
      if (n && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + n * 0.25);
    }
    m.yaw = Math.atan2(-m.vel.x, -m.vel.z);
    m.mesh.rotation.x = Math.max(-0.5, Math.min(0.5, -m.vel.y * 0.04));
    this.animate(m, dt);
  }

  // появление существ вокруг игрока (таблица sp в mobdata.js)
  pick(where, biome) {
    const c = [];
    let sum = 0;
    for (const [kind, k] of Object.entries(MOBS)) for (const r of k.sp || []) if (r[0] === where && (!r[2] || r[2].includes(biome))) { c.push([kind, r]); sum += r[1]; }
    let x = Math.random() * sum;
    for (const e of c) { x -= e[1][1]; if (x <= 0) return e; }
    return null;
  }
  group(kind, r, x, y, z) {
    const n = R(r[3] || 1, r[4] || 1);
    for (let i = 0; i < n; i++) {
      const extra = kind === 'fluff' && Math.random() < 0.15 ? { color: COLORS[Math.random() * 16 | 0][0] } : kind === 'villager' ? { look: Math.random() * 4 | 0 } : {};
      this.spawn(kind, x + 0.5 + (i % 2) * 0.7, y, z + 0.5 + (i >> 1) * 0.7, extra);
    }
  }
  trySpawn(night) {
    const p = G.player, w = G.world;
    if (!p || p.dead || !w) return;
    const near = this.list.filter((m) => m.pos.distanceTo(p.pos) < 70);
    let passive = 0, hostile = 0, water = 0;
    for (const m of near) { if (m.k.swim) water++; else if (m.k.hostile) hostile++; else passive++; }
    const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 26;
    const x = Math.floor(p.pos.x + Math.cos(a) * r), z = Math.floor(p.pos.z + Math.sin(a) * r);
    if (G.dim === 'overworld') {
      // постройки вокруг игрока: жители в деревне, курицы в рабочих шахтах, Страж в Тёмном городе и шахтах Стража
      const here = G.structureAt(Math.floor(p.pos.x), Math.floor(p.pos.z), Math.floor(p.pos.y));
      if (here && Math.random() < 0.6 && this.spawnIn(here, near, night)) return;
    }
    if (!w.loaded(x, z)) return;
    const air = (yy) => !BLOCKS[w.get(x, yy, z)].solid && !BLOCKS[w.get(x, yy + 1, z)].solid && !BLOCKS[w.get(x, yy, z)].liquid && BLOCKS[w.get(x, yy - 1, z)].solid;
    if (G.dim === 'hell') {
      if (passive < 4 && Math.random() < 0.12) { for (let y = 40; y > 20; y--) if (BLOCKS[w.get(x, y - 1, z)].lava && w.get(x, y, z) === 0) { this.group('strider', [0, 0, 0, 1, 2], x, y, z); break; } }
      if (hostile < 8 && Math.random() < 0.5) {
        const e = this.pick('hell');
        if (!e) return;
        const startY = Math.floor(p.pos.y) + 10;
        for (let y = startY; y > 5; y--) if (air(y) && (!MOBS[e[0]].fly || true)) { this.group(e[0], e[1], x, y + (MOBS[e[0]].fly ? 3 : 0), z); break; }
      }
      return;
    }
    if (G.dim === 'end') {
      if (hostile < 8 && Math.random() < 0.5) {
        const e = this.pick('end');
        if (!e) return;
        let y = H - 1; while (y > 1 && !BLOCKS[w.get(x, y, z)].solid) y--;
        if (y > 5 && air(y + 1)) this.group(e[0], e[1], x, y + 1, z);
      }
      return;
    }
    const biome = w.gen.column(x, z).biome;
    let y = H - 1;
    while (y > 1 && w.get(x, y, z) === 0) y--;
    const topB = BLOCKS[w.get(x, y, z)];
    // вода: кальмары, рыбы, дельфины, утопленники
    if (topB.liquid && !topB.lava) {
      if (water < 10 && Math.random() < 0.45) {
        const e = this.pick('water', biome);
        if (!e || (e[0] === 'drowned' && !night && Math.random() < 0.7)) return;
        let dy = 1; while (dy < 8 && BLOCKS[w.get(x, y - dy - 1, z)].liquid) dy++;
        this.group(e[0], e[1], x, y - Math.floor(Math.random() * dy), z);
      }
      return;
    }
    while (y > 1 && !BLOCKS[w.get(x, y, z)].solid) y--;
    const ground = BLOCKS[w.get(x, y, z)];
    y++;
    if (!night && passive < 14 && ['grass', 'grass_snow', 'sand', 'snow', 'podzol', 'pale_moss_block', 'mud', 'coarse_dirt', 'red_sand', 'stone'].includes(ground.key) && Math.random() < 0.6) {
      const e = this.pick('day', biome);
      if (e) { this.group(e[0], e[1], x, y, z); return; }
    }
    if (night && hostile < 9 && ground.solid && Math.random() < 0.7) {
      const e = this.pick('night', biome);
      if (e) { this.group(e[0], e[1], x, y, z); return; }
    }
    if (night && hostile < 10 && p.pos.y > SEA - 2 && Math.random() < 0.04) {
      const e = this.pick('sky', biome);
      if (e) { this.group(e[0], e[1], x, Math.min(H - 4, y + 18), z); return; }
    }
    // в пещерах темно — там бродят монстры и летают мыши
    if (p.pos.y < SEA - 5 && Math.random() < 0.45) {
      const uy = Math.floor(p.pos.y) + Math.floor((Math.random() - 0.5) * 16);
      if (BLOCKS[w.get(x, uy, z)].liquid && !BLOCKS[w.get(x, uy, z)].lava && water < 6) {
        const e = this.pick('uwater', biome);
        if (e) this.group(e[0], e[1], x, uy, z);
        return;
      }
      if (!air(uy)) return;
      const e = this.pick('cave', biome);
      if (!e) return;
      if (MOBS[e[0]].hostile ? hostile < 7 : passive < 10) this.group(e[0], e[1], x, uy, z);
    }
  }

  spawnIn(s, near, night) {
    const w = G.world, p = G.player;
    const sp = w.gen.randomSpot(s);
    if (!sp || !w.loaded(sp.x, sp.z)) return false;
    if (Math.hypot(sp.x + 0.5 - p.pos.x, sp.z + 0.5 - p.pos.z) < 7) return false;
    let y = sp.y;
    const free = (yy) => !BLOCKS[w.get(sp.x, yy, sp.z)].solid && !BLOCKS[w.get(sp.x, yy + 1, sp.z)].solid && BLOCKS[w.get(sp.x, yy - 1, sp.z)].solid;
    if (y === null) { y = H - 1; while (y > 1 && !BLOCKS[w.get(sp.x, y, sp.z)].solid) y--; y++; }
    else { let k = 0; while (k < 4 && !free(y)) { y++; k++; } if (!free(y)) return false; }
    const count = (kind) => near.filter((m) => m.kind === kind).length;
    const hostile = near.filter((m) => m.k.hostile).length;
    const at = (kind, extra) => { this.spawn(kind, sp.x + 0.5, y, sp.z + 0.5, extra); return true; };
    if (s.kind === 'village') {
      if (count('iron_golem') < 1 && Math.random() < 0.25) return at('iron_golem');
      if (count('cat') < 2 && Math.random() < 0.15) return at('cat');
      return count('villager') < 5 ? at('villager', { look: Math.random() * 4 | 0 }) : (night && hostile < 5 ? at(Math.random() < 0.5 ? 'zombie' : 'shadow') : false);
    }
    if (s.kind === 'city') return count('guardian') < 1 ? at('guardian') : (hostile < 6 ? at(Math.random() < 0.5 ? 'skeleton' : 'shadow') : false);
    if (s.kind === 'stronghold') return hostile < 7 ? at(['silverfish', 'silverfish', 'zombie', 'skeleton', 'spider'][Math.random() * 5 | 0]) : false;
    if (s.active) return count('chicken') < 8 ? at('chicken') : false;
    if (s.type.includes('deep') && count('guardian') < 1 && Math.random() < 0.3) return at('guardian');
    return hostile < 6 ? at(Math.random() < 0.45 ? 'cave_spider' : Math.random() < 0.5 ? 'zombie' : 'shadow') : false;
  }

  // Скрипень появляется ночью у своего сердца в Седом лесу
  creakingTick(night) {
    const p = G.player, w = G.world;
    if (!night || !p || p.dead || !w || G.dim !== 'overworld' || !BY_KEY.creaking_heart) return;
    if (w.gen.column(Math.floor(p.pos.x), Math.floor(p.pos.z)).biome !== 'pale') return;
    const id = BY_KEY.creaking_heart.id;
    const px = Math.floor(p.pos.x), py = Math.floor(p.pos.y), pz = Math.floor(p.pos.z);
    for (let dy = -6; dy <= 14; dy++) for (let dz = -20; dz <= 20; dz++) for (let dx = -20; dx <= 20; dx++) {
      if ((w.get(px + dx, py + dy, pz + dz) & 4095) !== id) continue;
      const hx = px + dx, hy = py + dy, hz = pz + dz;
      if (this.list.some((m) => m.heart && m.heart.x === hx && m.heart.y === hy && m.heart.z === hz)) continue;
      for (let i = 0; i < 12; i++) {
        const sx = hx + R(-6, 6), sz = hz + R(-6, 6);
        let sy = hy + 8; while (sy > hy - 10 && !BLOCKS[w.get(sx, sy - 1, sz)].solid) sy--;
        if (!BLOCKS[w.get(sx, sy, sz)].solid && !BLOCKS[w.get(sx, sy + 1, sz)].solid && !BLOCKS[w.get(sx, sy + 2, sz)].solid) { this.spawn('creaking', sx + 0.5, sy, sz + 0.5, { heart: { x: hx, y: hy, z: hz } }); break; }
      }
      return;
    }
  }
}
