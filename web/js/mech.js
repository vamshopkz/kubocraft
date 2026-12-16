// Механики блоков: динамит, клетки призыва, падающие блоки (песок, гравий, сухой бетон, наковальня), губка.
import * as THREE from 'three';
import { G } from './g.js?v=0.4.0';
import { BLOCKS, BY_KEY } from './blocks.js?v=0.4.0';
import { boxesOf } from './shapes.js?v=0.4.0';
import { MOBS } from './mobdata.js?v=0.4.0';

const texCache = new Map();
function tex(name) {
  if (!texCache.has(name)) {
    const t = new THREE.TextureLoader().load('textures/blocks/' + name + '.png');
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(name, t);
  }
  return texCache.get(name);
}
// модель блока (для летящих блоков и динамита)
function blockMesh(b, st = 0) {
  const g = new THREE.Group();
  const mats = [b.tex.side, b.tex.side, b.tex.top, b.tex.bottom, b.tex.side, b.tex.side].map((n) => new THREE.MeshBasicMaterial({ map: tex(n), transparent: b.pass !== 'solid', alphaTest: 0.1 }));
  for (const [x0, y0, z0, x1, y1, z1] of boxesOf(b, st)) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mats);
    m.position.set((x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5, (z0 + z1) / 2 - 0.5);
    g.add(m);
  }
  g.userData.mats = mats;
  return g;
}
const replaceable = (b) => b.id === 0 || b.liquid || b.shape === 'cross' || b.shape === 'torch' || b.shape === 'carpet' || !b.solid;

// ---------- падающие блоки ----------
export class Falling {
  constructor(scene) { this.scene = scene; this.list = []; }
  clear() { for (const f of this.list) this.scene.remove(f.mesh); this.list = []; }
  // мир сказал: блок в (x,y,z) должен упасть
  start(v, x, y, z) {
    const b = BLOCKS[v & 4095];
    const mesh = blockMesh(b, v >> 12);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);
    this.list.push({ v, b, x, z, y, y0: y, vy: 0, mesh });
  }
  update(dt) {
    const w = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.vy = Math.max(-40, f.vy - 30 * dt);
      const ny = f.y + f.vy * dt;
      const cell = Math.floor(ny);
      const below = BLOCKS[w.get(f.x, cell, f.z)];
      // наковальня бьёт тех, кто под ней
      if (f.b.anvil !== undefined) this.hurtUnder(f, ny);
      if (ny <= 0 || (below && !replaceable(below))) {
        this.land(f, cell + 1);
        this.scene.remove(f.mesh);
        this.list.splice(i, 1);
        continue;
      }
      f.y = ny;
      f.mesh.position.y = f.y + 0.5;
    }
  }
  hurtUnder(f, ny) {
    const dist = f.y0 - ny;
    if (dist < 1.5) return;
    const dmg = Math.min(40, Math.floor(2 * dist));
    const box = (p, hw, h) => Math.abs(p.x - (f.x + 0.5)) < hw + 0.5 && Math.abs(p.z - (f.z + 0.5)) < hw + 0.5 && ny < p.y + h && ny + 1 > p.y;
    const p = G.player;
    if (!f.hitMe && box(p.pos, p.hw, p.h)) { f.hitMe = true; p.damage(dmg, 'anvil'); }
    f.hit = f.hit || new Set();
    for (const m of G.mobs.list) if (!f.hit.has(m) && box(m.pos, m.hw, m.h)) { f.hit.add(m); G.mobs.hit(m, dmg, new THREE.Vector3(0, -1, 0)); }
  }
  land(f, y) {
    const w = G.world;
    const here = BLOCKS[w.get(f.x, y, f.z)];
    let id = f.v & 4095;
    const fell = Math.max(0, f.y0 - y);
    // наковальня трескается: чем выше падала, тем вероятнее (5% за каждый блок)
    if (f.b.anvil !== undefined && Math.random() < 0.05 * fell) {
      const next = ['anvil', 'anvil_chipped', 'anvil_damaged'][f.b.anvil + 1];
      if (!next) {
        G.sfx.play('anvil_break');
        G.ui.particles(f.x + 0.5, y + 0.5, f.z + 0.5, f.b);
        G.ui.toast('Наковальня разбилась!', 1500);
        return;
      }
      id = BY_KEY[next].id;
      G.ui.toast(next === 'anvil_chipped' ? 'Наковальня надбилась' : 'Наковальня треснула', 1500);
    }
    if (f.b.anvil !== undefined) G.sfx.play('anvil');
    else G.sfx.play('place', f.b.sound);
    if (here && here.id !== 0 && !here.liquid) {
      // упал на цветок или факел — выпадает предметом
      G.items.drop(f.x + 0.5, y + 0.5, f.z + 0.5, { k: f.b.drop || f.b.key, n: 1 });
      return;
    }
    w.set(f.x, y, f.z, id, f.v >> 12);
  }
}

// ---------- динамит ----------
export class Tnt {
  constructor(scene) { this.scene = scene; this.list = []; }
  clear() { for (const t of this.list) this.scene.remove(t.mesh); this.list = []; }
  prime(x, y, z, fuse = 4) {
    const mesh = blockMesh(BY_KEY.tnt);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);
    this.list.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, vy: 2, t: fuse, mesh });
    G.sfx.play('fuse');
  }
  update(dt) {
    const w = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i];
      t.t -= dt;
      t.vy = Math.max(-30, t.vy - 25 * dt);
      const ny = t.y + t.vy * dt;
      const below = BLOCKS[w.get(Math.floor(t.x), Math.floor(ny - 0.5), Math.floor(t.z))];
      if (below && below.solid) { t.vy = 0; t.y = Math.floor(ny - 0.5) + 1.5; } else t.y = ny;
      t.mesh.position.y = t.y;
      // мигает белым
      const flash = Math.floor(t.t * 4) % 2 === 0;
      for (const m of t.mesh.userData.mats) m.color.setScalar(flash ? 2.2 : 1);
      t.mesh.scale.setScalar(t.t < 0.4 ? 1 + (0.4 - t.t) * 0.4 : 1);
      if (t.t <= 0) {
        this.scene.remove(t.mesh);
        this.list.splice(i, 1);
        this.explode(t.x, t.y, t.z, 3.6);
      }
    }
  }
  // opt: dmg — множитель урона, noBlocks — не ломать блоки (ветряной заряд)
  explode(cx, cy, cz, r, opt = {}) {
    const w = G.world;
    G.sfx.play(opt.noBlocks ? 'wind' : 'explode');
    const dm = opt.dmg === undefined ? 1 : opt.dmg;
    const R = Math.ceil(r);
    const x0 = Math.floor(cx), y0 = Math.floor(cy), z0 = Math.floor(cz);
    if (!opt.noBlocks) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy, dz);
      if (d > r - Math.random() * 0.9) continue;
      const x = x0 + dx, y = y0 + dy, z = z0 + dz;
      const b = BLOCKS[w.get(x, y, z)];
      if (!b || b.id === 0 || b.liquid || b.hard === Infinity || b.hard >= 50) continue;
      if (b.tnt) { w.set(x, y, z, 0); this.prime(x, y, z, 0.5 + Math.random()); continue; }
      if (b.crystal) { w.set(x, y, z, 0); if (G.ender) G.ender.crystalBroken({ x, y, z }); setTimeout(() => this.explode(x + 0.5, y + 0.5, z + 0.5, 3, { dmg: 0.6 }), 150); continue; }
      if (b.chest) for (const s of w.chest(x, y, z)) if (s) G.items.drop(x + 0.5, y + 0.5, z + 0.5, s);
      w.set(x, y, z, 0);
      if (Math.random() < 0.25 && b.drop && b.drop !== 'tnt') G.items.drop(x + 0.5, y + 0.5, z + 0.5, { k: b.drop, n: 1 });
      else if (Math.random() < 0.15) G.ui.particles(x + 0.5, y + 0.5, z + 0.5, b);
    }
    // урон и отброс
    const hurt = (pos, h, fn) => {
      const dx = pos.x - cx, dy = pos.y + h / 2 - cy, dz = pos.z - cz;
      const d = Math.hypot(dx, dy, dz);
      if (d > r * 2) return;
      const k = 1 - d / (r * 2);
      fn(Math.round(k * 16 * dm), new THREE.Vector3(dx, dy + 1, dz).normalize().multiplyScalar(k * 14));
    };
    const p = G.player;
    if (!p.spectator) hurt(p.pos, p.h, (dmg, kick) => { if (dmg > 0) p.damage(p.creative ? 0 : dmg, 'explode'); p.vel.add(kick); });
    for (const m of [...G.mobs.list]) hurt(m.pos, m.h, (dmg, kick) => { if (dmg > 0) G.mobs.hit(m, dmg, kick.clone().normalize()); m.vel.add(kick); });
    if (G.cam && G.cam.shake !== undefined) G.cam.shake = 0.6;
  }
}

// ---------- клетки призыва ----------
// старые клетки хранят существо в состоянии блока (0..6), новые — в записи «sp:x,y,z» рядом с сундуками
const SP_KINDS = ['shadow', 'fluff', 'cow', 'chicken', 'villager', 'firefly', 'guardian', 'silverfish', 'zombie', 'skeleton', 'spider', 'cave_spider'];
export class Spawners {
  constructor() { this.timers = new Map(); this.scanT = 0; this.found = []; }
  kindIndex(k) { return Math.max(0, SP_KINDS.indexOf(k)); }
  kindName(k) { return (MOBS[k] && MOBS[k].name) || k; }
  // поменять, кого зовёт клетка
  setKind(x, y, z, kind) {
    const w = G.world, k = `sp:${x},${y},${z}`;
    w.chests.set(k, [{ k: 'egg_' + kind, n: 1 }]);
    if (G.net && G.net.connected) G.net.send({ t: 'chest', d: G.dim, k, data: w.chests.get(k) });
  }
  kindAt(x, y, z, v) {
    const s = G.world.chests.get(`sp:${x},${y},${z}`);
    if (s && s[0] && MOBS[s[0].k.slice(4)]) return s[0].k.slice(4);
    return SP_KINDS[(v >> 12) % SP_KINDS.length];
  }
  update(dt) {
    const p = G.player, w = G.world;
    if (!p || !w || G.net.role === 'guest') return;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      // раз в 2 секунды ищем клетки вокруг игрока
      this.scanT = 2;
      this.found = [];
      const id = BY_KEY.spawner.id;
      const px = Math.floor(p.pos.x), py = Math.floor(p.pos.y), pz = Math.floor(p.pos.z);
      for (let dy = -10; dy <= 10; dy++) for (let dz = -16; dz <= 16; dz++) for (let dx = -16; dx <= 16; dx++) {
        if ((w.getV(px + dx, py + dy, pz + dz) & 4095) === id) this.found.push([px + dx, py + dy, pz + dz]);
      }
    }
    for (const [x, y, z] of this.found) {
      const k = `${x},${y},${z}`;
      const v = w.getV(x, y, z);
      if ((v & 4095) !== BY_KEY.spawner.id) continue;
      let t = this.timers.get(k);
      if (t === undefined) t = 4 + Math.random() * 6;
      t -= dt;
      if (t <= 0) {
        t = 10 + Math.random() * 20;
        const kind = this.kindAt(x, y, z, v);
        const near = G.mobs.list.filter((m) => m.kind === kind && Math.abs(m.pos.x - x) < 9 && Math.abs(m.pos.z - z) < 9 && Math.abs(m.pos.y - y) < 5).length;
        const n = near >= 4 ? 0 : 1 + (Math.random() * 3 | 0);
        for (let i = 0; i < n; i++) {
          const sx = x + Math.floor(Math.random() * 7) - 3, sz = z + Math.floor(Math.random() * 7) - 3;
          for (let sy = y - 1; sy <= y + 1; sy++) {
            const bb = BLOCKS[w.get(sx, sy - 1, sz)];
            if (bb && bb.solid && !BLOCKS[w.get(sx, sy, sz)].solid && !BLOCKS[w.get(sx, sy + 1, sz)].solid) {
              if (!MOBS[kind] || MOBS[kind].boss) break;
              G.mobs.spawn(kind, sx + 0.5, sy, sz + 0.5);
              G.ui.particles(sx + 0.5, sy + 0.5, sz + 0.5, BY_KEY.spawner);
              break;
            }
          }
        }
      }
      this.timers.set(k, t);
    }
  }
}

// ---------- губка впитывает воду вокруг ----------
export function soak(x, y, z) {
  const w = G.world, water = BY_KEY.water.id;
  let n = 0;
  const q = [[x, y, z, 0]], seen = new Set([`${x},${y},${z}`]);
  while (q.length && n < 65) {
    const [a, b, c, d] = q.shift();
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = a + dx, ny = b + dy, nz = c + dz, k = `${nx},${ny},${nz}`;
      if (seen.has(k) || d >= 6) continue;
      seen.add(k);
      if (w.get(nx, ny, nz) === water) { w.set(nx, ny, nz, 0, 0, { noFlow: true }); n++; q.push([nx, ny, nz, d + 1]); }
    }
  }
  if (n) { w.set(x, y, z, BY_KEY.wet_sponge.id); G.sfx.play('splash'); G.ui.toast(`Губка впитала воду (${n} блоков)`, 1500); }
}
