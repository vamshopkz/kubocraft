// Игрок: движение, здоровье, голод, воздух, инвентарь, одежда, ломание и установка блоков.
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.3.0';
import { BLOCKS, BY_KEY, ITEMS } from './blocks.js?v=0.3.0';
import { move, touching } from './physics.js?v=0.3.0';
import { unageKey } from './world.js?v=0.3.0';
import { H } from './worldgen.js?v=0.3.0';
import { lvl, armorLvl, armorMax } from './enchant.js?v=0.3.0';

// сложность мира: лёгкая / обычная / сложная (хардкор — всегда сложная)
export const DIFF = { easy: { mob: 0.5, hunger: 0.7, starve: 10 }, normal: { mob: 1, hunger: 1, starve: 1 }, hard: { mob: 1.5, hunger: 1.2, starve: 0 } };
export const diff = () => DIFF[(G.meta && (G.meta.hardcore ? 'hard' : G.meta.diff)) || 'normal'] || DIFF.normal;

export const INV = 36;

export class Player {
  constructor() {
    this.pos = new THREE.Vector3(0.5, 80, 0.5);
    this.vel = new THREE.Vector3();
    this.hw = 0.3; this.h = 1.8; this.eye = 1.62;
    this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.flying = false; this.sneak = false; this.sprint = false;
    this.mode = 'survival';
    this.hp = 20; this.food = 20; this.sat = 5; this.exh = 0; this.air = 10;
    this.xp = 0; this.level = 0;
    this.inv = new Array(INV).fill(null);
    this.armor = [null, null, null, null];
    this.sel = 0;
    this.spawn = null;
    this.fallStart = null;
    this.hurtT = 0; this.regenT = 0; this.starveT = 0; this.airT = 0; this.lavaT = 0;
    this.breakP = 0; this.breakTarget = null; this.cool = 0; this.useT = 0; this.eatT = 0;
    this.portalT = 0; this.dead = false;
    this.enchSeed = (Math.random() * 1e9) | 0;
    this.swing = 0; this.walkDist = 0; this.stepDist = 0;
  }

  get held() { return this.inv[this.sel]; }
  get heldItem() { const s = this.inv[this.sel]; return s ? ITEMS[s.k] : null; }
  get creative() { return this.mode === 'creative'; }
  get spectator() { return this.mode === 'spectator'; }

  save() {
    return {
      pos: this.pos.toArray(), yaw: this.yaw, pitch: this.pitch, mode: this.mode, hp: this.hp, food: this.food, sat: this.sat,
      air: this.air, xp: this.xp, level: this.level, inv: this.inv, armor: this.armor, sel: this.sel, spawn: this.spawn, flying: this.flying, enchSeed: this.enchSeed,
    };
  }
  load(s) {
    if (!s) return;
    this.pos.fromArray(s.pos); this.yaw = s.yaw; this.pitch = s.pitch;
    for (const k of ['mode', 'hp', 'food', 'sat', 'air', 'xp', 'level', 'sel', 'spawn', 'flying', 'enchSeed']) if (s[k] !== undefined) this[k] = s[k];
    if (s.inv) this.inv = s.inv.map((x) => (x && ITEMS[x.k] ? x : null)).concat(new Array(INV).fill(null)).slice(0, INV);
    if (s.armor) this.armor = s.armor.map((x) => (x && ITEMS[x.k] ? x : null));
  }

  // ---------- инвентарь ----------
  give(k, n = 1, extra = {}) {
    const it = ITEMS[k];
    if (!it) return n;
    const max = it.stack;
    if (max > 1) {
      for (let i = 0; i < INV && n > 0; i++) {
        const s = this.inv[i];
        if (s && s.k === k && s.n < max && (s.c || null) === (extra.c || null) && !s.e && !s.nm && !extra.e && !extra.nm) { const add = Math.min(n, max - s.n); s.n += add; n -= add; }
      }
    }
    for (let i = 0; i < INV && n > 0; i++) {
      if (!this.inv[i]) { const add = Math.min(n, max); this.inv[i] = { k, n: add, ...extra }; n -= add; }
    }
    G.ui && G.ui.refresh();
    return n;
  }
  count(k) { let n = 0; for (const s of this.inv) if (s && s.k === k) n += s.n; return n; }
  take(k, n) {
    for (let i = INV - 1; i >= 0 && n > 0; i--) {
      const s = this.inv[i];
      if (s && s.k === k) { const t = Math.min(n, s.n); s.n -= t; n -= t; if (!s.n) this.inv[i] = null; }
    }
    G.ui && G.ui.refresh();
  }
  useHeld(n = 1) {
    if (this.creative) return;
    const s = this.held;
    if (!s) return;
    s.n -= n;
    if (s.n <= 0) this.inv[this.sel] = null;
    G.ui.refresh();
  }
  wearHeld(amount = 1) {
    if (this.creative) return;
    const s = this.held;
    const it = s && ITEMS[s.k];
    if (!it || !it.dur) return;
    const ub = lvl(s, 'unbreak');
    if (ub && Math.random() < ub / (ub + 1)) return;
    s.d = (s.d || 0) + amount;
    if (s.d >= it.dur) { this.inv[this.sel] = null; G.sfx.play('break'); G.ui.toast(`Сломалось: ${it.name}`); }
    G.ui.refresh();
  }
  get armorPoints() { let a = 0; for (const s of this.armor) if (s) a += ITEMS[s.k].armor || 0; return a; }

  // ---------- урон и лечение ----------
  damage(n, why = '') {
    if (this.creative || this.spectator || this.dead || n <= 0) return;
    if (this.hurtT > 0 && why !== 'starve' && why !== 'drown') return;
    if (['mob', 'arrow', 'fall_no'].includes(why)) {
      n *= 1 - Math.min(0.8, this.armorPoints * 0.04);
      for (let i = 0; i < 4; i++) {
        const s = this.armor[i];
        if (!s) continue;
        const ub = lvl(s, 'unbreak');
        if (ub && Math.random() < ub / (ub + 1)) continue;
        s.d = (s.d || 0) + 1; if (s.d >= ITEMS[s.k].dur) this.armor[i] = null;
      }
    }
    // чары на одежде
    if (!['void', 'starve'].includes(why)) {
      let cut = armorLvl(this, 'prot') * 0.04;
      if (why === 'lava') cut += armorLvl(this, 'fire_prot') * 0.08;
      if (why === 'fall') cut += armorLvl(this, 'feather') * 0.12;
      n *= 1 - Math.min(0.8, cut);
    }
    this.hp = Math.max(0, this.hp - n);
    this.hurtT = 0.5;
    this.regenT = 0;
    G.sfx.play('hurt');
    G.ui.hurtFlash();
    G.ui.refresh();
    if (this.hp <= 0) this.die(why);
  }
  heal(n) { this.hp = Math.min(20, this.hp + n); G.ui.refresh(); }
  exhaust(n) { if (!this.creative && !this.spectator) this.exh += n * diff().hunger; }

  die(why) {
    this.dead = true;
    // вещи выпадают на месте
    if (G.items) {
      for (const s of [...this.inv, ...this.armor]) if (s && !lvl(s, 'curse_vanish')) G.items.drop(this.pos.x, this.pos.y + 1, this.pos.z, s, true);
    }
    this.inv.fill(null); this.armor.fill(null);
    this.xp = 0; this.level = 0;
    const msg = { fall: 'упал с высоты', lava: 'искупался в лаве', drown: 'утонул', starve: 'умер от голода', mob: 'побеждён', cactus: 'укололся о кактус', void: 'выпал из мира', anvil: 'раздавлен наковальней', explode: 'взорвался' }[why] || 'погиб';
    G.ui.showDeath(msg);
    if (G.net) G.net.chatSystem(`${G.settings.nick || 'Игрок'} ${msg}`);
  }
  respawn() {
    this.dead = false;
    this.hp = 20; this.food = 20; this.sat = 5; this.air = 10;
    this.vel.set(0, 0, 0);
    const sp = this.spawn || G.meta.spawn;
    if (G.dim !== 'overworld') G.changeDim('overworld', sp);
    else this.pos.set(sp.x, sp.y, sp.z);
    this.fallStart = null;
    G.ui.refresh();
  }

  // ---------- каждый кадр ----------
  update(dt, inp) {
    const w = G.world;
    if (this.dead) return;
    if (!w.loaded(this.pos.x, this.pos.z)) return; // ждём, пока загрузится земля
    this.yaw -= inp.lookX; this.pitch -= inp.lookY;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
    const t = touching(w, this);
    this.inWater = t.water; this.inLava = t.lava;
    const headIn = t.head && t.head.liquid;
    this.headInWater = headIn && !t.head.lava;

    // режимы движения
    this.sneak = inp.sneak && !this.flying;
    if (inp.flyToggle && this.creative) { this.flying = !this.flying; this.vel.y = 0; }
    if (this.spectator) this.flying = true;
    else if (!this.creative) this.flying = false;
    const fwd = inp.moveY, side = inp.moveX;
    this.sprint = (inp.sprint || this.sprint) && fwd > 0.5 && !this.sneak && (this.food > 6 || this.creative);
    if (fwd <= 0.1) this.sprint = false;
    const boots = this.armor[3];
    let speed = this.flying ? (this.sprint ? 21 : 10.9) : this.sneak ? 1.3 * (1 + 0.45 * lvl(this.armor[2], 'swift_sneak')) : this.sprint ? 5.6 : 4.3;
    if (this.inWater || this.inLava) speed *= this.inLava ? 0.4 : 0.55 + 0.15 * lvl(boots, 'depth');
    const soul = lvl(boots, 'soul_speed');
    if (soul && t.feet && (t.feet.key === 'soul_sand' || t.feet.key === 'soul_soil')) speed *= 1 + 0.3 * soul;
    else speed *= t.slow;
    // ледоход: вода под ногами замерзает
    const fw = lvl(boots, 'frost');
    if (fw && this.onGround && !this.inWater) {
      const r = 1 + fw, fx = Math.floor(this.pos.x), fz = Math.floor(this.pos.z), fy = Math.floor(this.pos.y) - 1;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r && w.get(fx + dx, fy, fz + dz) === BY_KEY.water.id && w.get(fx + dx, fy + 1, fz + dz) === 0) w.set(fx + dx, fy, fz + dz, BY_KEY.ice.id);
    }
    if (t.web) { this.vel.y = Math.max(-1.2, Math.min(this.vel.y, 1.2)); this.fallStart = null; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tx = (-sin * fwd + cos * side) * speed, tz = (-cos * fwd - sin * side) * speed;
    const ctl = this.onGround || this.flying || this.inWater ? 14 : 3;
    const k = 1 - Math.exp(-dt * ctl);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;

    if (this.flying) {
      const vy = (inp.jump ? 1 : 0) - (inp.sneak || inp.down ? 1 : 0);
      this.vel.y += (vy * 9 - this.vel.y) * (1 - Math.exp(-dt * 10));
    } else if (this.inWater || this.inLava) {
      this.vel.y -= 9 * dt;
      this.vel.y *= Math.exp(-dt * 3);
      if (inp.jump) this.vel.y = Math.min(this.vel.y + 30 * dt, 3.2);
      this.fallStart = null;
    } else {
      this.vel.y -= 30 * dt;
      if (this.vel.y < -60) this.vel.y = -60;
      if (inp.jump && this.onGround) { this.vel.y = 8.6; this.exhaust(this.sprint ? 0.2 : 0.05); if (this.sprint) { this.vel.x *= 1.25; this.vel.z *= 1.25; } }
    }
    // лестница: вперёд или прыжок — лезем вверх, присел — висим
    if (t.climb && !this.flying) {
      this.fallStart = null;
      if (fwd > 0.1 || inp.jump) this.vel.y = 3.2;
      else if (this.sneak) this.vel.y = 0;
      else this.vel.y = Math.max(this.vel.y, -2.4);
    }
    // автопрыжок на телефоне
    const prevX = this.pos.x, prevZ = this.pos.z;
    const vyBefore = this.vel.y;
    move(w, this, dt, { sneak: this.sneak, step: this.flying ? 0 : 0.6 });
    // блок слизи подбрасывает
    if (this.onGround && vyBefore < -4 && !this.sneak && BLOCKS[w.get(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.05), Math.floor(this.pos.z))].bounce) {
      this.vel.y = -vyBefore * 0.82; this.onGround = false; this.fallStart = null; G.sfx.play('bounce');
    }
    if (inp.autoJump && this.hitWall && this.onGround && !this.flying && (Math.abs(fwd) + Math.abs(side)) > 0.3) this.vel.y = 8.6;
    if (this.flying && this.onGround) this.flying = false;

    // шаги
    const moved = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
    if (this.onGround) {
      this.walkDist += moved;
      this.stepDist += moved;
      if (this.stepDist > (this.sprint ? 2.2 : 1.7)) { this.stepDist = 0; if (t.feet) G.sfx.play('step', t.feet.sound); }
      if (this.sprint) this.exhaust(moved * 0.1);
    }

    // падение
    if (!this.onGround && !this.flying && !this.inWater) {
      if (this.fallStart === null || this.pos.y > this.fallStart) this.fallStart = this.pos.y;
    } else {
      if (this.fallStart !== null && this.onGround) {
        const d = this.fallStart - this.pos.y;
        if (d > 3.5 && !this.inWater) this.damage(Math.floor(d - 3), 'fall');
      }
      this.fallStart = this.onGround || this.inWater || this.flying ? null : this.fallStart;
    }
    if (this.pos.y < -20) { this.damage(100, 'void'); this.pos.y = -20; }

    // лава, кактус, магма
    if (this.inLava) { this.lavaT += dt; if (this.lavaT > 0.5) { this.lavaT = 0; this.damage(4, 'lava'); } }
    if (t.hurt && !this.sneak) { this.lavaT += dt; if (this.lavaT > 0.6) { this.lavaT = 0; this.damage(t.hurt, 'cactus'); } }
    // воздух под водой
    if (this.headInWater && !this.creative) {
      this.airT += dt;
      if (this.airT > 1.5 * (1 + lvl(this.armor[0], 'breath'))) { this.airT = 0; if (this.air > 0) this.air--; else this.damage(2, 'drown'); G.ui.refresh(); }
    } else if (this.air < 10) { this.airT += dt; if (this.airT > 0.3) { this.airT = 0; this.air++; G.ui.refresh(); } }

    // голод и здоровье
    if (!this.creative) {
      if (this.exh >= 4) { this.exh -= 4; if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else this.food = Math.max(0, this.food - 1); G.ui.refresh(); }
      this.regenT += dt;
      if (this.food >= 18 && this.hp < 20 && this.regenT > 3) { this.regenT = 0; this.heal(1); this.exhaust(1.5); }
      if (this.food === 0) { this.starveT += dt; if (this.starveT > 4) { this.starveT = 0; if (this.hp > diff().starve) this.damage(1, 'starve'); } }
      this.exhaust(dt * 0.004);
    }
    this.hurtT = Math.max(0, this.hurtT - dt);

    // портал
    if (t.portal) { this.portalT += dt; G.ui.portalGlow(Math.min(1, this.portalT / 2)); if (this.portalT > 2) { this.portalT = -3; G.travelPortal(); } }
    else if (this.portalT > 0) { this.portalT = 0; G.ui.portalGlow(0); }
    else if (this.portalT < 0) this.portalT = Math.min(0, this.portalT + dt);

    if (!this.spectator) this.act(dt, inp);
  }

  eyePos() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.sneak ? this.eye - 0.15 : this.eye), this.pos.z); }
  lookDir() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  // ---------- ломать / ставить / бить / есть ----------
  act(dt, inp) {
    const w = G.world;
    this.cool = Math.max(0, this.cool - dt);
    this.swing = Math.max(0, this.swing - dt * 3);
    const eye = this.eyePos(), dir = this.lookDir();
    const it = this.heldItem;
    const reach = this.creative ? 6 : 5;
    const hit = w.raycast(eye, dir, reach);
    const mobHit = G.mobs ? G.mobs.raycast(eye, dir, 3.5 + (it && it.tool && it.tool.reach || 0)) : null;
    const target = mobHit && (!hit || mobHit.t < hit.t) ? null : hit;
    G.ui.setTarget(target);

    // удар по животному/монстру
    if (inp.attackPressed && mobHit && (!hit || mobHit.t < hit.t)) {
      if (this.cool <= 0) {
        const s = this.held;
        const m = mobHit.mob;
        let dmg = it && it.tool ? it.tool.dmg : 1;
        const sh = lvl(s, 'sharp'); if (sh) dmg += 0.5 * sh + 0.5;
        if (m.kind === 'shadow' || m.kind === 'guardian') dmg += 2.5 * lvl(s, 'smite');
        if (m.kind === 'firefly') dmg += 2.5 * lvl(s, 'bane');
        dmg += 2.5 * lvl(s, 'impale');
        const opt = { kb: lvl(s, 'knock'), fire: lvl(s, 'fire'), loot: lvl(s, 'loot') };
        G.mobs.hit(m, dmg * (this.fallStart !== null && this.vel.y < 0 ? 1.5 : 1), dir, opt);
        const sw = lvl(s, 'sweep');
        if (it && it.tool && it.tool.type === 'sword') {
          for (const o of [...G.mobs.list]) if (o !== m && o.pos.distanceTo(m.pos) < 2 && o.k.hostile) G.mobs.hit(o, 1 + dmg * (sw ? sw / (sw + 1) : 0.1), dir, opt);
        }
        this.cool = 0.35; this.swing = 1;
        this.exhaust(0.1);
        if (it && it.tool) this.wearHeld(1);
      }
      this.breakP = 0;
      return;
    }

    // ломаем
    if (inp.attack && target) {
      const same = this.breakTarget && this.breakTarget.x === target.x && this.breakTarget.y === target.y && this.breakTarget.z === target.z;
      if (!same) { this.breakTarget = target; this.breakP = 0; }
      const b = target.b;
      if (this.creative) {
        if (this.cool <= 0) { this.breakBlock(target, false); this.cool = 0.2; }
      } else {
        const bt = this.breakTime(b, it);
        if (bt < Infinity) {
          this.breakP += dt / bt;
          this.swing = Math.max(this.swing, 0.6);
          if (Math.random() < dt * 6) G.sfx.play('hit', b.sound);
          if (this.breakP >= 1) { this.breakBlock(target, true); this.breakP = 0; this.breakTarget = null; this.cool = 0.15; }
        }
      }
    } else { this.breakP = 0; this.breakTarget = null; }
    G.ui.setBreak(this.breakTarget ? this.breakP : 0, this.breakTarget);

    // правая кнопка: есть (держать), ставить, пользоваться
    if (inp.use && it && it.food !== undefined && it.cat === 'food' && (this.food < 20 || it.heal || this.creative)) {
      this.eatT += dt;
      if (Math.random() < dt * 8) G.sfx.play('eat');
      if (this.eatT > 1.4) { this.eatT = 0; this.eat(it); }
      return;
    }
    this.eatT = 0;
    if (inp.usePressed || (inp.use && this.useT <= 0 && this.creative)) {
      this.useT = 0.22;
      this.use(target, it, mobHit, eye, dir);
    }
    this.useT -= dt;
  }

  breakTime(b, it) {
    if (b.hard === Infinity) return Infinity;
    let t = b.hard * 1.5;
    const tool = it && it.tool;
    const ef = lvl(this.held, 'eff');
    if (tool && b.tool && tool.type === b.tool) t /= tool.speed + (ef ? ef * ef + 1 : 0);
    else if (ef) t /= 1 + ef * 0.5;
    if (tool && tool.type === 'sword' && b.leaves) t /= 4;
    if (b.tier && !(tool && tool.type === 'pick' && tool.tier >= b.tier)) t *= 3.3;
    if (this.inWater && this.headInWater && !lvl(this.armor[0], 'aqua')) t *= 4;
    return Math.max(0.05, t);
  }

  breakBlock(h, drop) {
    const w = G.world, b = h.b;
    const it = this.heldItem;
    w.set(h.x, h.y, h.z, 0);
    // дверь — сразу обе половинки
    if (b.door) { const oy = b.door === 'lo' ? 1 : -1; if (BLOCKS[w.get(h.x, h.y + oy, h.z)].door) w.set(h.x, h.y + oy, h.z, 0); }
    // вода затекает в дыру, если рядом вода
    if (b.id !== BY_KEY.water.id) {
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) {
        if (w.get(h.x + dx, h.y + dy, h.z + dz) === BY_KEY.water.id && h.y <= 44 + (G.dim === 'overworld' ? 0 : -100)) { w.set(h.x, h.y, h.z, BY_KEY.water.id); break; }
      }
    }
    G.sfx.play('break', b.sound);
    G.ui.particles(h.x + 0.5, h.y + 0.5, h.z + 0.5, b);
    this.swing = 1;
    this.exhaust(0.005);
    if (drop) {
      const tool = it && it.tool;
      const ok = !b.tier || (tool && tool.type === 'pick' && tool.tier >= b.tier);
      if (ok) {
        const drops = [];
        if (b.leaves) {
          if (Math.random() < 0.06 && b.key === 'oak_leaves') drops.push(['apple', 1]);
          if (Math.random() < 0.05) drops.push(['stick', 1]);
          if (tool && tool.type === 'sword' && Math.random() < 0.3) drops.push([b.key, 1]);
        } else if (b.key === 'tall_grass' || b.key === 'fern') {
          if (Math.random() < 0.14) drops.push(['seeds', 1]);
        } else if (b.key === 'melon') drops.push(['melon_slice', 3 + (Math.random() * 5 | 0)]);
        else if (b.crop) { const st = h.v >> 12; if (st >= 3) { drops.push(['wheat', 1]); drops.push(['seeds', 1 + (Math.random() * 3 | 0)]); } else drops.push(['seeds', 1]); }
        else if (b.key === 'gravel' && Math.random() < 0.1) drops.push(['flint', 1]);
        else if (b.drop) drops.push([b.drop, b.dropN ? b.dropN[0] + (Math.random() * (b.dropN[1] - b.dropN[0] + 1) | 0) : b.drop === 'copper' ? 1 + (Math.random() * 3 | 0) : b.drop === 'lapis' ? 4 + (Math.random() * 5 | 0) : 1]);
        const held = this.held;
        if (lvl(held, 'silk') && ITEMS[b.key] && !b.crop && b.drop !== b.key) { drops.length = 0; drops.push([b.key, 1]); }
        else if (lvl(held, 'fortune') && b.xp) for (const d of drops) d[1] *= Math.max(1, Math.floor(Math.random() * (lvl(held, 'fortune') + 2)));
        for (const [k, n] of drops) G.items.drop(h.x + 0.5, h.y + 0.5, h.z + 0.5, { k, n });
        if (b.xp && !lvl(this.held, 'silk')) G.items.orb(h.x + 0.5, h.y + 0.5, h.z + 0.5, b.xp + (Math.random() * 2 | 0));
      }
      if (b.chest) for (const s of w.chest(h.x, h.y, h.z)) if (s) G.items.drop(h.x + 0.5, h.y + 0.5, h.z + 0.5, s);
      if (tool) this.wearHeld(1);
    }
  }

  eat(it) {
    this.food = Math.min(20, this.food + it.food);
    this.sat = Math.min(this.food, this.sat + it.food * 0.6);
    if (it.heal) this.heal(it.heal);
    if (it.key === 'mushroom_soup') { this.useHeld(); this.give('stick', 0); } else this.useHeld();
    G.sfx.play('burp');
    G.ui.refresh();
  }

  use(h, it, mobHit, eye, dir) {
    const w = G.world;
    // животные: покрасить пушка
    if (mobHit && (!h || mobHit.t < h.t)) {
      if (G.mobs.use(mobHit.mob, it, this)) return;
    }
    // копьё с чаром «Тягун» в воде — рывок вперёд
    const rip = lvl(this.held, 'riptide');
    if (rip && it && it.tool && it.tool.throwable && this.inWater) {
      this.vel.copy(dir).multiplyScalar(10 + 5 * rip); this.fallStart = null; this.swing = 1; G.sfx.play('throw'); this.wearHeld(1);
      return;
    }
    // копьё можно бросить
    if (it && it.tool && it.tool.throwable && (!h || h.t > 3)) {
      G.items.throwSpear(this, it, eye, dir);
      return;
    }
    if (it && it.use === 'portal' && h) { G.buildPortal(h); this.useHeld(); return; }
    if (!h) return;
    const b = h.b;
    // яйцо призыва: по клетке призыва — меняет, кого она зовёт; по земле — появляется существо
    if (it && it.use === 'egg') {
      if (b.spawner) { w.set(h.x, h.y, h.z, b.id, G.spawners.kindIndex(it.mob)); G.ui.toast('Клетка теперь призывает: ' + G.spawners.kindName(it.mob)); if (!this.creative) this.useHeld(); return; }
      const sx = h.x + h.nx + 0.5, sy = h.y + h.ny + (h.ny < 0 ? -1 : 0), sz = h.z + h.nz + 0.5;
      G.mobs.spawn(it.mob, sx, sy, sz);
      G.sfx.play('pop'); this.swing = 1;
      if (!this.creative) this.useHeld();
      return;
    }
    // огниво — поджечь динамит
    if (it && it.use === 'ignite' && b.tnt) { w.set(h.x, h.y, h.z, 0); G.tnt.prime(h.x, h.y, h.z, 4); this.wearHeld(1); this.swing = 1; return; }
    if (!this.sneak || !it) {
      if (b.door) {
        if (b.key.startsWith('iron')) { G.ui.toast('Железную дверь рукой не открыть'); return; }
        const lo = b.door === 'lo' ? h.y : h.y - 1;
        const nst = (h.v >> 12) ^ 4;
        for (const yy of [lo, lo + 1]) { const v = w.getV(h.x, yy, h.z); if (BLOCKS[v & 4095].door) w.set(h.x, yy, h.z, v & 4095, ((v >> 12) & 3) | (nst & 4)); }
        G.sfx.play('place', 'wood'); this.swing = 1; return;
      }
      if (b.note) { const p = ((h.v >> 12) + 1) % 16; w.set(h.x, h.y, h.z, b.id, p); G.sfx.note(p); G.ui.toast('Нота ' + (p + 1) + ' из 16', 900); this.swing = 1; return; }
      if (b.jukebox) { G.sfx.melody(); G.ui.toast('Проигрыватель играет мелодию', 1400); this.swing = 1; return; }
    }
    // блоки, которыми пользуются
    if (!this.sneak || !it) {
      if (b.station) { G.ui.openStation(b.station, h); return; }
      if (b.stand) { G.ui.openStand(h.x, h.y, h.z); return; }
      if (b.chest) { G.ui.openChest(h.x, h.y, h.z); return; }
    }
    // инструменты
    if (it && it.tool) {
      if (it.tool.type === 'hoe' && (b.key === 'grass' || b.key === 'dirt' || b.key === 'coarse_dirt') && w.get(h.x, h.y + 1, h.z) === 0) {
        w.set(h.x, h.y, h.z, BY_KEY.farmland.id); G.sfx.play('place', 'dirt'); this.wearHeld(); this.swing = 1; return;
      }
      if (it.tool.type === 'axe') {
        const strip = b.key.endsWith('_log') && !b.key.startsWith('stripped_') ? 'stripped_' + b.key : b.key === 'bamboo_block' ? 'stripped_bamboo_block' : null;
        const un = unageKey(b.key);
        const nk = strip || (b.key.includes('copper') && un);
        if (nk && BY_KEY[nk]) { w.set(h.x, h.y, h.z, BY_KEY[nk].id, h.v >> 12); G.sfx.play('place', 'wood'); this.wearHeld(); this.swing = 1; return; }
      }
    }
    // семена на грядку
    if (it && it.plant && b.key === 'farmland' && w.get(h.x, h.y + 1, h.z) === 0) {
      w.set(h.x, h.y + 1, h.z, BY_KEY.wheat_crop.id, 0); this.useHeld(); G.sfx.play('place', 'grass'); return;
    }
    // ставим блок
    if (!it || it.block === undefined) return;
    const nb = BLOCKS[it.block];
    let x = h.x, y = h.y, z = h.z;
    const replaceable = (bb) => bb.id === 0 || bb.liquid || bb.key === 'tall_grass' || bb.key === 'fern';
    if (!replaceable(b)) { x += h.nx; y += h.ny; z += h.nz; }
    if (y < 0 || y >= H) return;
    const cur = BLOCKS[w.get(x, y, z)];
    if (!replaceable(cur)) return;
    if ((nb.shape === 'cross' || nb.shape === 'torch') && !BLOCKS[w.get(x, y - 1, z)].solid) return;
    if (nb.solid && this.intersects(x, y, z)) return;
    if (nb.solid && G.mobs && G.mobs.blocking(x, y, z)) return;
    const st = this.placeState(nb, h);
    if (nb.door) {
      const top = BY_KEY[nb.key + '_top'];
      if (!top || !replaceable(BLOCKS[w.get(x, y + 1, z)]) || this.intersects(x, y + 1, z)) return;
      w.set(x, y, z, nb.id, st); w.set(x, y + 1, z, top.id, st);
      G.sfx.play('place', nb.sound); this.swing = 1; this.useHeld();
      return;
    }
    if (nb.shape === 'ladder' && h.ny !== 0 && !BLOCKS[w.get(x + [0, 1, 0, -1][st], y, z + [-1, 0, 1, 0][st])].solid) return;
    w.set(x, y, z, nb.id, st);
    if (nb.sponge) G.soak(x, y, z);
    G.sfx.play('place', nb.sound);
    this.swing = 1;
    this.useHeld();
  }

  placeState(b, h) {
    const yaw = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // куда смотрим: 0 -z, 1 +x, 2 +z, 3 -x
    const look = Math.round(-yaw / (Math.PI / 2) + 4) % 4;
    const fy = h.py - Math.floor(h.py);
    const upper = h.ny === -1 || (h.ny === 0 && fy > 0.5);
    if (b.shape === 'stairs') return look | (upper ? 4 : 0);
    if (b.shape === 'slab') return upper ? 1 : 0;
    if (b.shape === 'ladder') return h.nz === 1 ? 0 : h.nx === -1 ? 1 : h.nz === -1 ? 2 : h.nx === 1 ? 3 : look;
    if (b.shape === 'door') return look;
    if (b.rot === 'axis') return h.nx ? 1 : h.nz ? 2 : 0;
    if (b.rot === 'facing') return (look + 2) % 4;
    return 0;
  }

  intersects(x, y, z) {
    const p = this.pos;
    return p.x + this.hw > x && p.x - this.hw < x + 1 && p.z + this.hw > z && p.z - this.hw < z + 1 && p.y + this.h > y && p.y < y + 1;
  }

  // «Починка опытом»: опыт сначала чинит вещи с этим чаром
  mend(n) {
    for (const s of [this.held, ...this.armor]) {
      if (!n || !s || !s.d || !lvl(s, 'mending')) continue;
      const fix = Math.min(s.d, n * 2);
      s.d -= fix; n -= Math.ceil(fix / 2);
      if (!s.d) delete s.d;
    }
    G.ui.refresh();
    return n;
  }
  addXp(n) {
    this.xp += n;
    let need = 7 + this.level * 2;
    while (this.xp >= need) { this.xp -= need; this.level++; need = 7 + this.level * 2; G.sfx.play('level'); }
    G.ui.refresh();
  }
}
void DAY_LEN;
