// Животные и монстры Кубокрафта (все свои): Пушок, Бурёнка, Курица, Житель, Тенёк, Огнёвка, Страж глубин.
// Здесь же — фигурка игрока (для друга и вида со стороны).
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.2.2';
import { BLOCKS, BY_KEY, ITEMS, COLORS } from './blocks.js?v=0.2.2';
import { move, touching } from './physics.js?v=0.2.2';
import { SEA, H } from './worldgen.js?v=0.2.2';
import { lvl, armorMax } from './enchant.js?v=0.2.2';
import { diff } from './player.js?v=0.2.2';

const matCache = new Map();
function mat(color, emissive) {
  const k = color + '|' + (emissive || '');
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, emissive: emissive || 0x000000 }));
  return matCache.get(k);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, emissive) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, emissive));
  m.position.set(x, y, z);
  return m;
}
function pivot(child, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); g.add(child); return g; }

// ---------- виды ----------
export const KINDS = {
  fluff: { name: 'Пушок', hp: 8, speed: 1.3, hw: 0.4, h: 0.9, passive: true, sound: 'fluff' },
  cow: { name: 'Бурёнка', hp: 10, speed: 1.1, hw: 0.45, h: 1.3, passive: true, sound: 'cow' },
  chicken: { name: 'Курица', hp: 4, speed: 1.2, hw: 0.2, h: 0.7, passive: true, sound: 'chicken' },
  villager: { name: 'Житель', hp: 20, speed: 0.9, hw: 0.3, h: 1.9, passive: true, sound: 'fluff' },
  shadow: { name: 'Тенёк', hp: 12, speed: 3.2, hw: 0.4, h: 0.9, hostile: true, dmg: 3, sound: 'shadow' },
  firefly: { name: 'Огнёвка', hp: 10, speed: 2.4, hw: 0.35, h: 0.8, hostile: true, dmg: 4, fly: true, sound: 'fire' },
  guardian: { name: 'Страж глубин', hp: 80, speed: 2.0, hw: 0.45, h: 2.6, hostile: true, dmg: 9, sound: 'guardian', boss: true },
};

function buildModel(kind, m) {
  const g = new THREE.Group();
  const legs = [];
  const leg = (x, z, h, c, w = 0.16) => { const l = pivot(box(w, h, w, c, 0, -h / 2, 0), x, h, z); g.add(l); legs.push(l); };
  if (kind === 'fluff') {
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
    g.add(box(0.6, 0.6, 0.6, 0xff7a1a, 0, 0.45, 0, 0xc04000));
    g.add(box(0.4, 0.4, 0.4, 0xffd04a, 0, 0.85, 0, 0xffa000));
    g.add(box(0.1, 0.1, 0.04, 0x2a0a00, -0.13, 0.5, -0.31), box(0.1, 0.1, 0.04, 0x2a0a00, 0.13, 0.5, -0.31));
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

// ---------- все существа ----------
export class Mobs {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.spawnT = 0;
  }
  clear() { for (const m of this.list) this.scene.remove(m.mesh); this.list = []; }

  spawn(kind, x, y, z, extra = {}) {
    const k = KINDS[kind];
    const m = { kind, k, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), hw: k.hw, h: k.h, eye: k.h * 0.8, hp: k.hp, yaw: Math.random() * 6.28, onGround: false, t: 0, think: 0, dir: null, hurt: 0, cool: 0, walk: 0, panic: 0, ...extra };
    m.mesh = buildModel(kind, m);
    m.mesh.position.copy(m.pos);
    this.scene.add(m.mesh);
    this.list.push(m);
    return m;
  }

  rebuild(m) {
    this.scene.remove(m.mesh);
    m.mesh = buildModel(m.kind, m);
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
  at(p, r) {
    for (const m of this.list) if (Math.abs(p.x - m.pos.x) < m.hw + r && Math.abs(p.z - m.pos.z) < m.hw + r && p.y > m.pos.y - r && p.y < m.pos.y + m.h + r) return m;
    return null;
  }
  blocking(x, y, z) {
    return this.list.some((m) => m.pos.x + m.hw > x && m.pos.x - m.hw < x + 1 && m.pos.z + m.hw > z && m.pos.z - m.hw < z + 1 && m.pos.y + m.h > y && m.pos.y < y + 1);
  }

  hit(m, dmg, dir, opt = {}) {
    if (m.hurt > 0.25) return;
    m.hp -= dmg;
    m.hurt = 0.5;
    const kb = 6 * (1 + (opt.kb || 0) * 0.8);
    m.vel.x += dir.x * kb; m.vel.z += dir.z * kb; m.vel.y = 4;
    if (opt.fire) m.burn = 4 * opt.fire;
    if (opt.loot) m.loot = opt.loot;
    m.panic = 5;
    m.target = true;
    G.sfx.play(m.k.sound);
    m.mesh.traverse((o) => { if (o.material) o.material = o.material; });
    if (m.hp <= 0) this.kill(m);
  }

  kill(m) {
    const I = G.items;
    const lootB = m.loot || 0;
    const at = (k, n) => { n += lootB ? Math.floor(Math.random() * (lootB + 1)) : 0; if (n > 0) I.drop(m.pos.x, m.pos.y + 0.5, m.pos.z, { k, n }); };
    const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    switch (m.kind) {
      case 'fluff': at('fluff_' + (m.color || 'white'), r(1, 2)); at('raw_meat', r(0, 1)); break;
      case 'cow': at('leather', r(0, 2)); at('raw_meat', r(1, 3)); break;
      case 'chicken': at('raw_meat', 1); if (Math.random() < 0.3) at('seeds', 2); break;
      case 'shadow': at('coal', r(0, 2)); break;
      case 'firefly': at('coal', r(1, 2)); if (Math.random() < 0.3) at('gold', 1); break;
      case 'guardian': at('diamond', r(2, 4)); at('emerald', r(1, 3)); break;
      case 'villager': break;
    }
    I.orb(m.pos.x, m.pos.y + 0.5, m.pos.z, m.k.hostile ? (m.k.boss ? 40 : 5) : 2);
    G.ui.particles(m.pos.x, m.pos.y + 0.5, m.pos.z, BLOCKS[BY_KEY.fluff_white.id]);
    this.remove(m);
  }
  remove(m) { this.scene.remove(m.mesh); this.list.splice(this.list.indexOf(m), 1); }

  // правая кнопка по существу
  use(m, it, p) {
    if (m.kind === 'fluff' && it && it.dye) {
      m.color = it.dye; this.rebuild(m); p.useHeld(); G.sfx.play('fluff'); return true;
    }
    if (m.kind === 'villager') {
      // тайный обмен: житель за изумруд дарит случайную вещь
      if (it && it.key === 'emerald') {
        const GIFTS = [['diamond', 1], ['golden_apple', 1], ['iron', 6], ['bread', 6], ['portal_key', 1], ['leather_chest', 1], ['dye_pink', 4], ['torch', 16], ['cooked_meat', 6]];
        const [k, n] = GIFTS[Math.random() * GIFTS.length | 0];
        p.useHeld(); G.items.drop(m.pos.x, m.pos.y + 1.2, m.pos.z, { k, n });
        G.ui.toast(`${m.k.name}: «Спасибо! Держи — ${ITEMS[k].name}»`);
        G.sfx.play('level');
      } else G.ui.toast(`${m.k.name}: «Принеси изумруд — дам подарок!»`);
      return true;
    }
    if ((m.kind === 'cow' || m.kind === 'fluff' || m.kind === 'chicken') && it && (it.key === 'wheat' || it.key === 'seeds')) {
      // накормить — рядом появится малыш
      p.useHeld(); G.sfx.play(m.k.sound);
      const baby = this.spawn(m.kind, m.pos.x + 0.5, m.pos.y + 0.2, m.pos.z, { color: m.color, baby: 1 });
      baby.mesh.scale.setScalar(0.55);
      return true;
    }
    return false;
  }

  update(dt) {
    const p = G.player, w = G.world;
    const tday = ((G.time / DAY_LEN) % 1 + 1) % 1;
    const night = G.dim === 'overworld' && (tday > 0.53 && tday < 0.97);
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1; this.trySpawn(night); }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dy = p.pos.y - m.pos.y;
      const dist = Math.hypot(dx, dz);
      if (dist > 90 || !w.loaded(m.pos.x, m.pos.z)) { this.remove(m); continue; }
      m.t += dt; m.hurt = Math.max(0, m.hurt - dt);
      // горит от «Огненного клинка»
      if (m.burn > 0) {
        m.burn -= dt; m.burnT = (m.burnT || 0) + dt;
        if (m.burnT > 1) { m.burnT = 0; m.hp -= 1; if (Math.random() < 0.5) G.ui.particles(m.pos.x, m.pos.y + m.h, m.pos.z, BLOCKS[BY_KEY.lava.id]); if (m.hp <= 0) { this.kill(m); continue; } }
      }
      m.cool = Math.max(0, m.cool - dt); m.panic = Math.max(0, m.panic - dt);
      if (m.baby && (m.baby += dt) > 120) { m.baby = 0; m.mesh.scale.setScalar(1); }
      // день: тенёк тает
      if (m.kind === 'shadow' && !night && m.pos.y > SEA - 4 && w.get(Math.floor(m.pos.x), Math.floor(m.pos.y + 1.5), Math.floor(m.pos.z)) === 0) { m.hp -= dt * 4; if (m.hp <= 0) { this.remove(m); continue; } }
      let tx = 0, tz = 0, spd = m.k.speed;
      const chase = m.k.hostile && !p.dead && !p.creative && !p.spectator && dist < (m.kind === 'guardian' ? (p.sneak ? 6 : 18) : 16) && Math.abs(dy) < 8;
      if (chase) {
        tx = dx / (dist || 1); tz = dz / (dist || 1);
        if (dist < m.hw + 0.9 && Math.abs(dy) < 1.8 && m.cool <= 0) {
          m.cool = 1.1;
          p.damage(m.k.dmg * diff().mob, 'mob');
          // шипы на одежде ранят в ответ
          const th = armorMax(p, 'thorns');
          if (th && Math.random() < 0.15 * th) { m.hp -= 1 + Math.floor(Math.random() * 4); m.hurt = 0.5; if (m.hp <= 0) { this.kill(m); continue; } }
          p.vel.x += tx * 6; p.vel.z += tz * 6; p.vel.y = 4;
          G.sfx.play(m.k.sound);
        }
      } else {
        m.think -= dt;
        if (m.think <= 0) {
          m.think = 2 + Math.random() * 5;
          m.dir = Math.random() < 0.55 ? Math.random() * Math.PI * 2 : null;
          if (Math.random() < 0.15) G.sfx.play(m.k.sound);
        }
        if (m.panic > 0) { if (!m.dir || Math.random() < dt) m.dir = Math.atan2(-dx, -dz) + (Math.random() - 0.5); spd *= 2.2; }
        if (m.dir !== null) { tx = Math.sin(m.dir); tz = Math.cos(m.dir); }
      }
      // не прыгать с обрыва и в воду (для мирных)
      if (m.k.passive && (tx || tz)) {
        const ax = Math.floor(m.pos.x + tx * 0.8), az = Math.floor(m.pos.z + tz * 0.8);
        let drop = 0;
        while (drop < 4 && !BLOCKS[w.get(ax, Math.floor(m.pos.y) - 1 - drop, az)].solid) drop++;
        const wet = BLOCKS[w.get(ax, Math.floor(m.pos.y), az)].liquid || BLOCKS[w.get(ax, Math.floor(m.pos.y) - 1, az)].liquid;
        if (drop >= 3 || (wet && m.panic <= 0)) { tx = tz = 0; m.dir = null; }
      }
      const k = 1 - Math.exp(-dt * 8);
      m.vel.x += (tx * spd - m.vel.x) * k;
      m.vel.z += (tz * spd - m.vel.z) * k;
      const touch = touching(w, m);
      if (m.k.fly) {
        const ty = chase ? (p.pos.y + 1 - m.pos.y) : Math.sin(m.t) * 0.5;
        m.vel.y += (Math.max(-3, Math.min(3, ty * 2)) - m.vel.y) * k;
      } else if (touch.water) {
        m.vel.y = Math.min(m.vel.y + 22 * dt, 2.2);
      } else {
        m.vel.y -= 28 * dt;
        if (m.kind === 'shadow' && m.onGround && (tx || tz) && Math.random() < dt * 3) m.vel.y = 7;
      }
      move(w, m, dt, { step: 0.6 });
      if (m.hitWall && m.onGround && (tx || tz)) m.vel.y = 8.2;
      if (touch.lava && m.kind !== 'firefly') { m.hp -= dt * 8; if (m.hp <= 0) { this.kill(m); continue; } }
      // поворот и анимация
      if (Math.abs(m.vel.x) + Math.abs(m.vel.z) > 0.1) {
        const want = Math.atan2(-m.vel.x, -m.vel.z);
        let d = want - m.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        m.yaw += d * Math.min(1, dt * 8);
        m.walk += dt * Math.hypot(m.vel.x, m.vel.z) * 3;
      }
      m.mesh.position.copy(m.pos);
      m.mesh.rotation.y = m.yaw;
      const legs = m.mesh.userData.legs;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(m.walk + (i % 2 ? Math.PI : 0)) * 0.6; });
      if (m.squash) m.squash.scale.y = 1 + Math.sin(m.t * 8) * 0.08 * (m.onGround ? 1 : 0);
      m.mesh.visible = true;
      if (m.hurt > 0) m.mesh.position.y += Math.sin(m.hurt * 40) * 0.03;
    }
  }

  // появление существ вокруг игрока
  trySpawn(night) {
    const p = G.player, w = G.world;
    if (!p || p.dead) return;
    const near = this.list.filter((m) => m.pos.distanceTo(p.pos) < 70);
    const passive = near.filter((m) => m.k.passive).length;
    const hostile = near.filter((m) => m.k.hostile).length;
    const a = Math.random() * Math.PI * 2, r = 22 + Math.random() * 26;
    const x = Math.floor(p.pos.x + Math.cos(a) * r), z = Math.floor(p.pos.z + Math.sin(a) * r);
    if (G.dim !== 'hell') {
      // постройки вокруг игрока: жители в деревне, курицы в рабочих шахтах, Страж в Тёмном городе и шахтах Стража
      const here = G.structureAt(Math.floor(p.pos.x), Math.floor(p.pos.z), Math.floor(p.pos.y));
      if (here && Math.random() < 0.6 && this.spawnIn(here, near, night)) return;
    }
    if (!w.loaded(x, z)) return;
    if (G.dim === 'hell') {
      if (hostile < 5 && Math.random() < 0.5) {
        for (let y = Math.floor(p.pos.y) + 10; y > 5; y--) if (w.get(x, y, z) === 0 && w.get(x, y + 1, z) === 0 && BLOCKS[w.get(x, y - 1, z)].solid) { this.spawn('firefly', x + 0.5, y, z + 0.5); break; }
      }
      return;
    }
    // поверхность
    let y = H - 1;
    while (y > 1 && !BLOCKS[w.get(x, y, z)].solid) y--;
    const ground = BLOCKS[w.get(x, y, z)];
    y++;
    if (!night && passive < 12 && (ground.key === 'grass' || ground.key === 'grass_snow') && Math.random() < 0.6) {
      const roll = Math.random();
      const kind = roll < 0.45 ? 'fluff' : roll < 0.8 ? 'cow' : 'chicken';
      const n = 1 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) this.spawn(kind, x + 0.5 + i * 0.7, y, z + 0.5, kind === 'fluff' && Math.random() < 0.15 ? { color: COLORS[Math.random() * 16 | 0][0] } : {});
      return;
    }
    if (night && hostile < 8 && ground.solid && Math.random() < 0.7) { this.spawn('shadow', x + 0.5, y, z + 0.5); return; }
    // в пещерах темно — там тоже бродят теньки
    if (p.pos.y < SEA - 5 && hostile < 6 && Math.random() < 0.4) {
      const uy = Math.floor(p.pos.y) + Math.floor((Math.random() - 0.5) * 16);
      if (w.get(x, uy, z) === 0 && w.get(x, uy + 1, z) === 0 && BLOCKS[w.get(x, uy - 1, z)].solid) this.spawn('shadow', x + 0.5, uy, z + 0.5);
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
    if (s.kind === 'village') return count('villager') < 5 ? at('villager', { look: Math.random() * 4 | 0 }) : (night && hostile < 5 ? at('shadow') : false);
    if (s.kind === 'city') return count('guardian') < 1 ? at('guardian') : (hostile < 6 ? at('shadow') : false);
    if (s.active) return count('chicken') < 8 ? at('chicken') : false;
    if (s.type.includes('deep') && count('guardian') < 1 && Math.random() < 0.3) return at('guardian');
    return hostile < 6 ? at('shadow') : false;
  }
}
