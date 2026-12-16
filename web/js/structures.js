// Постройки Кубокрафта: деревни, шахты и Тёмный город.
// Мир поделён на области 96×96 блоков. Для каждой области по зерну мира решаем, что в ней стоит,
// а каждый чанк рисует только свой кусочек (поэтому постройки не рвутся на границах чанков).
//
// Шахты бывают 4 видов, и каждая — заброшенная или рабочая:
//   normal   — обычная шахта (дубовые подпорки)
//   ice      — ледниковая шахта (стены изо льда, снег на полу)
//   deep     — шахта Стража (глубоко, глубинный мох, может бродить Страж)
//   ice_deep — ледниковая шахта Стража
// В рабочих шахтах горят лампы, лежат рельсы и ходят курицы. В заброшенных — паутина и сломанные подпорки.
import { rng, hash } from './noise.js?v=0.4.1';
import { BY_KEY } from './blocks.js?v=0.4.1';

const CS = 16, H = 128, SEA = 44;
export const RS = 96; // размер области
const B = new Proxy({}, { get: (_, k) => { const b = BY_KEY[k]; if (!b) throw new Error('нет блока ' + k); return b.id; } });

export const MINE_NAMES = {
  normal: 'Шахта', ice: 'Ледниковая шахта', deep: 'Шахта Стража', ice_deep: 'Ледниковая шахта Стража',
};
export function structName(s) {
  if (!s) return '';
  if (s.kind === 'village') return 'Деревня';
  if (s.kind === 'city') return 'Тёмный город';
  if (s.kind === 'stronghold') return 'Крепость';
  return (s.active ? 'Рабочая ' : 'Заброшенная ') + MINE_NAMES[s.type].toLowerCase();
}

// ---------- план области ----------
const VILLAGE_BIOMES = { plains: 'oak', forest: 'oak', birch: 'birch', cherry: 'cherry', taiga: 'spruce', snowy: 'spruce', savanna: 'acacia', desert: 'desert' };

export function regionPlan(gen, rx, rz) {
  if (!gen.regions) gen.regions = new Map();
  const k = rx + ',' + rz;
  let plan = gen.regions.get(k);
  if (plan) return plan;
  plan = [];
  if (gen.type === 'normal') {
    const r = rng(hash(gen.seed, rx, rz, 4242));
    const x0 = rx * RS, z0 = rz * RS;
    // деревня
    const vx = x0 + 36 + (r() * 24 | 0), vz = z0 + 36 + (r() * 24 | 0);
    const vroll = r();
    const c = gen.column(vx, vz);
    if (VILLAGE_BIOMES[c.biome] && vroll < 0.6 && flatEnough(gen, vx, vz)) plan.push(makeVillage(gen, vx, vz, rng(hash(gen.seed, rx, rz, 11)), c.biome, x0, z0));
    // под землёй
    const u = r();
    const ux = x0 + 34 + (r() * 28 | 0), uz = z0 + 34 + (r() * 28 | 0);
    // Крепость — одна на 4×4 области (примерно раз на 400 блоков)
    const sx = Math.floor(rx / 4), sz = Math.floor(rz / 4), sh = hash(gen.seed, sx, sz, 9191);
    const hold = rx === sx * 4 + (sh & 3) && rz === sz * 4 + ((sh >>> 2) & 3) ? makeStronghold(gen, x0 + 48, z0 + 48, rng(hash(gen.seed, rx, rz, 14))) : null;
    if (hold) plan.push(hold);
    else if (u < 0.1) {
      const city = makeCity(gen, ux, uz, rng(hash(gen.seed, rx, rz, 12)));
      if (city) plan.push(city);
    } else if (u < 0.6) plan.push(makeMine(gen, x0, z0, ux, uz, rng(hash(gen.seed, rx, rz, 13))));
  }
  if (gen.regions.size > 4000) gen.regions.clear();
  gen.regions.set(k, plan);
  return plan;
}

function flatEnough(gen, x, z) {
  let lo = 999, hi = -999, dry = 0;
  for (let i = 0; i < 9; i++) {
    const c = gen.column(x + ((i % 3) - 1) * 18, z + (((i / 3) | 0) - 1) * 18);
    lo = Math.min(lo, c.h); hi = Math.max(hi, c.h);
    if (c.h > SEA) dry++;
  }
  return hi - lo <= 11 && dry >= 7;
}

// ---------- ДЕРЕВНЯ ----------
const PAL = {
  oak: { log: 'oak_log', planks: 'oak_planks', stairs: 'oak_planks_stairs', floor: 'oak_planks', found: 'cobble', path: 'coarse_dirt', glass: 'glass' },
  birch: { log: 'birch_log', planks: 'birch_planks', stairs: 'birch_planks_stairs', floor: 'oak_planks', found: 'cobble', path: 'gravel', glass: 'glass' },
  cherry: { log: 'cherry_log', planks: 'cherry_planks', stairs: 'cherry_planks_stairs', floor: 'cherry_planks', found: 'stone_bricks', path: 'gravel', glass: 'glass_pink' },
  spruce: { log: 'spruce_log', planks: 'spruce_planks', stairs: 'spruce_planks_stairs', floor: 'spruce_planks', found: 'cobble', path: 'gravel', glass: 'glass' },
  acacia: { log: 'acacia_log', planks: 'acacia_planks', stairs: 'acacia_planks_stairs', floor: 'acacia_planks', found: 'terracotta', path: 'coarse_dirt', glass: 'glass' },
  desert: { log: 'cut_sandstone', planks: 'sandstone', stairs: null, floor: 'smooth_sandstone', found: 'sandstone', path: 'smooth_sandstone', glass: 'glass', flat: true },
};

function makeVillage(gen, cx, cz, r, biome, rx0, rz0) {
  const pal = PAL[VILLAGE_BIOMES[biome]];
  const v = { kind: 'village', x: cx, z: cz, rad: 34, biome, pal, parts: [], paths: [] };
  v.parts.push({ t: 'well', x: cx - 2, z: cz - 2, w: 4, d: 4 });
  const n = 5 + (r() * 4 | 0);
  let ang = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    ang += (Math.PI * 2 / n) * (0.75 + r() * 0.5);
    const dist = 11 + r() * 12;
    const roll = r();
    const t = roll < 0.25 ? 'farm' : roll < 0.4 ? 'big' : 'house';
    const w = t === 'farm' ? 9 : t === 'big' ? 9 : 5 + (r() < 0.5 ? 2 : 0);
    const d = t === 'farm' ? 7 : t === 'big' ? 7 : 5 + (r() < 0.4 ? 2 : 0);
    const hx = Math.round(cx + Math.cos(ang) * dist - w / 2), hz = Math.round(cz + Math.sin(ang) * dist - d / 2);
    if (hx - 2 < rx0 + 2 || hz - 2 < rz0 + 2 || hx + w + 2 > rx0 + RS - 2 || hz + d + 2 > rz0 + RS - 2) continue;
    if (v.parts.some((p) => hx - 2 < p.x + p.w + 1 && hx + w + 2 > p.x - 1 && hz - 2 < p.z + p.d + 1 && hz + d + 2 > p.z - 1)) continue;
    const ddx = cx - (hx + w / 2), ddz = cz - (hz + d / 2);
    const door = Math.abs(ddx) > Math.abs(ddz) ? (ddx > 0 ? 1 : 3) : (ddz > 0 ? 2 : 0);
    v.parts.push({ t, x: hx, z: hz, w, d, door, seed: (r() * 1e9) | 0 });
  }
  // фонари
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, dd = 6 + r() * 4;
    const x = Math.round(cx + Math.cos(a) * dd), z = Math.round(cz + Math.sin(a) * dd);
    if (!v.parts.some((p) => x >= p.x - 1 && x <= p.x + p.w && z >= p.z - 1 && z <= p.z + p.d)) v.parts.push({ t: 'post', x, z, w: 1, d: 1 });
  }
  // дорожки от колодца к дверям (шириной 2)
  const seen = new Set();
  const add = (x, z) => { const k = x + ',' + z; if (!seen.has(k)) { seen.add(k); v.paths.push([x, z]); } };
  for (const p of v.parts) {
    if (p.t === 'well' || p.t === 'post') continue;
    const x1 = p.x + p.w - 1, z1 = p.z + p.d - 1, mx = p.x + (p.w >> 1), mz = p.z + (p.d >> 1);
    const [tx, tz] = [[mx, p.z - 1], [x1 + 1, mz], [mx, z1 + 1], [p.x - 1, mz]][p.door];
    const sx = Math.sign(tx - cx) || 1;
    for (let x = cx; x !== tx + sx; x += sx) { add(x, cz); add(x, cz + 1); }
    const sz = Math.sign(tz - cz) || 1;
    for (let z = cz; z !== tz + sz; z += sz) { add(tx, z); add(tx + 1, z); }
  }
  // площадь вокруг колодца
  for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) if (dx * dx + dz * dz <= 18) add(cx + dx, cz + dz);
  return v;
}

// ---------- ШАХТА ----------
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
function makeMine(gen, rx0, rz0, hx, hz, r) {
  const cold = gen.column(hx, hz).temp < -0.25;
  const deep = r() < 0.38;
  const active = r() < 0.42;
  const type = cold ? (deep ? 'ice_deep' : 'ice') : (deep ? 'deep' : 'normal');
  const y = deep ? 11 + (r() * 6 | 0) : 22 + (r() * 12 | 0);
  const s = { kind: 'mine', type, active, x: hx, z: hz, y, segs: [], rooms: [{ x: hx, z: hz, rad: 4, hub: true }] };
  const lo = 6, hi = RS - 7;
  const clampX = (v) => Math.max(rx0 + lo, Math.min(rx0 + hi, v)), clampZ = (v) => Math.max(rz0 + lo, Math.min(rz0 + hi, v));
  const q = [[hx, hz, 0, 0], [hx, hz, 1, 0], [hx, hz, 2, 0], [hx, hz, 3, 0]];
  while (q.length && s.segs.length < 34) {
    const [sx, sz, dir, depth] = q.shift();
    const len = 10 + (r() * 22 | 0);
    const ex = clampX(sx + DX[dir] * len), ez = clampZ(sz + DZ[dir] * len);
    if (Math.abs(ex - sx) + Math.abs(ez - sz) < 5) continue;
    s.segs.push({ x0: Math.min(sx, ex), x1: Math.max(sx, ex), z0: Math.min(sz, ez), z1: Math.max(sz, ez) });
    if (depth < 4) {
      for (const nd of [dir, (dir + 1) % 4, (dir + 3) % 4]) if (r() < (nd === dir ? 0.55 : 0.4)) q.push([ex, ez, nd, depth + 1]);
    } else if (r() < 0.45) s.rooms.push({ x: ex, z: ez, rad: 3 });
    if (depth >= 2 && r() < 0.18) s.rooms.push({ x: ex, z: ez, rad: 3 });
  }
  s.minx = Math.min(...s.segs.map((g) => g.x0), hx - 5) - 3; s.maxx = Math.max(...s.segs.map((g) => g.x1), hx + 5) + 3;
  s.minz = Math.min(...s.segs.map((g) => g.z0), hz - 5) - 3; s.maxz = Math.max(...s.segs.map((g) => g.z1), hz + 5) + 3;
  return s;
}

const MINE_PAL = {
  normal: { post: 'oak_log', beam: 'oak_planks', lamp: 'lamp' },
  ice: { post: 'spruce_log', beam: 'spruce_planks', lamp: 'lamp' },
  deep: { post: 'dark_oak_log', beam: 'dark_oak_planks', lamp: 'deep_lamp' },
  ice_deep: { post: 'spruce_log', beam: 'dark_oak_planks', lamp: 'deep_lamp' },
};

// ---------- ТЁМНЫЙ ГОРОД ----------
function makeCity(gen, x, z, r) {
  const y = 12 + (r() * 6 | 0);
  if (gen.column(x, z).h < y + 26) return null;
  const s = { kind: 'city', x, z, y, rad: 27, top: y + 18, parts: [] };
  for (let i = 0; i < 40 && s.parts.length < 13; i++) {
    const a = r() * Math.PI * 2, d = 7 + r() * 15;
    const w = 5 + (r() * 3 | 0) * 2, dd = 5 + (r() * 3 | 0) * 2;
    const bx = Math.round(x + Math.cos(a) * d - w / 2), bz = Math.round(z + Math.sin(a) * d - dd / 2);
    if (Math.abs(bx + w / 2 - x) < 10 && Math.abs(bz + dd / 2 - z) < 6) continue; // место для врат
    if (Math.hypot(bx + w / 2 - x, bz + dd / 2 - z) + Math.max(w, dd) / 2 > s.rad - 3) continue;
    if (s.parts.some((p) => bx - 1 < p.x + p.w && bx + w + 1 > p.x && bz - 1 < p.z + p.d && bz + dd + 1 > p.z)) continue;
    s.parts.push({ x: bx, z: bz, w, d: dd, h: 3 + (r() * 4 | 0), door: r() * 4 | 0, chest: r() < 0.45, lamp: r() < 0.6 });
  }
  return s;
}

// ---------- КРЕПОСТЬ (с порталом в Эндермир) ----------
// Посередине — комната портала: 12 рамок вокруг лавы. От неё расходятся коридоры к библиотеке, кладовой, фонтану.
function makeStronghold(gen, x, z, r) {
  const y = 16 + (r() * 10 | 0); // уровень пола (по нему ходят)
  if (gen.column(x, z).h < y + 18) return null;
  const s = { kind: 'stronghold', x, z, y, parts: [] };
  // коробки: стены по краям, внутри пусто. y0 — пол, y1 — потолок
  s.parts.push({ t: 'portal', x0: x - 6, x1: x + 6, z0: z - 7, z1: z + 7, y0: y - 1, y1: y + 7 });
  const ROOMS = ['library', 'store', 'fountain', 'crossing'];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let k = r() * 4 | 0;
  for (const [dx, dz] of dirs) {
    if (r() < 0.15) continue;
    const L = 10 + (r() * 14 | 0);
    const start = dx ? 6 : 7;
    const a0 = start - 1, a1 = start + L;
    const hall = dx
      ? { t: 'hall', x0: dx > 0 ? x + a0 : x - a1, x1: dx > 0 ? x + a1 : x - a0, z0: z - 2, z1: z + 2, y0: y - 1, y1: y + 4 }
      : { t: 'hall', z0: dz > 0 ? z + a0 : z - a1, z1: dz > 0 ? z + a1 : z - a0, x0: x - 2, x1: x + 2, y0: y - 1, y1: y + 4 };
    s.parts.push(hall);
    const t = ROOMS[k++ % ROOMS.length];
    const rad = t === 'library' ? 6 : 4;
    const cxr = x + dx * (a1 + rad - 1), czr = z + dz * (a1 + rad - 1);
    s.parts.push({ t, x0: cxr - rad, x1: cxr + rad, z0: czr - rad, z1: czr + rad, y0: y - 1, y1: y + (t === 'library' ? 8 : 5) });
  }
  s.minx = Math.min(...s.parts.map((q) => q.x0)); s.maxx = Math.max(...s.parts.map((q) => q.x1));
  s.minz = Math.min(...s.parts.map((q) => q.z0)); s.maxz = Math.max(...s.parts.map((q) => q.z1));
  return s;
}

function buildStronghold(gen, s, W) {
  const seed = gen.seed;
  const brick = (x, y, z) => { const v = rnd01(seed, x, y, z, 61); return v < 0.04 ? B.infested_stone_bricks : v < 0.2 ? B.mossy_stone_bricks : v < 0.34 ? B.cracked_stone_bricks : B.stone_bricks; };
  const inside = (q, x, y, z) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y > q.y0 && y < q.y1;
  // 1) стены всех частей, 2) потом пустота внутри (так коридоры прорезают проходы в комнаты)
  for (const q of s.parts) {
    if (!W.hits(q.x0, q.z0, q.x1, q.z1)) continue;
    for (let z = q.z0; z <= q.z1; z++) for (let x = q.x0; x <= q.x1; x++) {
      if (!W.in(x, z)) continue;
      for (let y = q.y0; y <= q.y1; y++) if (!inside(q, x, y, z)) W.set(x, y, z, brick(x, y, z));
    }
  }
  for (const q of s.parts) {
    if (!W.hits(q.x0, q.z0, q.x1, q.z1)) continue;
    for (let z = q.z0 + 1; z < q.z1; z++) for (let x = q.x0 + 1; x < q.x1; x++) {
      if (!W.in(x, z)) continue;
      for (let y = q.y0 + 1; y < q.y1; y++) W.set(x, y, z, 0);
    }
  }
  const nearHall = (x, y, z) => s.parts.some((q) => q.t === 'hall' && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && y > q.y0 && y < q.y1);
  const put = (x, y, z, id, st = 0) => { if (W.in(x, z)) W.set(x, y, z, id, st); };
  for (const q of s.parts) {
    if (!W.hits(q.x0 - 1, q.z0 - 1, q.x1 + 1, q.z1 + 1)) continue;
    const cx = (q.x0 + q.x1) >> 1, cz = (q.z0 + q.z1) >> 1, y = s.y;
    if (q.t === 'portal') {
      // лава под порталом, 12 рамок вокруг (каждая с Оком — с шансом 1 из 10)
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { put(cx + dx, y - 1, cz + dz, B.lava); put(cx + dx, y - 2, cz + dz, B.stone_bricks); }
      for (let i = -1; i <= 1; i++) {
        for (const [fx, fz] of [[cx + i, cz - 2], [cx + i, cz + 2], [cx - 2, cz + i], [cx + 2, cz + i]]) put(fx, y, fz, rnd01(seed, fx, y, fz, 62) < 0.1 ? B.end_frame_eye : B.end_frame);
      }
      // клетка с чешуйницами
      put(cx, y, cz + 5, B.spawner, 7);
      for (const [lx, lz] of [[q.x0 + 1, q.z0 + 1], [q.x1 - 1, q.z0 + 1], [q.x0 + 1, q.z1 - 1], [q.x1 - 1, q.z1 - 1]]) put(lx, q.y1 - 1, lz, B.lamp);
    } else if (q.t === 'hall') {
      for (let z = q.z0 + 1; z < q.z1; z++) for (let x = q.x0 + 1; x < q.x1; x++) {
        if (((x + z) % 7 + 7) % 7 === 0 && (x === cx || z === cz)) put(x, q.y1, z, B.lamp);
      }
    } else if (q.t === 'library') {
      // книжные полки вдоль стен (кроме прохода)
      for (let z = q.z0 + 1; z < q.z1; z++) for (let x = q.x0 + 1; x < q.x1; x++) {
        const edge = x === q.x0 + 1 || x === q.x1 - 1 || z === q.z0 + 1 || z === q.z1 - 1;
        if (!edge) continue;
        for (let yy = y; yy < q.y1 - 1; yy++) if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => nearHall(x + a, yy, z + b))) put(x, yy, z, B.bookshelf);
      }
      for (const [bx, bz] of [[cx - 2, cz], [cx + 2, cz]]) for (let yy = y; yy < y + 3; yy++) put(bx, yy, bz, B.bookshelf);
      put(cx, y, cz - 2, B.chest); put(cx, y, cz + 2, B.chest);
      put(cx, q.y1 - 1, cz, B.lantern);
    } else if (q.t === 'store') {
      put(cx - 2, y, cz - 2, B.chest); put(cx + 2, y, cz + 2, B.chest); put(cx + 2, y, cz - 2, B.barrel); put(cx - 2, y, cz + 2, B.workbench);
      put(cx, q.y1 - 1, cz, B.lamp);
    } else if (q.t === 'fountain') {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(cx + dx, y - 1, cz + dz, B.water);
      for (let yy = y; yy < y + 3; yy++) put(cx, yy, cz, B.stone_bricks);
      put(cx, y + 3, cz, B.water);
      put(cx, q.y1 - 1, cz, B.lamp);
    } else {
      for (let yy = y; yy < q.y1; yy++) put(cx, yy, cz, B.chiseled_stone_bricks);
      put(cx, q.y1 - 1, cz + 1, B.lamp);
    }
  }
}

// ---------- рисование в чанке ----------
function writer(data, cx, cz) {
  const ox = cx * CS, oz = cz * CS;
  const W = {
    ox, oz,
    in: (x, z) => x >= ox && x < ox + CS && z >= oz && z < oz + CS,
    hits: (x0, z0, x1, z1) => x1 >= ox && x0 < ox + CS && z1 >= oz && z0 < oz + CS,
    set(x, y, z, id, st = 0) {
      if (x < ox || x >= ox + CS || z < oz || z >= oz + CS || y < 1 || y >= H) return;
      data[(y * CS + (z - oz)) * CS + (x - ox)] = id | (st << 12);
    },
    get(x, y, z) {
      if (x < ox || x >= ox + CS || z < oz || z >= oz + CS || y < 0 || y >= H) return -1;
      return data[(y * CS + (z - oz)) * CS + (x - ox)] & 4095;
    },
  };
  return W;
}
const rnd01 = (seed, x, y, z, salt) => (hash(seed, x, y, z, salt) & 65535) / 65536;

export function buildStructures(gen, data, cx, cz) {
  if (gen.type !== 'normal') return;
  const rx = Math.floor(cx * CS / RS), rz = Math.floor(cz * CS / RS);
  const W = writer(data, cx, cz);
  for (const s of regionPlan(gen, rx, rz)) {
    if (s.kind === 'village') buildVillage(gen, s, W);
    else if (s.kind === 'mine') { if (W.hits(s.minx, s.minz, s.maxx, s.maxz)) buildMine(gen, s, W); }
    else if (s.kind === 'city') { if (W.hits(s.x - s.rad - 2, s.z - s.rad - 2, s.x + s.rad + 2, s.z + s.rad + 2)) buildCity(gen, s, W); }
    else if (s.kind === 'stronghold') { if (W.hits(s.minx, s.minz, s.maxx, s.maxz)) buildStronghold(gen, s, W); }
  }
}

// подсыпать фундамент и расчистить место
function pad(gen, W, x0, z0, x1, z1, gy, found, top, clearH) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!W.in(x, z)) continue;
    const h = gen.column(x, z).h;
    for (let y = Math.min(h + 1, gy); y < gy; y++) W.set(x, y, z, found);
    if (top) W.set(x, gy, z, top);
    for (let y = gy + 1; y <= gy + clearH; y++) W.set(x, y, z, 0);
  }
}

function buildVillage(gen, v, W) {
  const P = v.pal;
  if (!W.hits(v.x - v.rad, v.z - v.rad, v.x + v.rad, v.z + v.rad)) return;
  const PLANTS = new Set([B.tall_grass, B.fern, B.dandelion, B.poppy, B.daisy, B.cornflower, B.bluebell, B.tulip_red, B.tulip_orange, B.tulip_pink, B.tulip_white, B.dead_bush, B.mushroom_red, B.mushroom_brown]);
  for (const [x, z] of v.paths) {
    if (!W.in(x, z)) continue;
    const h = gen.column(x, z).h;
    if (h <= SEA) { W.set(x, SEA, z, B[P.planks]); continue; }
    W.set(x, h, z, B[P.path]);
    for (let y = h + 1; y <= h + 2; y++) if (PLANTS.has(W.get(x, y, z))) W.set(x, y, z, 0);
  }
  for (const p of v.parts) {
    if (!W.hits(p.x - 2, p.z - 2, p.x + p.w + 1, p.z + p.d + 1)) continue;
    const gy = Math.max(SEA + 1, gen.column(p.x + (p.w >> 1), p.z + (p.d >> 1)).h);
    if (p.t === 'well') well(gen, W, p, gy, P);
    else if (p.t === 'post') { W.set(p.x, gy + 1, p.z, B[P.log]); W.set(p.x, gy + 2, p.z, B[P.log]); W.set(p.x, gy + 3, p.z, B[P.log]); W.set(p.x, gy + 4, p.z, B.lamp); }
    else if (p.t === 'farm') farm(gen, W, p, gy, P);
    else house(gen, W, p, gy, P);
  }
}

function well(gen, W, p, gy, P) {
  const x0 = p.x, z0 = p.z, x1 = x0 + 3, z1 = z0 + 3;
  pad(gen, W, x0 - 1, z0 - 1, x1 + 1, z1 + 1, gy, B[P.found], B[P.path], 6);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
    if (edge) { W.set(x, gy, z, B.cobble); W.set(x, gy + 1, z, B.cobble); }
    else { for (let y = gy - 3; y <= gy; y++) W.set(x, y, z, B.water); W.set(x, gy - 4, z, B.cobble); }
    if (corner) { W.set(x, gy + 2, z, B[P.log]); W.set(x, gy + 3, z, B[P.log]); }
    W.set(x, gy + 4, z, B.cobble_slab);
  }
}

function farm(gen, W, p, gy, P) {
  const x0 = p.x, z0 = p.z, x1 = x0 + p.w - 1, z1 = z0 + p.d - 1;
  pad(gen, W, x0, z0, x1, z1, gy, B.dirt, B.dirt, 4);
  const mid = z0 + (p.d >> 1);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    if (edge) W.set(x, gy, z, B[P.flat ? 'cut_sandstone' : P.log]);
    else if (z === mid) W.set(x, gy, z, B.water);
    else { W.set(x, gy, z, B.farmland); W.set(x, gy + 1, z, B.wheat_crop, hash(x, z, 5) & 3); }
  }
  if (W.in(x1 + 1, z0)) { W.set(x1 + 1, gy + 1, z0, B.hay); }
}

function house(gen, W, p, gy, P) {
  const x0 = p.x, z0 = p.z, x1 = x0 + p.w - 1, z1 = z0 + p.d - 1;
  const mx = x0 + (p.w >> 1), mz = z0 + (p.d >> 1);
  const wallH = p.t === 'big' ? 5 : 4;
  pad(gen, W, x0 - 1, z0 - 1, x1 + 1, z1 + 1, gy, B[P.found], B[P.path], 14);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    W.set(x, gy, z, B[P.floor]);
    const edgeX = x === x0 || x === x1, edgeZ = z === z0 || z === z1;
    if (!edgeX && !edgeZ) continue;
    for (let y = gy + 1; y <= gy + wallH; y++) {
      let id = edgeX && edgeZ ? B[P.log] : B[P.planks];
      if (y === gy + 1 && !(edgeX && edgeZ)) id = B[P.found];
      // окна
      const along = edgeZ ? x : z, lo = edgeZ ? x0 : z0, hi = edgeZ ? x1 : z1;
      if ((y === gy + 2 || (wallH > 4 && y === gy + 3)) && along > lo && along < hi && !(edgeX && edgeZ) && (along - lo) % 2 === 0) id = B[P.glass];
      W.set(x, y, z, id);
    }
  }
  // дверь — проём в сторону колодца
  const [dx, dz] = [[mx, z0], [x1, mz], [mx, z1], [x0, mz]][p.door];
  W.set(dx, gy + 1, dz, 0); W.set(dx, gy + 2, dz, 0);
  // крыша
  const roofY = gy + wallH + 1;
  if (P.flat) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      W.set(x, roofY, z, B.smooth_sandstone);
      if (x === x0 || x === x1 || z === z0 || z === z1) W.set(x, roofY + 1, z, B.cut_sandstone_slab);
    }
  } else {
    const stairs = B[P.stairs];
    for (let i = 0; ; i++) {
      const xa = x0 - 1 + i, xb = x1 + 1 - i, y = roofY + i;
      if (xa > xb) break;
      for (let z = z0 - 1; z <= z1 + 1; z++) {
        if (xa === xb) W.set(xa, y, z, B[P.planks]);
        else { W.set(xa, y, z, stairs, 1); W.set(xb, y, z, stairs, 3); }
      }
      for (let x = xa + 1; x < xb; x++) { W.set(x, y, z0, B[P.planks]); W.set(x, y, z1, B[P.planks]); }
    }
  }
  W.set(mx, gy + wallH, mz, B.lamp);
  // мебель по углам
  const corners = [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]];
  const FURN = [B.workbench, B.furnace, B.chest, B.bookshelf, B.hay, B.pumpkin, B.chest, B.bookshelf];
  corners.forEach(([x, z], i) => {
    if ((x === dx && Math.abs(z - dz) <= 1) || (z === dz && Math.abs(x - dx) <= 1)) return;
    const f = FURN[(p.seed >>> (i * 3)) % FURN.length];
    if ((p.seed >>> (12 + i)) & 1) W.set(x, gy + 1, z, f);
  });
}

function wallBlock(gen, type, x, y, z, floor) {
  const v = rnd01(gen.seed, x, y, z, 77);
  if (type === 'ice') return floor ? (v < 0.7 ? B.snow : B.packed_ice) : v < 0.55 ? B.packed_ice : v < 0.88 ? B.ice : B.blue_ice;
  if (type === 'ice_deep') return floor ? (v < 0.5 ? B.deep_moss : B.snow) : v < 0.45 ? B.packed_ice : v < 0.7 ? B.deep_moss : v < 0.85 ? B.blue_ice : 0;
  if (type === 'deep') return floor ? (v < 0.45 ? B.deep_moss : 0) : v < 0.25 ? B.deep_moss : v < 0.4 ? B.slate_tiles : 0;
  return 0;
}

function buildMine(gen, s, W) {
  const M = MINE_PAL[s.type];
  const y = s.y, ab = !s.active, seed = gen.seed;
  const okCol = (x, z) => W.in(x, z) && y + 6 < gen.column(x, z).h;
  const wall = (x, yy, z, floor) => {
    const cur = W.get(x, yy, z);
    if (cur <= 0 || cur === B.water || cur === B.lava) return;
    const id = wallBlock(gen, s.type, x, yy, z, floor);
    if (id) W.set(x, yy, z, id);
  };
  const cells = []; // клетки коридоров для второго прохода
  // 1) прорыть коридоры и залы
  for (const g of s.segs) {
    if (!W.hits(g.x0 - 3, g.z0 - 3, g.x1 + 3, g.z1 + 3)) continue;
    const alongX = g.z0 === g.z1;
    const len = alongX ? g.x1 - g.x0 : g.z1 - g.z0;
    for (let t = 0; t <= len; t++) {
      const lx = alongX ? g.x0 + t : g.x0, lz = alongX ? g.z0 : g.z0 + t;
      for (let o = -2; o <= 2; o++) {
        const x = alongX ? lx : lx + o, z = alongX ? lz + o : lz;
        if (!okCol(x, z)) continue;
        for (let yy = y - 1; yy <= y + 3; yy++) {
          const isWall = Math.abs(o) === 2 || yy === y - 1 || yy === y + 3;
          if (isWall) wall(x, yy, z, yy === y - 1);
          else W.set(x, yy, z, 0);
        }
      }
      cells.push([lx, lz, alongX, alongX ? lx : lz]);
    }
  }
  for (const rm of s.rooms) {
    if (!W.hits(rm.x - rm.rad - 1, rm.z - rm.rad - 1, rm.x + rm.rad + 1, rm.z + rm.rad + 1)) continue;
    for (let z = rm.z - rm.rad - 1; z <= rm.z + rm.rad + 1; z++) for (let x = rm.x - rm.rad - 1; x <= rm.x + rm.rad + 1; x++) {
      if (!okCol(x, z)) continue;
      const edge = Math.abs(x - rm.x) > rm.rad || Math.abs(z - rm.z) > rm.rad;
      for (let yy = y - 1; yy <= y + 4; yy++) {
        if (edge || yy === y - 1 || yy === y + 4) wall(x, yy, z, yy === y - 1);
        else W.set(x, yy, z, 0);
      }
    }
  }
  // 2) подпорки, рельсы, свет, паутина
  for (const [lx, lz, alongX, a] of cells) {
    const P = (o) => (alongX ? [lx, lz + o] : [lx + o, lz]);
    const [cx0, cz0] = P(0);
    if (!okCol(cx0, cz0)) continue;
    const hv = rnd01(seed, lx, y, lz, 5);
    const support = ((a % 4) + 4) % 4 === 0;
    if (support && !(ab && hv < 0.3)) {
      for (const o of [-1, 1]) { const [x, z] = P(o); if (W.in(x, z) && W.get(x, y, z) === 0) { W.set(x, y, z, B[M.post]); W.set(x, y + 1, z, B[M.post]); } }
      if (!(ab && hv > 0.75)) for (const o of [-1, 0, 1]) { const [x, z] = P(o); if (W.in(x, z) && W.get(x, y + 2, z) === 0) W.set(x, y + 2, z, B[M.beam]); }
      if (((a % 8) + 8) % 8 === 0 && (!ab || hv < 0.08)) W.set(cx0, y + 2, cz0, B[M.lamp]);
    }
    if (W.get(cx0, y, cz0) === 0 && W.get(cx0, y - 1, cz0) > 0 && (!ab || hv < 0.65)) W.set(cx0, y, cz0, B.rail);
    if (ab && !support) {
      for (const o of [-1, 1]) {
        const [x, z] = P(o);
        if (!W.in(x, z)) continue;
        const k = rnd01(seed, x, y, z, 9);
        if (k < 0.12 && W.get(x, y + 2, z) === 0) W.set(x, y + 2, z, B.cobweb);
        else if (k > 0.97 && W.get(x, y + 1, z) === 0) W.set(x, y + 1, z, B.cobweb);
        else if (k > 0.94 && W.get(x, y, z) === 0) W.set(x, y, z, B.gravel);
      }
    }
  }
  // залы: верстак, печь, сундуки, сено
  for (const rm of s.rooms) {
    if (!W.in(rm.x, rm.z) && !W.hits(rm.x - 3, rm.z - 3, rm.x + 3, rm.z + 3)) continue;
    const put = (dx, dz, id) => { const x = rm.x + dx, z = rm.z + dz; if (okCol(x, z) && W.get(x, y, z) === 0) W.set(x, y, z, id); };
    if (okCol(rm.x, rm.z)) W.set(rm.x, y + 3, rm.z, B[M.lamp]);
    put(rm.rad - 1, rm.rad - 1, B.chest);
    if (rm.hub) {
      if (s.active) { put(-rm.rad + 1, -rm.rad + 1, B.workbench); put(-rm.rad + 2, -rm.rad + 1, B.furnace); put(rm.rad - 1, -rm.rad + 1, B.hay); put(rm.rad - 2, -rm.rad + 1, B.hay); put(-rm.rad + 1, rm.rad - 1, B.hay); }
      else { put(-rm.rad + 1, -rm.rad + 1, B.cobweb); put(rm.rad - 1, -rm.rad + 1, B.mossy_cobble); put(-rm.rad + 1, rm.rad - 1, B.chest); }
    }
    if (!s.active) for (let dz = -rm.rad; dz <= rm.rad; dz++) for (let dx = -rm.rad; dx <= rm.rad; dx++) {
      const x = rm.x + dx, z = rm.z + dz;
      if (okCol(x, z) && W.get(x, y + 3, z) === 0 && rnd01(seed, x, y, z, 21) < 0.12) W.set(x, y + 3, z, B.cobweb);
    }
  }
}

function buildCity(gen, s, W) {
  const { x: X, z: Z, y: fy, rad } = s;
  const seed = gen.seed;
  for (let z = W.oz; z < W.oz + CS; z++) for (let x = W.ox; x < W.ox + CS; x++) {
    const dx = x - X, dz = z - Z;
    const d = Math.hypot(dx, dz) / (rad * (0.9 + 0.1 * gen.nD.noise2(x * 0.08, z * 0.08)));
    if (d >= 1) continue;
    const surf = gen.column(x, z).h - 5;
    const hgt = Math.floor(4 + 13 * Math.sqrt(Math.max(0, 1 - d * d)));
    const gx = ((dx % 8) + 8) % 8, gz = ((dz % 8) + 8) % 8;
    const moss = gen.nE.noise2(x * 0.09 + 77, z * 0.09) > 0.18;
    W.set(x, fy - 1, z, B.cobbled_slate);
    W.set(x, fy - 2, z, B.cobbled_slate);
    W.set(x, fy, z, moss ? B.deep_moss : (gx === 0 || gz === 0) ? B.polished_basalt : B.slate_tiles);
    for (let y = fy + 1; y <= fy + hgt && y < surf; y++) W.set(x, y, z, 0);
    const ceil = fy + hgt + 1;
    if (ceil < surf && W.get(x, ceil, z) > 0) W.set(x, ceil, z, moss ? B.deep_moss : B.slate);
    if (gx === 0 && gz === 0 && d < 0.85) { W.set(x, fy + 1, z, B.polished_basalt); W.set(x, fy + 2, z, B.deep_lamp); }
  }
  // дома-руины
  for (const p of s.parts) {
    if (!W.hits(p.x, p.z, p.x + p.w, p.z + p.d)) continue;
    const x1 = p.x + p.w - 1, z1 = p.z + p.d - 1, mx = p.x + (p.w >> 1), mz = p.z + (p.d >> 1);
    const [ddx, ddz] = [[mx, p.z], [x1, mz], [mx, z1], [p.x, mz]][p.door];
    for (let z = p.z; z <= z1; z++) for (let x = p.x; x <= x1; x++) {
      W.set(x, fy, z, B.polished_slate);
      for (let y = fy + 1; y <= fy + p.h + 2; y++) W.set(x, y, z, 0);
      const edge = x === p.x || x === x1 || z === p.z || z === z1;
      if (!edge) continue;
      const top = p.h - (hash(seed, x, z, 31) % 3);
      for (let k = 1; k <= top; k++) {
        if (x === ddx && z === ddz && k <= 2) continue;
        const v = rnd01(seed, x, fy + k, z, 32);
        W.set(x, fy + k, z, v < 0.18 ? B.cobbled_slate : v < 0.25 ? B.chiseled_slate : B.slate_bricks);
      }
    }
    if (p.lamp) W.set(mx, fy + 1, mz, B.deep_lamp);
    if (p.chest) W.set(p.x + 1, fy + 1, p.z + 1, B.chest);
  }
  // Врата в центре
  for (let x = X - 6; x <= X + 6; x++) for (let z = Z - 1; z <= Z + 1; z++) for (let y = fy + 1; y <= fy + 12; y++) {
    const leg = Math.abs(x - X) >= 4;
    const lintel = y >= fy + 10;
    if (!leg && !lintel) { W.set(x, y, z, 0); continue; }
    const edge = Math.abs(x - X) === 6 || Math.abs(x - X) === 4 || y === fy + 12 || y === fy + 10;
    W.set(x, y, z, y === fy + 1 ? B.chiseled_slate : edge ? B.polished_basalt : B.smooth_basalt);
  }
  for (let x = X - 3; x <= X + 3; x++) W.set(x, fy + 9, Z, B.deep_moss);
  W.set(X - 5, fy + 13, Z, B.deep_lamp); W.set(X + 5, fy + 13, Z, B.deep_lamp); W.set(X, fy + 13, Z, B.deep_lamp);
  W.set(X - 2, fy + 1, Z + 3, B.chest); W.set(X + 2, fy + 1, Z - 3, B.chest);
}

// ---------- что здесь? ----------
export function structureAt(gen, x, z, y) {
  if (gen.type !== 'normal') return null;
  const plan = regionPlan(gen, Math.floor(x / RS), Math.floor(z / RS));
  for (const s of plan) {
    if (s.kind === 'village') {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 < s.rad * s.rad && (y === undefined || y > SEA - 8)) return s;
    } else if (y === undefined) continue;
    else if (s.kind === 'city') {
      if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.rad + 2) ** 2 && y >= s.y - 3 && y <= s.top) return s;
    } else if (s.kind === 'stronghold') {
      if (s.parts.some((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && y >= q.y0 && y <= q.y1)) return s;
    } else if (s.kind === 'mine') {
      if (Math.abs(y - s.y) > 5 || x < s.minx || x > s.maxx || z < s.minz || z > s.maxz) continue;
      if (s.segs.some((g) => x >= g.x0 - 2 && x <= g.x1 + 2 && z >= g.z0 - 2 && z <= g.z1 + 2)) return s;
      if (s.rooms.some((rm) => Math.abs(x - rm.x) <= rm.rad + 1 && Math.abs(z - rm.z) <= rm.rad + 1)) return s;
    }
  }
  return null;
}

// случайное место внутри постройки (для появления жителей, куриц, Стража)
export function randomSpot(s, rnd = Math.random) {
  if (s.kind === 'stronghold') { const q = s.parts[rnd() * s.parts.length | 0]; return { x: Math.floor(q.x0 + 1 + rnd() * (q.x1 - q.x0 - 1)), z: Math.floor(q.z0 + 1 + rnd() * (q.z1 - q.z0 - 1)), y: q.y0 + 1 }; }
  if (s.kind === 'village') { const a = rnd() * Math.PI * 2, d = rnd() * 16; return { x: Math.floor(s.x + Math.cos(a) * d), z: Math.floor(s.z + Math.sin(a) * d), y: null }; }
  if (s.kind === 'city') { const a = rnd() * Math.PI * 2, d = rnd() * s.rad * 0.7; return { x: Math.floor(s.x + Math.cos(a) * d), z: Math.floor(s.z + Math.sin(a) * d), y: s.y + 1 }; }
  const g = s.segs[rnd() * s.segs.length | 0];
  if (!g) return null;
  return { x: g.x0 + Math.floor(rnd() * (g.x1 - g.x0 + 1)), z: g.z0 + Math.floor(rnd() * (g.z1 - g.z0 + 1)), y: s.y };
}

// ближайшая постройка нужного вида (для команды /найти)
export function findNearest(gen, test, x, z, maxR = 12) {
  let best = null, bd = Infinity;
  const rx0 = Math.floor(x / RS), rz0 = Math.floor(z / RS);
  for (let r = 0; r <= maxR; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      for (const s of regionPlan(gen, rx0 + dx, rz0 + dz)) {
        if (!test(s)) continue;
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bd) { bd = d; best = s; }
      }
    }
    if (best && bd < (r - 0.5) * RS) break;
  }
  return best;
}
