// Эндермир: рамки портала в Крепости, Око Края, путешествие в Эндермир и обратно, Дракон и кристаллы.
//
// Как открыть портал: найти Крепость (бросать Око Края — оно летит в её сторону),
// спуститься в комнату портала и вставить Око в каждую из 12 рамок. Тогда в середине откроется портал.
import { G, DAY_LEN } from './g.js?v=0.4.1';
import { BLOCKS, BY_KEY } from './blocks.js?v=0.4.1';
import { END_Y } from './worldgen.js?v=0.4.1';

// 12 рамок вокруг середины 3×3
const RING = [];
for (let i = -1; i <= 1; i++) RING.push([i, -2], [i, 2], [-2, i], [2, i]);
// где появляется игрок в Эндермире
const ARRIVE = { x: 96, z: 0 };

export class Ender {
  constructor() { this.crystalT = 0; this.crystals = 0; this.dragonT = 0; }

  // вставить Око в рамку
  insertEye(h) {
    const w = G.world;
    w.set(h.x, h.y, h.z, BY_KEY.end_frame_eye.id, h.v >> 12);
    G.sfx.play('eye');
    G.ui.particles(h.x + 0.5, h.y + 1, h.z + 0.5, BLOCKS[BY_KEY.portal.id]);
    // проверяем все кольца, в которые может входить эта рамка
    for (const [dx, dz] of RING) {
      const cx = h.x - dx, cz = h.z - dz;
      const full = RING.every(([ax, az]) => w.get(cx + ax, h.y, cz + az) === BY_KEY.end_frame_eye.id);
      if (!full) continue;
      for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) w.set(cx + x, h.y, cz + z, BY_KEY.end_portal.id);
      G.sfx.play('portal'); G.sfx.play('level');
      G.ui.toast('Портал в Эндермир открыт! Прыгай в него.', 4000);
      return;
    }
    const n = this.eyesAround(h);
    G.ui.toast(n ? `Око вставлено: ${n} из 12` : 'Око вставлено', 1500);
  }
  eyesAround(h) {
    const w = G.world;
    let best = 0;
    for (const [dx, dz] of RING) {
      const cx = h.x - dx, cz = h.z - dz;
      let frames = 0, eyes = 0;
      for (const [ax, az] of RING) {
        const id = w.get(cx + ax, h.y, cz + az);
        if (id === BY_KEY.end_frame.id || id === BY_KEY.end_frame_eye.id) frames++;
        if (id === BY_KEY.end_frame_eye.id) eyes++;
      }
      if (frames === 12) best = Math.max(best, eyes);
    }
    return best;
  }

  // шагнул в портал
  async travel() {
    const p = G.player;
    G.sfx.play('portal');
    if (G.dim === 'end') {
      const sp = p.spawn || G.meta.spawn;
      await G.changeDim('overworld', sp);
      return;
    }
    if (G.dim !== 'overworld') return;
    p.enderBack = { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z };
    await G.changeDim('end', { x: ARRIVE.x + 0.5, y: END_Y + 2, z: ARRIVE.z + 0.5 });
    G.afterLoad = () => {
      const w = G.world;
      // обсидиановая площадка 5×5
      const y = END_Y + 1;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        w.set(ARRIVE.x + dx, y - 1, ARRIVE.z + dz, BY_KEY.obsidian.id);
        for (let k = 0; k < 3; k++) w.set(ARRIVE.x + dx, y + k, ARRIVE.z + dz, 0);
      }
      p.pos.set(ARRIVE.x + 0.5, y, ARRIVE.z + 0.5);
      p.yaw = Math.PI / 2; // смотрим на остров
      this.spawnDragon();
      G.ui.toast(G.meta.dragonDead ? 'Эндермир. Дракон уже побеждён — портал домой в центре острова.' : 'Эндермир! Разбей кристаллы на столбах и победи Дракона.', 4500);
    };
  }

  spawnDragon() {
    if (G.dim !== 'end' || G.meta.dragonDead || G.net.role === 'guest') return;
    if (G.mobs.list.some((m) => m.kind === 'dragon')) return;
    const m = G.mobs.spawn('dragon', 0, END_Y + 26, 0);
    if (m) { m.center = { x: 0, y: END_Y + 22, z: 0 }; if (G.meta.dragonHp) m.hp = G.meta.dragonHp; }
    G.sfx.play('roar');
  }

  // сколько кристаллов ещё целы (они лечат Дракона)
  crystalsLeft() {
    if (G.dim !== 'end') return 0;
    const t = performance.now();
    if (t - this.crystalT < 1000) return this.crystals;
    this.crystalT = t;
    const w = G.world;
    let n = 0;
    for (const pl of w.gen.endPillars()) if (w.get(pl.x, pl.top + 2, pl.z) === BY_KEY.end_crystal.id) n++;
    this.crystals = n;
    return n;
  }
  crystalBroken() {
    if (G.dim !== 'end') return;
    this.crystalT = 0;
    const n = this.crystalsLeft();
    G.ui.toast(n ? `Кристалл разбит! Осталось: ${n}` : 'Все кристаллы разбиты — Дракон больше не лечится!', 2500);
  }

  // Дракон побеждён: портал домой и яйцо дракона
  dragonDead(m) {
    void m;
    G.meta.dragonDead = true; G.meta.dragonHp = 0;
    const w = G.world;
    const top = END_Y + 1;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > 3.4) continue;
      w.set(dx, top - 1, dz, BY_KEY.bedrock.id);
      if (d > 2.5) w.set(dx, top, dz, BY_KEY.bedrock.id);
      else w.set(dx, top, dz, BY_KEY.end_portal.id);
      for (let k = 1; k < 5; k++) w.set(dx, top + k, dz, 0);
    }
    for (let k = 0; k < 4; k++) w.set(0, top + k, 0, BY_KEY.bedrock.id);
    w.set(0, top + 4, 0, BY_KEY.dragon_egg.id);
    G.ui.toast('Дракон Эндермира побеждён! В центре открылся портал домой, а на нём — Яйцо дракона.', 6000);
    G.sfx.play('level');
    if (G.net) G.net.chatSystem && G.net.chatSystem(`${G.settings.nick || 'Игрок'} победил Дракона Эндермира!`);
  }

  // каждую секунду: глазоцветы открываются ночью, запоминаем здоровье Дракона
  update(dt) {
    this.dragonT -= dt;
    if (this.dragonT > 0) return;
    this.dragonT = 1;
    const d = G.dim === 'end' && G.mobs.list.find((m) => m.kind === 'dragon');
    if (d) G.meta.dragonHp = d.hp;
    else if (G.dim === 'end' && !G.meta.dragonDead && !G.loadingWorld) this.spawnDragon();
    // глазоцветы: ночью открываются и светятся, днём закрываются
    this.flowerT = (this.flowerT || 0) - 1;
    if (this.flowerT > 0 || G.dim !== 'overworld') return;
    this.flowerT = 3;
    const tday = (G.time / DAY_LEN) % 1;
    const night = tday > 0.53 && tday < 0.97;
    const from = night ? BY_KEY.eyeblossom.id : BY_KEY.eyeblossom_open.id, to = night ? BY_KEY.eyeblossom_open.id : BY_KEY.eyeblossom.id;
    const w = G.world, p = G.player;
    const px = Math.floor(p.pos.x), py = Math.floor(p.pos.y), pz = Math.floor(p.pos.z);
    let n = 0;
    for (let dy = -8; dy <= 8; dy++) for (let dz = -20; dz <= 20; dz++) for (let dx = -20; dx <= 20; dx++) {
      if (w.get(px + dx, py + dy, pz + dz) === from && Math.random() < 0.5) { w.set(px + dx, py + dy, pz + dz, to); if (++n > 30) return; }
    }
  }
}
