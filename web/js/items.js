// Вещи на земле, шарики опыта, брошенное копьё, крошки от сломанных блоков.
import * as THREE from 'three';
import { G } from './g.js?v=0.3.0';
import { BLOCKS, ITEMS } from './blocks.js?v=0.3.0';
import { collideBoxes } from './shapes.js?v=0.3.0';
import { lvl } from './enchant.js?v=0.3.0';

const solidAt = (x, y, z) => !!collideBoxes(G.world.getV(Math.floor(x), Math.floor(y), Math.floor(z)));

export class Items {
  constructor(scene, atlas) {
    this.scene = scene; this.atlas = atlas;
    this.list = []; this.parts = [];
    this.mat = new THREE.MeshLambertMaterial({ map: atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide });
    this.geo = new Map(); this.sprites = new Map();
    this.orbMat = new THREE.SpriteMaterial({ map: orbTex(), transparent: true, depthWrite: false });
  }

  boxGeo(id, size = 0.25, sub) {
    const ck = id + ':' + size + ':' + (sub ? sub.join() : '');
    if (this.geo.has(ck)) return this.geo.get(ck);
    const b = BLOCKS[id];
    const g = new THREE.BoxGeometry(size, size, size);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4);
      const r = this.atlas.uv[b.tex[face === 2 ? 'top' : face === 3 ? 'bottom' : 'side']];
      let u = uv.getX(i), v = uv.getY(i);
      if (sub) { u = sub[0] + u * sub[2]; v = sub[1] + v * sub[2]; }
      uv.setXY(i, r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v);
    }
    this.geo.set(ck, g);
    return g;
  }

  itemMesh(stack, big = 1) {
    const it = ITEMS[stack.k];
    if (it.block !== undefined && ['cube', 'slab', 'stairs'].includes(BLOCKS[it.block].shape)) return new THREE.Mesh(this.boxGeo(it.block, 0.25 * big), this.mat);
    const ck = stack.k + (stack.c || '');
    let m = this.sprites.get(ck);
    if (!m) {
      const t = new THREE.TextureLoader().load(this.atlas.icon(stack.k, stack.c));
      t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace;
      m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide });
      this.sprites.set(ck, m);
    }
    return new THREE.Mesh(new THREE.PlaneGeometry(0.4 * big, 0.4 * big), m);
  }

  drop(x, y, z, stack, scatter = false) {
    if (!stack || !ITEMS[stack.k]) return;
    const mesh = this.itemMesh(stack);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    const a = Math.random() * Math.PI * 2, sp = scatter ? 3 : 1.5;
    this.list.push({ kind: 'item', stack: { ...stack }, mesh, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(Math.cos(a) * sp, 3.5, Math.sin(a) * sp), age: 0, wait: scatter ? 1.5 : 0.25 });
  }

  // выбросить из руки (клавиша Q)
  throwHeld(p) {
    const s = p.held;
    if (!s) return;
    const one = { ...s, n: 1 };
    p.useHeld(1);
    if (p.creative) { /* в творческом просто копия */ }
    const d = p.lookDir(), e = p.eyePos();
    const mesh = this.itemMesh(one);
    this.scene.add(mesh);
    this.list.push({ kind: 'item', stack: one, mesh, pos: e.clone().addScaledVector(d, 0.6), vel: d.clone().multiplyScalar(6).add(new THREE.Vector3(0, 1.5, 0)), age: 0, wait: 1.5 });
  }

  orb(x, y, z, n) {
    const s = new THREE.Sprite(this.orbMat);
    s.scale.setScalar(0.3);
    s.position.set(x, y, z);
    this.scene.add(s);
    this.list.push({ kind: 'orb', n, mesh: s, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3((Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2), age: 0, wait: 0.3 });
  }

  throwSpear(p, it, eye, dir) {
    const s = p.held;
    const stack = { ...s };
    p.inv[p.sel] = null;
    G.ui.refresh();
    const mesh = this.itemMesh(stack, 2);
    this.scene.add(mesh);
    G.sfx.play('throw');
    this.list.push({ kind: 'spear', stack, slot: p.sel, mesh, pos: eye.clone().addScaledVector(dir, 0.5), vel: dir.clone().multiplyScalar(26), age: 0, dmg: it.tool.dmg * 1.3, stuck: 0 });
  }

  particles(x, y, z, b) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const sub = [Math.random() * 0.75, Math.random() * 0.75, 0.25];
      const m = new THREE.Mesh(this.boxGeo(b.id, 0.1, sub), this.mat);
      m.position.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6);
      this.scene.add(m);
      this.parts.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4), t: 0.5 + Math.random() * 0.4 });
    }
  }

  clear() {
    for (const e of this.list) this.scene.remove(e.mesh);
    for (const p of this.parts) this.scene.remove(p.m);
    this.list = []; this.parts = [];
  }

  update(dt) {
    const p = G.player;
    const pc = p.pos.clone(); pc.y += 0.8;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.t -= dt; q.v.y -= 20 * dt;
      q.m.position.addScaledVector(q.v, dt);
      if (solidAt(q.m.position.x, q.m.position.y, q.m.position.z)) { q.v.set(0, 0, 0); }
      if (q.t <= 0) { this.scene.remove(q.m); this.parts.splice(i, 1); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.age += dt;
      if (e.kind === 'spear') { if (this.updSpear(e, dt)) { this.scene.remove(e.mesh); this.list.splice(i, 1); } continue; }
      e.wait -= dt;
      const d = pc.distanceTo(e.pos);
      if (e.wait <= 0 && !p.dead && d < (e.kind === 'orb' ? 5 : 2.6)) {
        e.vel.copy(pc).sub(e.pos).normalize().multiplyScalar(8);
        e.pos.addScaledVector(e.vel, dt);
        if (d < 0.8) {
          if (e.kind === 'orb') { const left = p.mend(e.n); if (left) p.addXp(left); G.sfx.play('xp'); this.scene.remove(e.mesh); this.list.splice(i, 1); continue; }
          const { k: _k, n: _n, ...extra } = e.stack;
          const left = p.give(e.stack.k, e.stack.n, extra);
          G.sfx.play('pop');
          if (!left) { this.scene.remove(e.mesh); this.list.splice(i, 1); continue; }
          e.stack.n = left; e.wait = 1;
        }
      } else {
        e.vel.y -= 18 * dt;
        const np = e.pos.clone().addScaledVector(e.vel, dt);
        if (solidAt(np.x, np.y - 0.12, np.z)) { e.vel.y = 0; e.vel.x *= 0.5; e.vel.z *= 0.5; np.y = Math.floor(np.y - 0.12) + 1.12; if (solidAt(np.x, np.y, np.z)) np.y += 0.5; }
        if (solidAt(np.x, e.pos.y, e.pos.z)) { e.vel.x = 0; np.x = e.pos.x; }
        if (solidAt(e.pos.x, e.pos.y, np.z)) { e.vel.z = 0; np.z = e.pos.z; }
        e.pos.copy(np);
      }
      e.mesh.position.copy(e.pos);
      e.mesh.position.y += Math.sin(e.age * 3) * 0.06 + 0.05;
      if (e.kind === 'item') e.mesh.rotation.y = e.age * 1.5;
      if (e.age > 300) { this.scene.remove(e.mesh); this.list.splice(i, 1); }
    }
  }

  updSpear(e, dt) {
    const p = G.player;
    if (e.stuck > 0) {
      e.stuck -= dt;
      if (e.stuck <= 0) {
        // копьё само возвращается в руку
        if (!p.inv[e.slot]) p.inv[e.slot] = e.stack; else { const { k: _k, n: _n, ...extra } = e.stack; p.give(e.stack.k, 1, extra); }
        G.sfx.play('pop');
        G.ui.refresh();
        return true;
      }
      return false;
    }
    e.vel.y -= 14 * dt;
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      e.pos.addScaledVector(e.vel, dt / steps);
      const m = G.mobs.at(e.pos, 0.4);
      if (m) {
        G.mobs.hit(m, e.dmg + 2.5 * lvl(e.stack, 'impale'), e.vel.clone().normalize());
        // «Громовержец»: в цель бьёт молния
        if (lvl(e.stack, 'thunder') && G.mobs.list.includes(m)) { m.hp -= 5; G.sfx.play('hit', 'stone'); G.ui.portalGlow(0.6); setTimeout(() => G.ui.portalGlow(0), 150); if (m.hp <= 0) G.mobs.kill(m); }
        e.stuck = 0.6 / (1 + lvl(e.stack, 'loyal')); break;
      }
      if (solidAt(e.pos.x, e.pos.y, e.pos.z)) { e.stuck = 0.8 / (1 + lvl(e.stack, 'loyal')); G.sfx.play('hit', 'wood'); break; }
    }
    e.mesh.position.copy(e.pos);
    e.mesh.lookAt(e.pos.clone().add(e.vel));
    if (e.age > 6) e.stuck = 0.01;
    return false;
  }
}

function orbTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, '#f6ffb0'); gr.addColorStop(0.4, '#9be83a'); gr.addColorStop(1, 'rgba(80,200,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
