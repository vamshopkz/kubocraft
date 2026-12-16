// Игрок: движение, здоровье, голод, воздух, инвентарь, одежда, ломание и установка блоков.
import * as THREE from 'three';
import { G, DAY_LEN } from './g.js?v=0.4.1';
import { BLOCKS, BY_KEY, ITEMS } from './blocks.js?v=0.4.1';
import { move, touching } from './physics.js?v=0.4.1';
import { unageKey } from './world.js?v=0.4.1';
import { H } from './worldgen.js?v=0.4.1';
import { lvl, armorLvl, armorMax } from './enchant.js?v=0.4.1';
import { addFx, fxL, tickFx, clearFx } from './effects.js?v=0.4.1';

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
    this.fx = {}; this.fxT = {}; this.drinkT = 0; this.throwT = 0;
  }

  get held() { return this.inv[this.sel]; }
  get heldItem() { const s = this.inv[this.sel]; return s ? ITEMS[s.k] : null; }
  get creative() { return this.mode === 'creative'; }
  get spectator() { return this.mode === 'spectator'; }

  save() {
    return {
      pos: this.pos.toArray(), yaw: this.yaw, pitch: this.pitch, mode: this.mode, hp: this.hp, food: this.food, sat: this.sat,
      air: this.air, xp: this.xp, level: this.level, inv: this.inv, armor: this.armor, sel: this.sel, spawn: this.spawn, flying: this.flying, enchSeed: this.enchSeed, fx: this.fx,
    };
  }
  load(s) {
    if (!s) return;
    this.pos.fromArray(s.pos); this.yaw = s.yaw; this.pitch = s.pitch;
    for (const k of ['mode', 'hp', 'food', 'sat', 'air', 'xp', 'level', 'sel', 'spawn', 'flying', 'enchSeed', 'fx']) if (s[k] !== undefined) this[k] = s[k];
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
    if (this.hurtT > 0 && !['starve', 'drown', 'poison', 'wither', 'magic', 'pearl'].includes(why)) return;
    if (why === 'lava' && fxL(this, 'fire_res')) return;
    const res = fxL(this, 'resist');
    if (res && why !== 'void') n *= Math.max(0, 1 - 0.2 * res);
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
    // поглощение — запасные сердечки
    if (this.absorb > 0) { const a = Math.min(this.absorb, n); this.absorb -= a; n -= a; }
    this.hp = Math.max(0, this.hp - n);
    this.hurtT = ['poison', 'wither', 'magic'].includes(why) ? this.hurtT : 0.5;
    // тотем бессмертия в руке спасает от смерти
    if (this.hp <= 0 && why !== 'void') {
      const ti = this.inv[this.sel] && this.inv[this.sel].k === 'totem' ? this.sel : this.inv.findIndex((x, i) => i < 9 && x && x.k === 'totem');
      if (ti >= 0) {
        this.inv[ti] = null;
        this.hp = 1; clearFx(this);
        addFx(this, 'regen', 2, 45); addFx(this, 'fire_res', 1, 40); this.absorb = 4;
        G.ui.toast('Тотем бессмертия спас тебя!', 2500); G.sfx.play('level');
        G.ui.particles(this.pos.x, this.pos.y + 1, this.pos.z, BLOCKS[BY_KEY.gold_block ? BY_KEY.gold_block.id : 1]);
        G.ui.refresh();
        return;
      }
    }
    this.regenT = 0;
    G.sfx.play('hurt');
    G.ui.hurtFlash();
    G.ui.refresh();
    if (this.hp <= 0) this.die(why);
  }
  heal(n) { this.hp = Math.min(20, this.hp + n); G.ui.refresh(); }
  // как зелья и яды действуют на игрока (k — сила брызг: чем ближе, тем сильнее)
  fxHooks(k = 1) {
    return {
      heal: (n) => this.heal(n * k),
      hurt: (n, why) => this.damage(n * k, why || 'magic'),
      hp: () => this.hp,
      changed: () => G.ui.refresh(),
    };
  }
  get fxFire() { return fxL(this, 'fire_res') > 0; }
  // ночное зрение: от зелья или от шлема с чаром «Ночной глаз»
  get nightVision() { return fxL(this, 'night') > 0 || lvl(this.armor[0], 'night_eye') > 0; }
  exhaust(n) { if (!this.creative && !this.spectator) this.exh += n * diff().hunger; }

  die(why) {
    this.dead = true;
    // вещи выпадают на месте
    if (G.items) {
      for (const s of [...this.inv, ...this.armor]) if (s && !lvl(s, 'curse_vanish')) G.items.drop(this.pos.x, this.pos.y + 1, this.pos.z, s, true);
    }
    this.inv.fill(null); this.armor.fill(null);
    this.xp = 0; this.level = 0;
    clearFx(this); this.absorb = 0;
    const msg = { magic: 'погиб от колдовства', poison: 'отравился', wither: 'иссох', pearl: 'неудачно телепортировался', fall: 'упал с высоты', lava: 'искупался в лаве', drown: 'утонул', starve: 'умер от голода', mob: 'побеждён', cactus: 'укололся о кактус', void: 'выпал из мира', anvil: 'раздавлен наковальней', explode: 'взорвался' }[why] || 'погиб';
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
    if (!this.flying) speed *= (1 + 0.2 * fxL(this, 'speed')) * Math.max(0.1, 1 - 0.15 * fxL(this, 'slow'));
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
      const lev = fxL(this, 'levitate');
      if (lev) { this.vel.y = 0.9 * lev + 0.5; this.fallStart = null; }
      else if (fxL(this, 'slow_fall') && this.vel.y < -2) { this.vel.y = -2; this.fallStart = null; }
      if (inp.jump && this.onGround) { this.vel.y = 8.6 + 1.6 * fxL(this, 'jump'); this.exhaust(this.sprint ? 0.2 : 0.05); if (this.sprint) { this.vel.x *= 1.25; this.vel.z *= 1.25; } }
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
        if (d > 3.5 + fxL(this, 'jump') && !this.inWater) this.damage(Math.floor(d - 3 - fxL(this, 'jump')), 'fall');
      }
      this.fallStart = this.onGround || this.inWater || this.flying ? null : this.fallStart;
    }
    if (this.pos.y < -20) { this.damage(100, 'void'); this.pos.y = -20; }

    // лава, кактус, магма
    if (this.inLava) { this.lavaT += dt; if (this.lavaT > 0.5) { this.lavaT = 0; this.damage(4, 'lava'); } }
    if (t.hurt && !this.sneak) { this.lavaT += dt; if (this.lavaT > 0.6) { this.lavaT = 0; this.damage(t.hurt, 'cactus'); } }
    // воздух под водой
    if (this.headInWater && !this.creative && !fxL(this, 'water_br')) {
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
      if (fxL(this, 'hunger')) this.exhaust(dt * 0.1 * fxL(this, 'hunger'));
    }
    // зелья, яды, иссушение
    tickFx(this, dt, this.fxHooks());
    this.throwT = Math.max(0, this.throwT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);

    // портал
    if (t.endPortal && G.ender) { if (this.portalT >= 0) { this.portalT = -3; G.ender.travel(); } }
    else if (t.portal) { this.portalT += dt; G.ui.portalGlow(Math.min(1, this.portalT / 2)); if (this.portalT > 2) { this.portalT = -3; G.travelPortal(); } }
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

    // удар по снаряду: огненный шар Плаксы можно отбить
    if (inp.attackPressed && G.shots && this.cool <= 0 && G.shots.deflect(eye, dir)) { this.swing = 1; this.cool = 0.35; return; }
    // удар по животному/монстру
    if (inp.attackPressed && mobHit && (!hit || mobHit.t < hit.t)) {
      if (this.cool <= 0) {
        const s = this.held;
        const m = mobHit.mob;
        let dmg = it && it.tool ? it.tool.dmg : 1;
        const sh = lvl(s, 'sharp'); if (sh) dmg += 0.5 * sh + 0.5;
        if (m.k.undead) dmg += 2.5 * lvl(s, 'smite');
        if (['spider', 'cave_spider', 'silverfish', 'endermite', 'bee', 'firefly'].includes(m.kind)) dmg += 2.5 * lvl(s, 'bane');
        if (m.k.swim || m.k.fish || m.k.uwater) dmg += 2.5 * lvl(s, 'impale');
        dmg += 3 * fxL(this, 'strength') - 4 * fxL(this, 'weak');
        dmg += lvl(s, 'cleave');
        dmg = Math.max(0.5, dmg);
        // копьё с «Выпадом» — рывок к цели
        const lu = lvl(s, 'lunge');
        if (lu && this.onGround) { this.vel.x += dir.x * (4 + 2 * lu); this.vel.z += dir.z * (4 + 2 * lu); this.vel.y = Math.max(this.vel.y, 2); }
        // меч с «Похищением жизни» лечит
        const ls = lvl(s, 'lifesteal');
        if (ls) this.heal(dmg * 0.08 * ls);
        const opt = { kb: lvl(s, 'knock') + (lvl(s, 'cleave') ? 1 : 0), fire: lvl(s, 'fire'), loot: lvl(s, 'loot') + fxL(this, 'luck'), byPlayer: true };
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

    // зелье пьют, держа правую кнопку
    if (inp.use && it && it.drink) {
      this.drinkT += dt;
      if (Math.random() < dt * 6) G.sfx.play('drink');
      if (this.drinkT > 1.6) { this.drinkT = 0; this.drink(it); }
      return;
    }
    this.drinkT = 0;
    // правая кнопка: есть (держать), ставить, пользоваться
    if (inp.use && it && it.food !== undefined && it.cat === 'food' && (this.food < 20 || it.heal || it.eatTp || this.creative)) {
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

  breakBlock(h, drop, chain = false) {
    const w = G.world, b = h.b;
    const it = this.heldItem;
    w.set(h.x, h.y, h.z, 0);
    // бамбук и тростник ломаются целиком вверх
    if (b.key === 'bamboo' || b.key === 'sugar_cane' || b.key === 'chorus_plant') {
      for (let yy = h.y + 1; yy < H && BLOCKS[w.get(h.x, yy, h.z)].id === b.id; yy++) { w.set(h.x, yy, h.z, 0); if (drop) G.items.drop(h.x + 0.5, yy + 0.5, h.z + 0.5, { k: b.drop || b.key, n: 1 }); }
    }
    // висячий мох — всё, что висит ниже
    if (b.hangs) for (let yy = h.y - 1; yy > 0 && BLOCKS[w.get(h.x, yy, h.z)].id === b.id; yy--) w.set(h.x, yy, h.z, 0);
    // камень с чешуйницей
    if (b.infested && G.mobs && !this.creative) G.mobs.spawn('silverfish', h.x + 0.5, h.y, h.z + 0.5);
    // кристалл Края взрывается
    if (b.crystal) { G.tnt.explode(h.x + 0.5, h.y + 0.5, h.z + 0.5, 3, { dmg: 0.6 }); if (G.ender) G.ender.crystalBroken(h); return; }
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
        else if (b.key === 'glowstone') drops.push(['glowstone_dust', 2 + (Math.random() * 3 | 0)]);
        else if (b.key === 'pale_oak_leaves' && Math.random() < 0.05) drops.push(['stick', 1]);
        else if (b.drop) drops.push([b.drop, b.dropN ? b.dropN[0] + (Math.random() * (b.dropN[1] - b.dropN[0] + 1) | 0) : b.drop === 'copper' ? 1 + (Math.random() * 3 | 0) : b.drop === 'lapis' ? 4 + (Math.random() * 5 | 0) : 1]);
        const held = this.held;
        if (lvl(held, 'silk') && ITEMS[b.key] && !b.crop && b.drop !== b.key) { drops.length = 0; drops.push([b.key, 1]); }
        else if (lvl(held, 'fortune') && b.xp) for (const d of drops) d[1] *= Math.max(1, Math.floor(Math.random() * (lvl(held, 'fortune') + 2)));
        // мотыга с «Урожайностью» — больше урожая
        const hv = lvl(held, 'harvest');
        if (hv && (b.crop || b.key === 'melon' || b.key === 'pumpkin' || b.key === 'hell_wart_plant')) for (const d of drops) d[1] += Math.floor(Math.random() * (hv + 1));
        // лопата с «Кладоискателем» иногда находит клад в земле, песке и гравии
        const tr = lvl(held, 'treasure');
        if (tr && b.tool === 'shovel' && Math.random() < 0.02 * tr) {
          const loot = [['gold_nugget', 3], ['iron_nugget', 4], ['emerald', 1], ['diamond', 1], ['bone', 2], ['flint', 2]].filter(([k2]) => ITEMS[k2]);
          const [k2, n2] = loot[Math.random() * loot.length | 0];
          drops.push([k2, n2]); G.ui.toast('Клад! ' + ITEMS[k2].name, 1500);
        }
        for (const [k, n] of drops) G.items.drop(h.x + 0.5, h.y + 0.5, h.z + 0.5, { k, n });
        if (b.xp && !lvl(this.held, 'silk')) G.items.orb(h.x + 0.5, h.y + 0.5, h.z + 0.5, b.xp + (Math.random() * 2 | 0));
      }
      if (b.chest) for (const s of w.chest(h.x, h.y, h.z)) if (s) G.items.drop(h.x + 0.5, h.y + 0.5, h.z + 0.5, s);
      if (tool) this.wearHeld(1);
    }
    if (!chain && it && it.tool) this.chainBreak(h, b, it, drop);
  }

  // чары, которые ломают сразу много блоков
  chainBreak(h, b, it, drop) {
    const w = G.world, held = this.held, type = it.tool.type;
    const hits = [];
    const add = (x, y, z) => { const v = w.getV(x, y, z); const bb = BLOCKS[v & 4095]; if (bb && bb.id && bb.hard !== Infinity) hits.push({ x, y, z, v, b: bb }); };
    // кирка с «Жилой» — вся жила руды
    if (type === 'pick' && lvl(held, 'vein') && b.cat === 'ores' && b.xp) {
      const seen = new Set([`${h.x},${h.y},${h.z}`]), q = [[h.x, h.y, h.z]];
      while (q.length && hits.length < 24) {
        const [x, y, z] = q.shift();
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const k = `${x + dx},${y + dy},${z + dz}`;
          if (seen.has(k)) continue; seen.add(k);
          if (w.get(x + dx, y + dy, z + dz) === b.id) { add(x + dx, y + dy, z + dz); q.push([x + dx, y + dy, z + dz]); }
        }
      }
    }
    // топор с «Лесорубом» — всё дерево
    if (type === 'axe' && lvl(held, 'timber') && b.tags.includes('log') && !b.key.startsWith('stripped')) {
      const seen = new Set([`${h.x},${h.y},${h.z}`]), q = [[h.x, h.y, h.z]];
      while (q.length && hits.length < 96) {
        const [x, y, z] = q.shift();
        for (let dy = 0; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy && !dz) continue;
          const k = `${x + dx},${y + dy},${z + dz}`;
          if (seen.has(k)) continue; seen.add(k);
          if (w.get(x + dx, y + dy, z + dz) === b.id) { add(x + dx, y + dy, z + dz); q.push([x + dx, y + dy, z + dz]); }
        }
      }
    }
    // лопата с «Широким копком» — квадрат 3×3
    if (type === 'shovel' && lvl(held, 'dig_wide') && b.tool === 'shovel') {
      const ax = Math.abs(h.nx) ? 'x' : Math.abs(h.ny) ? 'y' : 'z';
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
        if (!a && !c) continue;
        const [x, y, z] = ax === 'x' ? [h.x, h.y + a, h.z + c] : ax === 'y' ? [h.x + a, h.y, h.z + c] : [h.x + a, h.y + c, h.z];
        const bb = BLOCKS[w.get(x, y, z)];
        if (bb.tool === 'shovel') add(x, y, z);
      }
    }
    for (const t of hits) { if (!this.held) break; this.breakBlock(t, drop, true); }
  }

  // плод хоруса — прыжок в случайное место рядом
  chorusTp() {
    const w = G.world;
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(this.pos.x + (Math.random() - 0.5) * 16), z = Math.floor(this.pos.z + (Math.random() - 0.5) * 16);
      for (let y = Math.min(H - 2, Math.floor(this.pos.y) + 8); y > Math.floor(this.pos.y) - 8 && y > 1; y--) {
        if (BLOCKS[w.get(x, y - 1, z)].solid && !BLOCKS[w.get(x, y, z)].solid && !BLOCKS[w.get(x, y + 1, z)].solid) {
          this.pos.set(x + 0.5, y, z + 0.5); this.vel.set(0, 0, 0); this.fallStart = null; G.sfx.play('teleport'); return;
        }
      }
    }
  }

  // костная мука
  boneMeal(h) {
    const w = G.world, b = h.b;
    if (b.crop) { w.set(h.x, h.y, h.z, b.id, Math.min(3, (h.v >> 12) + 1 + (Math.random() * 2 | 0))); G.ui.particles(h.x + 0.5, h.y + 0.5, h.z + 0.5, BLOCKS[BY_KEY.grass.id]); return true; }
    if (b.key === 'bamboo' || b.key === 'sugar_cane') {
      let y = h.y; while (BLOCKS[w.get(h.x, y + 1, h.z)].id === b.id) y++;
      const n = b.key === 'bamboo' ? 2 : 1;
      for (let k = 1; k <= n; k++) if (w.get(h.x, y + k, h.z) === 0 && y + k - h.y < 14) w.set(h.x, y + k, h.z, b.id);
      return true;
    }
    if (b.key === 'grass' || b.key === 'moss' || b.key === 'pale_moss_block') {
      const flowers = b.key === 'pale_moss_block' ? ['pale_moss_carpet', 'eyeblossom'] : ['tall_grass', 'tall_grass', 'tall_grass', 'dandelion', 'poppy', 'daisy'].filter((k) => BY_KEY[k]);
      for (let i = 0; i < 14; i++) {
        const x = h.x + Math.round((Math.random() - 0.5) * 6), z = h.z + Math.round((Math.random() - 0.5) * 6);
        if (w.get(x, h.y, z) === b.id && w.get(x, h.y + 1, z) === 0) w.set(x, h.y + 1, z, BY_KEY[flowers[Math.random() * flowers.length | 0]].id);
      }
      return true;
    }
    return false;
  }

  // призыв: Визор (песок душ буквой Т + 3 черепа), железный голем (железо буквой Т + тыква), снеговик (2 снега + тыква)
  summonCheck(x, y, z, key) {
    const w = G.world;
    const k = (dx, dy, dz) => BLOCKS[w.get(x + dx, y + dy, z + dz)].key;
    const clear = (cells) => { for (const [dx, dy, dz] of cells) w.set(x + dx, y + dy, z + dz, 0); };
    if (key === 'carved_pumpkin') {
      if (k(0, -1, 0) === 'snow' && k(0, -2, 0) === 'snow') { clear([[0, 0, 0], [0, -1, 0], [0, -2, 0]]); G.mobs.spawn('snow_golem', x + 0.5, y - 2, z + 0.5); G.sfx.play('pop'); return; }
      if (k(0, -1, 0) === 'iron_block' && k(0, -2, 0) === 'iron_block') {
        for (const [ax, az] of [[1, 0], [0, 1]]) if (k(ax, -1, az) === 'iron_block' && k(-ax, -1, -az) === 'iron_block') {
          clear([[0, 0, 0], [0, -1, 0], [0, -2, 0], [ax, -1, az], [-ax, -1, -az]]); G.mobs.spawn('iron_golem', x + 0.5, y - 2, z + 0.5); G.sfx.play('golem'); G.ui.toast('Появился железный голем!', 2000); return;
        }
      }
      return;
    }
    if (key !== 'wither_skull') return;
    // этот череп может быть любым из трёх наверху
    for (const [ax, az] of [[1, 0], [0, 1]]) for (const o of [-1, 0, 1]) {
      const cx = -ax * o, cz = -az * o; // центр Т относительно черепа
      const heads = [-1, 0, 1].every((i) => k(cx + ax * i, 0, cz + az * i) === 'wither_skull');
      const arms = [-1, 0, 1].every((i) => ['soul_sand', 'soul_soil'].includes(k(cx + ax * i, -1, cz + az * i)));
      const leg = ['soul_sand', 'soul_soil'].includes(k(cx, -2, cz));
      if (heads && arms && leg) {
        const cells = [[cx, -2, cz]];
        for (const i of [-1, 0, 1]) cells.push([cx + ax * i, 0, cz + az * i], [cx + ax * i, -1, cz + az * i]);
        clear(cells);
        G.mobs.spawn('visor', x + cx + 0.5, y - 2, z + cz + 0.5, { summon: true });
        G.sfx.play('boss');
        G.ui.toast('Визор пробуждается! Беги!', 3500);
        return;
      }
    }
  }

  drink(it) {
    for (const [e, l, sec] of it.fx || []) addFx(this, e, l, sec, this.fxHooks());
    G.sfx.play('burp');
    if (!this.creative) { this.useHeld(); this.give('glass_bottle', 1); }
    if (it.fx && it.fx.length) G.ui.toast('Выпито: ' + it.name, 1500);
    G.ui.refresh();
  }

  eat(it) {
    this.food = Math.min(20, this.food + it.food);
    this.sat = Math.min(this.food, this.sat + it.food * 0.6);
    if (it.heal) this.heal(it.heal);
    for (const [e, l, sec] of it.eatFx || []) if (Math.random() < (e === 'hunger' && it.key === 'rotten_flesh' ? 0.8 : 1)) addFx(this, e, l, sec, this.fxHooks());
    if (it.key === 'golden_apple') { addFx(this, 'regen', 2, 5); this.absorb = Math.max(this.absorb || 0, 4); }
    if (it.eatTp) this.chorusTp();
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
    // Око Края: в рамку портала — вставить, иначе — бросить, и оно полетит к Крепости
    if (it && it.use === 'eye') {
      if (h && h.b.key === 'end_frame' && G.ender) { G.ender.insertEye(h); if (!this.creative) this.useHeld(); this.swing = 1; return; }
      if (this.throwT > 0) return;
      this.throwT = 0.6; G.shots.throwEye(this); this.useHeld(); this.swing = 1; return;
    }
    // бросить: жемчуг, снежок, ветряной заряд, взрывное зелье
    if (it && it.use === 'throw' && (!h || !(h.b.station || h.b.chest) || this.sneak)) {
      if (this.throwT > 0) return;
      this.throwT = it.key === 'ender_pearl' ? 1 : 0.3;
      G.shots.throwItem(this, it.shot, it); this.useHeld(); this.swing = 1; return;
    }
    // пустая бутылка — набрать воды
    if (it && it.use === 'fill') {
      for (let t = 0; t < 5; t += 0.1) {
        const q = eye.clone().addScaledVector(dir, t);
        const bb = BLOCKS[w.get(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))];
        if (bb.key === 'water') { this.useHeld(); this.give('potion_water', 1); G.sfx.play('splash'); this.swing = 1; return; }
        if (bb.solid) break;
      }
      return;
    }
    if (!h) return;
    const b = h.b;
    // яйцо призыва: по клетке призыва — меняет, кого она зовёт; по земле — появляется существо
    if (it && it.use === 'egg') {
      if (b.spawner) { G.spawners.setKind(h.x, h.y, h.z, it.mob); G.ui.toast('Клетка теперь призывает: ' + G.spawners.kindName(it.mob)); if (!this.creative) this.useHeld(); return; }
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
    // пекельный нарост сажают на песок душ
    if (it && it.use === 'wart' && b.key === 'soul_sand' && w.get(h.x, h.y + 1, h.z) === 0) {
      w.set(h.x, h.y + 1, h.z, BY_KEY.hell_wart_plant.id); this.useHeld(); G.sfx.play('place', 'grass'); this.swing = 1; return;
    }
    // костная мука: растения растут сразу
    if (it && it.use === 'grow') { if (this.boneMeal(h)) { this.useHeld(); G.sfx.play('place', 'grass'); this.swing = 1; } return; }
    // мотыга с «Широкой вспашкой» пашет сразу квадрат
    if (it && it.tool && it.tool.type === 'hoe' && lvl(this.held, 'till') && ['grass', 'dirt', 'coarse_dirt'].includes(b.key)) {
      const r = lvl(this.held, 'till');
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const k2 = BLOCKS[w.get(h.x + dx, h.y, h.z + dz)].key;
        if (['grass', 'dirt', 'coarse_dirt'].includes(k2) && w.get(h.x + dx, h.y + 1, h.z + dz) === 0) w.set(h.x + dx, h.y, h.z + dz, BY_KEY.farmland.id);
      }
      G.sfx.play('place', 'dirt'); this.wearHeld(); this.swing = 1; return;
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
    const below = BLOCKS[w.get(x, y - 1, z)];
    if (nb.hangs) { const ab = BLOCKS[w.get(x, y + 1, z)]; if (!ab.solid && !ab.leaves && ab.id !== nb.id) return; }
    else if (nb.key === 'sugar_cane' || nb.key === 'bamboo') {
      if (below.id !== nb.id && !['grass', 'dirt', 'sand', 'red_sand', 'coarse_dirt', 'moss', 'podzol', 'mud', 'gravel'].includes(below.key)) return;
      if (nb.key === 'sugar_cane' && below.id !== nb.id && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => BLOCKS[w.get(x + dx, y - 1, z + dz)].key === 'water')) { G.ui.toast('Тростник растёт только у воды', 1500); return; }
    } else if ((nb.shape === 'cross' || nb.shape === 'torch') && !below.solid) return;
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
    if (nb.shape === 'head' || nb.key === 'carved_pumpkin') this.summonCheck(x, y, z, nb.key);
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
