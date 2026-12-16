// Столкновения коробки (игрок, животные) с блоками мира.
import { collideBoxes } from './shapes.js?v=0.4.1';
import { BLOCKS } from './blocks.js?v=0.4.1';

const EPS = 1e-4;

// сдвиг по одной оси (0 x, 1 y, 2 z) с учётом блоков; возвращает, насколько реально сдвинулись
export function sweep(world, p, hw, h, d, axis) {
  if (!d) return 0;
  const mn = [p.x - hw, p.y, p.z - hw], mx = [p.x + hw, p.y + h, p.z + hw];
  const smn = mn.slice(), smx = mx.slice();
  if (d < 0) smn[axis] += d; else smx[axis] += d;
  let allowed = d;
  const x0 = Math.floor(smn[0]), x1 = Math.floor(smx[0] - EPS);
  const y0 = Math.floor(smn[1]) - 1, y1 = Math.floor(smx[1] - EPS);
  const z0 = Math.floor(smn[2]), z1 = Math.floor(smx[2] - EPS);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const boxes = collideBoxes(world.getV(x, y, z));
    if (!boxes) continue;
    for (const b of boxes) {
      const bmn = [x + b[0], y + b[1], z + b[2]], bmx = [x + b[3], y + b[4], z + b[5]];
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (a === axis) continue;
        if (bmx[a] <= mn[a] + EPS || bmn[a] >= mx[a] - EPS) { ok = false; break; }
      }
      if (!ok) continue;
      if (d > 0) {
        const dist = bmn[axis] - mx[axis];
        if (dist >= -EPS * 10 && dist < allowed) allowed = Math.max(0, dist - EPS);
      } else {
        const dist = bmx[axis] - mn[axis];
        if (dist <= EPS * 10 && dist > allowed) allowed = Math.min(0, dist + EPS);
      }
    }
  }
  return allowed;
}

const AX = ['x', 'y', 'z'];

// движение тела с шагом на полблока (ступеньки, плиты)
export function move(world, body, dt, opts = {}) {
  const { hw, h } = body;
  const p = body.pos, v = body.vel;
  const step = opts.step ?? 0.6;
  // вертикаль
  const dy = v.y * dt;
  const my = sweep(world, p, hw, h, dy, 1);
  p.y += my;
  const wasGround = body.onGround;
  body.onGround = dy < 0 && my > dy + 1e-6;
  if (my !== dy) v.y = 0;
  body.hitWall = false;
  for (const a of [0, 2]) {
    const d = v[AX[a]] * dt;
    if (!d) continue;
    let m = sweep(world, p, hw, h, d, a);
    if (Math.abs(m) + 1e-6 < Math.abs(d) && (body.onGround || wasGround) && step > 0) {
      // пробуем шагнуть вверх
      const up = sweep(world, p, hw, h, step, 1);
      if (up > 0.05) {
        const save = p.y;
        p.y += up;
        const m2 = sweep(world, p, hw, h, d, a);
        if (Math.abs(m2) > Math.abs(m) + 0.01) {
          p[AX[a]] += m2;
          const down = sweep(world, p, hw, h, -up, 1);
          p.y += down;
          continue;
        }
        p.y = save;
      }
    }
    // осторожно у края (крадёмся)
    if (opts.sneak && body.onGround) {
      const test = { x: p.x, y: p.y, z: p.z };
      test[AX[a]] += m;
      if (sweep(world, test, hw, h, -0.6, 1) <= -0.59) m = 0;
    }
    p[AX[a]] += m;
    if (m !== d) { v[AX[a]] = 0; body.hitWall = true; }
  }
}

// какие блоки касаются тела
export function touching(world, body) {
  const p = body.pos, hw = body.hw;
  const r = { water: false, lava: false, head: null, feet: null, hurt: 0, slow: 1, portal: false };
  for (let y = Math.floor(p.y); y <= Math.floor(p.y + body.h - 0.01); y++) {
    for (let z = Math.floor(p.z - hw); z <= Math.floor(p.z + hw); z++) for (let x = Math.floor(p.x - hw); x <= Math.floor(p.x + hw); x++) {
      const b = BLOCKS[world.get(x, y, z)];
      if (!b) continue;
      if (b.liquid && !b.lava) r.water = true;
      if (b.lava) r.lava = true;
      if (b.portal) r.portal = true;
      if (b.endPortal) r.endPortal = true;
      if (b.hurts) r.hurt = Math.max(r.hurt, b.hurts);
      if (b.web) r.web = true;
      if (b.climb) r.climb = true;
    }
  }
  if (r.web) r.slow = 0.2;
  const below = BLOCKS[world.get(Math.floor(p.x), Math.floor(p.y - 0.05), Math.floor(p.z))];
  if (below) { r.feet = below; if (below.hurts) r.hurt = Math.max(r.hurt, below.hurts); if (below.slow && !r.web) r.slow = below.slow; }
  r.head = BLOCKS[world.get(Math.floor(p.x), Math.floor(p.y + body.eye), Math.floor(p.z))];
  return r;
}
