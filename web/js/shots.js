// Снаряды Кубокрафта: стрелы, огненные шары, черепа Визора, взрывные зелья, эндер-жемчуг, Око Края, снежки, ветряные заряды.
// Здесь же — облака оседающих зелий и драконьего огня.
import * as THREE from 'three';
import { G } from './g.js?v=0.4.0';
import { BLOCKS, BY_KEY, ITEMS } from './blocks.js?v=0.4.0';
import { addFx } from './effects.js?v=0.4.0';
import { diff } from './player.js?v=0.4.0';

// speed — скорость, grav — тяжесть, dmg — урон, life — сколько живёт, boom — взрыв, fx — эффект при попадании
export const SHOT = {
  arrow: { speed: 24, grav: 12, dmg: 3, life: 5, size: [0.06, 0.06, 0.55], c: 0x8a6a40 },
  ice_arrow: { speed: 24, grav: 12, dmg: 3, life: 5, size: [0.06, 0.06, 0.55], c: 0x9fd0e0, fx: ['slow', 1, 10] },
  poison_arrow: { speed: 24, grav: 12, dmg: 2, life: 5, size: [0.06, 0.06, 0.55], c: 0x6a8a3a, fx: ['poison', 1, 4] },
  fireball: { speed: 11, grav: 0, dmg: 6, life: 9, size: 0.7, c: 0xff7a1a, em: 0xff4000, boom: 1.3, deflect: true },
  small_fire: { speed: 15, grav: 0, dmg: 4, life: 4, size: 0.3, c: 0xffa21a, em: 0xff6000, fire: true },
  skull: { speed: 13, grav: 0, dmg: 5, life: 6, size: 0.42, c: 0x2a2a2a, em: 0x111111, boom: 1, fx: ['wither', 1, 10], deflect: true },
  potion: { speed: 13, grav: 16, life: 5, size: 0.25, c: 0x8a3cbc },
  snowball: { speed: 22, grav: 14, dmg: 0.5, life: 4, size: 0.22, c: 0xffffff },
  wind: { speed: 16, grav: 0, dmg: 1, life: 3, size: 0.4, c: 0xcfe3ff, em: 0x6a8aff, wind: 2.4, deflect: true },
  spit: { speed: 18, grav: 10, dmg: 1, life: 3, size: 0.16, c: 0xe8e2c8 },
  bullet: { speed: 5, grav: 0, dmg: 2, life: 9, size: 0.26, c: 0xf2f2e0, em: 0x8a8a6a, fx: ['levitate', 1, 4], homing: true, deflect: true },
  laser: { speed: 30, grav: 0, dmg: 4, life: 1.5, size: [0.08, 0.08, 0.9], c: 0xff6af0, em: 0xff2ad0 },
  dragon_fire: { speed: 12, grav: 0, dmg: 4, life: 7, size: 0.9, c: 0x9b3cff, em: 0x6a00d0, cloud: ['harm', 1] },
  fangs: { speed: 0, life: 1.1, dmg: 6, c: 0xd8d0b0 },
  pearl: { speed: 24, grav: 16, life: 8, item: 'ender_pearl' },
  thrown_potion: { speed: 16, grav: 16, life: 5, item: true },
};

const geoCache = new Map();
function shotMesh(S, color) {
  const sz = Array.isArray(S.size) ? S.size : [S.size, S.size, S.size];
  const k = sz.join(',');
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(...sz));
  return new THREE.Mesh(geoCache.get(k), new THREE.MeshLambertMaterial({ color: color ?? S.c, emissive: S.em || 0x000000 }));
}

export class Shots {
  constructor(scene) { this.scene = scene; this.list = []; this.clouds = []; }
  clear() { for (const s of this.list) this.scene.remove(s.mesh); for (const c of this.clouds) this.scene.remove(c.mesh); this.list = []; this.clouds = []; }

  // выстрел существа: from → to
  fire(kind, from, to, owner, opt = {}) {
    const S = SHOT[kind];
    if (!S) return;
    if (kind === 'fangs') {
      // клыки вырастают из земли под целью
      for (let i = 0; i < 3; i++) {
        const pos = to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6));
        pos.y = Math.floor(to.y - 0.6);
        const mesh = new THREE.Group();
        for (const x of [-0.15, 0.15]) mesh.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.4), new THREE.MeshLambertMaterial({ color: S.c })), { position: new THREE.Vector3(x, 0.35, 0) }));
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.list.push({ kind, S, pos, vel: new THREE.Vector3(), owner, age: -i * 0.15, mesh, dmg: S.dmg });
      }
      return;
    }
    const n = kind === 'small_fire' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const dir = to.clone().sub(from);
      const dist = dir.length() || 1;
      dir.normalize();
      if (n > 1) dir.add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12)).normalize();
      const vel = dir.multiplyScalar(S.speed);
      if (S.grav) vel.y += S.grav * dist / S.speed / 2;
      const color = opt.color ? new THREE.Color(opt.color).getHex() : undefined;
      const mesh = shotMesh(S, color);
      mesh.position.copy(from);
      this.scene.add(mesh);
      this.list.push({ kind, S, pos: from.clone(), vel, owner, age: -i * 0.18, mesh, dmg: S.dmg, potion: opt.potion });
    }
    if (kind === 'fireball' || kind === 'dragon_fire') G.sfx.play('fire');
    else if (kind !== 'laser') G.sfx.play('throw');
  }

  // бросок игрока: жемчуг, зелье, снежок, ветряной заряд
  throwItem(p, kind, it) {
    const eye = p.eyePos(), dir = p.lookDir();
    const S = SHOT[kind];
    let mesh;
    if (S.item) mesh = G.items.itemMesh({ k: it.key, n: 1 }, 1);
    else mesh = shotMesh(S);
    const pos = eye.clone().addScaledVector(dir, 0.5);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.list.push({ kind, S, pos, vel: dir.clone().multiplyScalar(S.speed), owner: 'player', age: 0, mesh, dmg: S.dmg || 0, potion: it.potion ? it : null, dim: G.dim });
    G.sfx.play('throw');
  }

  // Око Края летит в сторону ближайшей Крепости
  throwEye(p) {
    const gen = G.world.gen;
    const s = G.dim === 'overworld' && gen.findNearest ? gen.findNearest((x) => x.kind === 'stronghold', p.pos.x, p.pos.z) : null;
    const eye = p.eyePos();
    const mesh = G.items.itemMesh({ k: 'ender_eye', n: 1 }, 1);
    mesh.position.copy(eye);
    this.scene.add(mesh);
    let target, near = false;
    if (s) {
      const dx = s.x + 0.5 - p.pos.x, dz = s.z + 0.5 - p.pos.z, d = Math.hypot(dx, dz) || 1;
      near = d < 14;
      target = near ? new THREE.Vector3(s.x + 0.5, p.pos.y + 3, s.z + 0.5) : new THREE.Vector3(p.pos.x + dx / d * 12, p.pos.y + 9, p.pos.z + dz / d * 12);
    } else target = eye.clone().add(new THREE.Vector3(0, 5, 0));
    this.list.push({ kind: 'eye', pos: eye.clone(), target, owner: 'player', age: 0, mesh, near, none: !s, S: { life: 4 } });
    G.sfx.play('throw');
    if (!s) G.ui.toast(G.dim === 'overworld' ? 'Око никуда не летит — Крепости рядом нет' : 'Здесь Око не знает, куда лететь — только в обычном мире', 2500);
  }

  // удар по летящему снаряду — он летит обратно (огненный шар Плаксы можно отбить!)
  deflect(eye, dir) {
    for (const s of this.list) {
      if (!s.S.deflect || s.owner === 'player') continue;
      const v = s.pos.clone().sub(eye);
      const t = v.dot(dir);
      if (t < 0 || t > 4.5) continue;
      if (v.addScaledVector(dir, -t).length() > 0.9) continue;
      s.vel.copy(dir).multiplyScalar(s.S.speed * 1.4);
      s.owner = 'player'; s.reflected = true;
      G.sfx.play('hit', 'stone');
      return true;
    }
    return false;
  }

  remove(s) { this.scene.remove(s.mesh); const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); }

  update(dt) {
    const p = G.player, w = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (!s) continue;
      s.age += dt;
      if (s.age < 0) { s.mesh.visible = false; continue; }
      s.mesh.visible = true;
      if (s.kind === 'eye') { this.eyeStep(s, dt); continue; }
      if (s.kind === 'fangs') {
        s.mesh.position.y = s.pos.y + Math.min(0, (s.age - 0.4) * 3);
        if (s.age > 0.55 && !s.bit) {
          s.bit = true;
          G.sfx.play('hit', 'stone');
          if (!p.dead && p.pos.distanceTo(s.pos) < 1.4) { p.damage(s.dmg * diff().mob, 'mob'); }
          for (const m of [...G.mobs.list]) if (m !== s.owner && m.pos.distanceTo(s.pos) < 1.2 && !m.k.boss) G.mobs.hit(m, s.dmg, null, { byPlayer: false });
        }
        if (s.age > s.S.life) this.remove(s);
        continue;
      }
      if (s.dim && s.dim !== G.dim) { this.remove(s); continue; }
      const S = s.S;
      if (S.homing && s.owner !== 'player' && !p.dead) {
        const want = p.pos.clone().add(new THREE.Vector3(0, 1, 0)).sub(s.pos).normalize().multiplyScalar(S.speed);
        s.vel.lerp(want, Math.min(1, dt * 2));
      }
      s.vel.y -= (S.grav || 0) * dt;
      let done = false;
      for (let k = 0; k < 3 && !done; k++) {
        s.pos.addScaledVector(s.vel, dt / 3);
        // попал в игрока
        if (s.owner !== 'player' && !(s.owner && s.owner.k && s.owner.k.guard) && !p.dead && !p.spectator) {
          if (Math.abs(s.pos.x - p.pos.x) < p.hw + 0.2 && Math.abs(s.pos.z - p.pos.z) < p.hw + 0.2 && s.pos.y > p.pos.y - 0.1 && s.pos.y < p.pos.y + p.h + 0.1) { this.hitPlayer(s); done = true; break; }
        }
        // попал в существо
        if (s.owner === 'player' || s.reflected || (s.owner && s.owner.k && s.owner.k.guard)) {
          const m = G.mobs.at(s.pos, 0.25, s.owner);
          if (m) { this.hitMob(s, m); done = true; break; }
        }
        // попал в блок
        const b = BLOCKS[w.get(Math.floor(s.pos.x), Math.floor(s.pos.y), Math.floor(s.pos.z))];
        if (b && (b.solid || (b.liquid && s.kind === 'small_fire'))) { s.pos.addScaledVector(s.vel, -dt / 6); this.land(s); done = true; break; }
      }
      if (done) { this.remove(s); continue; }
      if (s.age > S.life) { if (S.boom || s.potion || S.cloud) this.land(s); this.remove(s); continue; }
      s.mesh.position.copy(s.pos);
      if (Array.isArray(S.size)) s.mesh.lookAt(s.pos.clone().add(s.vel));
      else if (!S.item) s.mesh.rotation.y += dt * 6;
    }
    // облака
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      c.t -= dt; c.tick -= dt;
      c.mesh.material.opacity = Math.min(0.55, c.t * 0.2);
      if (c.tick <= 0) {
        c.tick = 1;
        const inside = (pos) => Math.hypot(pos.x - c.pos.x, pos.z - c.pos.z) < c.r && Math.abs(pos.y - c.pos.y) < 1.5;
        if (!p.dead && inside(p.pos)) for (const [e, l, sec] of c.fx) addFx(p, e, l, (sec || 0) / 4, p.fxHooks());
        for (const m of [...G.mobs.list]) if (m !== c.owner && inside(m.pos)) for (const [e, l, sec] of c.fx) addFx(m, e, l, (sec || 0) / 4, mobHooks(m));
      }
      if (c.t <= 0) { this.scene.remove(c.mesh); this.clouds.splice(i, 1); }
    }
  }

  eyeStep(s, dt) {
    if (s.age < 2.4) {
      const v = s.target.clone().sub(s.pos);
      const d = v.length();
      if (d > 0.05) s.pos.addScaledVector(v.normalize(), Math.min(d, 7 * dt));
      if (Math.random() < dt * 10) G.ui.particles(s.pos.x, s.pos.y, s.pos.z, BLOCKS[BY_KEY.portal.id]);
    } else if (s.age < 3.4) {
      s.pos.y += Math.sin(s.age * 6) * dt * 0.3;
      if (s.near && !s.said) { s.said = true; G.ui.toast('Крепость прямо под Оком — копай вниз!', 3500); }
    } else {
      this.remove(s);
      if (Math.random() < 0.8 || s.none) { G.items.drop(s.pos.x, s.pos.y, s.pos.z, { k: 'ender_eye', n: 1 }); G.sfx.play('pop'); }
      else { G.ui.particles(s.pos.x, s.pos.y, s.pos.z, BLOCKS[BY_KEY.glass.id]); G.sfx.play('break', 'glass'); G.ui.toast('Око Края разбилось', 1500); }
      return;
    }
    s.mesh.position.copy(s.pos);
  }

  hitPlayer(s) {
    const p = G.player, S = s.S;
    if (p.creative) { if (S.boom || S.cloud) this.land(s); return; }
    if (s.dmg) p.damage(s.dmg * diff().mob, 'arrow');
    if (S.fx) addFx(p, ...S.fx);
    if (S.fire && !p.fxFire) p.damage(1, 'lava');
    if (S.wind) { p.vel.y += 9; p.vel.x += s.vel.x * 0.4; p.vel.z += s.vel.z * 0.4; }
    else if (!S.boom) { p.vel.x += s.vel.x * 0.15; p.vel.z += s.vel.z * 0.15; }
    if (S.boom || s.potion || S.cloud) this.land(s);
  }

  hitMob(s, m) {
    const S = s.S;
    if (s.kind === 'pearl') { this.land(s); return; }
    if (s.potion) { this.land(s); return; }
    let dmg = s.dmg;
    if (s.kind === 'snowball' && m.k.fireproof) dmg = 3;
    if (dmg) G.mobs.hit(m, dmg, s.vel.clone().normalize(), { byPlayer: s.owner === 'player' });
    if (S.fx) addFx(m, ...S.fx);
    if (S.fire && !m.k.fireproof) m.burn = 3;
    if (S.boom || S.wind || S.cloud) this.land(s);
  }

  // снаряд упал или разбился
  land(s) {
    const S = s.S, p = G.player, w = G.world;
    const x = s.pos.x, y = s.pos.y, z = s.pos.z;
    if (S.boom) G.tnt.explode(x, y, z, S.boom, { dmg: 0.45 });
    if (S.wind) {
      G.sfx.play('wind');
      const d = p.pos.distanceTo(s.pos);
      if (d < S.wind + 0.5) { const v = p.pos.clone().sub(s.pos).normalize(); p.vel.x += v.x * 8; p.vel.z += v.z * 8; p.vel.y = Math.max(p.vel.y, 10 * (1 - d / (S.wind + 1)) + 4); p.fallStart = null; }
      for (const m of G.mobs.list) { const dm = m.pos.distanceTo(s.pos); if (dm < S.wind && !m.k.boss) { const v = m.pos.clone().sub(s.pos).normalize(); m.vel.x += v.x * 8; m.vel.z += v.z * 8; m.vel.y = 8; } }
      G.ui.particles(x, y, z, BLOCKS[BY_KEY.snow.id]);
    }
    if (S.cloud) this.cloud(s.pos, S.cloud.length === 2 ? [[S.cloud[0], S.cloud[1], 4]] : [S.cloud], 3.5, 7, 0x9b3cff, s.owner);
    if (s.kind === 'pearl') {
      if (p.dead || G.dim !== s.dim) return;
      let tx = Math.floor(x), ty = Math.floor(y), tz = Math.floor(z);
      for (let k = 0; k < 6 && (BLOCKS[w.get(tx, ty, tz)].solid || BLOCKS[w.get(tx, ty + 1, tz)].solid); k++) ty++;
      G.ui.particles(p.pos.x, p.pos.y + 1, p.pos.z, BLOCKS[BY_KEY.portal.id]);
      p.pos.set(tx + 0.5, ty, tz + 0.5); p.vel.set(0, 0, 0); p.fallStart = null;
      p.damage(2, 'pearl');
      G.sfx.play('teleport');
      if (Math.random() < 0.05) G.mobs.spawn('endermite', tx + 0.5, ty, tz + 0.5);
      return;
    }
    if (s.kind === 'snowball') { G.ui.particles(x, y, z, BLOCKS[BY_KEY.snow.id]); return; }
    // зелье: взрывное — действует на всех рядом, оседающее — оставляет облако
    const pot = s.potion || (s.kind === 'potion' ? this.witchPotion() : null);
    if (pot) {
      G.sfx.play('break', 'glass');
      G.ui.particles(x, y, z, BLOCKS[BY_KEY.glass.id]);
      if (pot.linger) { this.cloud(s.pos, pot.fx, 3, 10, pot.color, null); return; }
      const near = (pos) => { const d = pos.distanceTo(s.pos); return d < 4 ? 1 - d / 5 : 0; };
      const kp = near(p.pos);
      if (kp && !p.dead) for (const [e, l, sec] of pot.fx) addFx(p, e, l, sec * kp * 0.75, p.fxHooks(kp));
      for (const m of [...G.mobs.list]) { const km = near(m.pos); if (km) for (const [e, l, sec] of pot.fx) addFx(m, e, l, sec * km * 0.75, mobHooks(m, km)); }
    }
  }
  witchPotion() {
    const opts = [[['harm', 1, 0]], [['poison', 1, 20]], [['slow', 1, 20]], [['weak', 1, 30]]];
    return { fx: opts[Math.random() * opts.length | 0], color: '#5a2a7a' };
  }

  cloud(pos, fx, r, t, color, owner) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.15, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.5, depthWrite: false }));
    const w = G.world;
    let y = Math.floor(pos.y);
    while (y > 1 && !BLOCKS[w.get(Math.floor(pos.x), y - 1, Math.floor(pos.z))].solid) y--;
    mesh.position.set(pos.x, y + 0.1, pos.z);
    this.scene.add(mesh);
    this.clouds.push({ pos: new THREE.Vector3(pos.x, y, pos.z), fx, r, t, tick: 0, mesh, owner });
  }
}

// как эффект лечит или ранит существо
export function mobHooks(m, k = 1) {
  return {
    heal: (n) => { m.hp = Math.min(m.maxHp || m.k.hp, m.hp + n * k); },
    hurt: (n) => { G.mobs.hit(m, n * k, null, { byPlayer: true }); },
  };
}
void ITEMS;
