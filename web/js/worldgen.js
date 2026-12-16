// Генерация мира Кубокрафта: обычный мир (биомы, пещеры, руды, деревья) и Пекло.
import { Simplex, rng, hash } from './noise.js?v=0.4.0';
import { BY_KEY } from './blocks.js?v=0.4.0';
import { buildStructures, structureAt, randomSpot, findNearest } from './structures.js?v=0.4.0';

export const CS = 16;   // ширина чанка
export const H = 128;   // высота мира
export const SEA = 44;  // уровень моря
export const END_Y = 52; // поверхность острова в Эндермире

const B = new Proxy({}, { get: (_, k) => BY_KEY[k].id });
const idx = (x, y, z) => (y * CS + z) * CS + x;

// биомы
export const BIOMES = {
  ocean: 'Океан', beach: 'Пляж', plains: 'Равнина', forest: 'Лес', birch: 'Березняк', dark: 'Тёмный лес',
  taiga: 'Снежная тайга', desert: 'Пустыня', badlands: 'Красные скалы', savanna: 'Саванна', jungle: 'Джунгли',
  cherry: 'Вишнёвая роща', swamp: 'Мангровое болото', mountain: 'Горы', peak: 'Снежные пики',
  frozen_ocean: 'Ледяное море', snowy: 'Снежная равнина', bamboo: 'Бамбуковые джунгли', pale: 'Седой лес', end: 'Эндермир',
};

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Gen {
  constructor(seed, type = 'normal') {
    this.seed = seed >>> 0;
    this.type = type;
    const s = this.seed;
    this.nC = new Simplex(s ^ 0x1111); this.nH = new Simplex(s ^ 0x2222); this.nM = new Simplex(s ^ 0x3333);
    this.nT = new Simplex(s ^ 0x4444); this.nW = new Simplex(s ^ 0x5555); this.nV = new Simplex(s ^ 0x6666);
    this.nA = new Simplex(s ^ 0x7777); this.nB = new Simplex(s ^ 0x8888); this.nK = new Simplex(s ^ 0x9999);
    this.nE = new Simplex(s ^ 0xaaaa); this.nD = new Simplex(s ^ 0xbbbb);
    this.cache = new Map();
  }

  // высота и биом столбца (чистая функция координат)
  column(x, z) {
    const key = x * 100003 + z;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.type === 'flat') {
      c = { h: 40, biome: 'plains', temp: 0, wet: 0 };
    } else if (this.type === 'end') {
      c = { h: this.endIsland(x, z) ? END_Y : 0, biome: 'end', temp: 0, wet: 0 };
    } else {
      const cont = this.nC.fbm2(x * 0.0021, z * 0.0021, 3);
      const temp = this.nT.fbm2(x * 0.0012 + 31, z * 0.0012, 2) * 1.6;
      const wet = this.nW.fbm2(x * 0.0014 - 77, z * 0.0014, 2) * 1.6;
      const vari = this.nV.fbm2(x * 0.004, z * 0.004, 2);
      let h = SEA + 4 + cont * 26;
      const flat = temp > 0.35 && wet < -0.15 ? 0.35 : (wet > 0.35 ? 0.3 : 1);
      h += this.nH.fbm2(x * 0.011, z * 0.011, 4) * 8 * flat;
      const ridge = 1 - Math.abs(this.nM.fbm2(x * 0.0042, z * 0.0042, 3));
      const m = Math.max(0, ridge - 0.7) / 0.3;
      h += m * m * 58 * smooth(0.0, 0.3, cont);
      h = Math.floor(Math.max(4, Math.min(H - 14, h)));
      let biome;
      if (h < SEA) biome = temp < -0.3 ? 'frozen_ocean' : 'ocean';
      else if (h > SEA + 46) biome = 'peak';
      else if (h > SEA + 28) biome = 'mountain';
      else if (temp < -0.35) biome = wet < -0.1 ? 'snowy' : 'taiga';
      else if (h <= SEA + 1 && wet < 0.4) biome = 'beach';
      else if (temp > 0.35) biome = wet < -0.15 ? (vari > 0.25 ? 'badlands' : 'desert') : (wet < 0.15 ? 'savanna' : 'jungle');
      else if (wet < -0.3) biome = vari > 0.35 ? 'cherry' : 'plains';
      else if (wet < 0.05) biome = vari > 0.3 ? 'birch' : 'forest';
      else if (wet < 0.3) biome = 'dark';
      else biome = 'swamp';
      if (biome === 'swamp' && h > SEA + 2) h = SEA + 1 + ((h - SEA) >> 2);
      // в одних джунглях растёт бамбук, в других — нет; часть тёмного леса — Седой лес
      if (biome === 'jungle' && this.nE.noise2(x * 0.006 + 300, z * 0.006 - 41) > 0.12) biome = 'bamboo';
      if (biome === 'dark' && this.nE.noise2(x * 0.005 - 200, z * 0.005 + 50) > 0.15) biome = 'pale';
      c = { h, biome, temp, wet };
    }
    if (this.cache.size > 40000) this.cache.clear();
    this.cache.set(key, c);
    return c;
  }

  findSpawn() {
    for (let r = 0; r < 400; r += 4) {
      for (let a = 0; a < 16; a++) {
        const x = Math.round(Math.cos(a / 16 * Math.PI * 2) * r), z = Math.round(Math.sin(a / 16 * Math.PI * 2) * r);
        const c = this.column(x, z);
        if (c.h > SEA + 1 && !['ocean', 'frozen_ocean', 'mountain', 'peak', 'swamp'].includes(c.biome)) return { x: x + 0.5, y: c.h + 1.01, z: z + 0.5 };
      }
    }
    return { x: 0.5, y: this.column(0, 0).h + 2, z: 0.5 };
  }

  generate(cx, cz) {
    const data = new Uint16Array(CS * CS * H);
    if (this.type === 'hell') this.genHell(data, cx, cz);
    else if (this.type === 'end') this.genEnd(data, cx, cz);
    else if (this.type === 'flat') this.genFlat(data);
    else this.genNormal(data, cx, cz);
    return data;
  }

  genFlat(data) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      data[idx(x, 0, z)] = B.bedrock;
      for (let y = 1; y < 37; y++) data[idx(x, y, z)] = B.stone;
      for (let y = 37; y < 40; y++) data[idx(x, y, z)] = B.dirt;
      data[idx(x, 40, z)] = B.grass;
    }
  }

  // 3D-шум для пещер на грубой сетке (каждые 4 блока) + сглаживание
  caveGrid(cx, cz, n, sx, sy) {
    const g = new Float32Array(5 * 5 * (H / 4 + 1));
    let i = 0;
    for (let gy = 0; gy <= H / 4; gy++) for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 5; gx++) {
      g[i++] = n.noise3((cx * CS + gx * 4) * sx, gy * 4 * sy, (cz * CS + gz * 4) * sx);
    }
    return g;
  }

  static sample(g, x, y, z) {
    const fx = x / 4, fy = y / 4, fz = z / 4;
    const x0 = Math.min(3, fx | 0), y0 = Math.min(H / 4 - 1, fy | 0), z0 = Math.min(3, fz | 0);
    const tx = fx - x0, ty = fy - y0, tz = fz - z0;
    const at = (a, b, c) => g[(b * 5 + c) * 5 + a];
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(at(x0, y0, z0), at(x0 + 1, y0, z0), tx), l(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), tx), tz),
      l(l(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), tx), l(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), tx), tz),
      ty,
    );
  }

  genNormal(data, cx, cz) {
    const gA = this.caveGrid(cx, cz, this.nA, 1 / 30, 1 / 20);
    const gB = this.caveGrid(cx, cz, this.nB, 1 / 30, 1 / 20);
    const gK = this.caveGrid(cx, cz, this.nK, 1 / 56, 1 / 30);
    const r = rng(hash(this.seed, cx, cz, 1));
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const col = this.column(wx, wz);
      const h = col.h, bi = col.biome;
      const hs = hash(this.seed, wx, wz);
      data[idx(x, 0, z)] = B.bedrock;
      if (hs & 1) data[idx(x, 1, z)] = B.bedrock;
      // слой сланца плавно начинается ниже 16
      const slateTop = 12 + ((hs >>> 3) & 7);
      for (let y = data[idx(x, 1, z)] ? 2 : 1; y <= h; y++) data[idx(x, y, z)] = y < slateTop ? B.slate : B.stone;
      // поверхность
      let top = B.grass, fill = B.dirt, depth = 3;
      switch (bi) {
        case 'ocean': case 'frozen_ocean': top = h < SEA - 7 ? B.gravel : B.sand; fill = top; break;
        case 'snowy': top = B.grass_snow; break;
        case 'beach': top = B.sand; fill = B.sand; depth = 4; break;
        case 'desert': top = B.sand; fill = B.sand; depth = 4; break;
        case 'badlands': top = B.red_sand; fill = B.terracotta; depth = 10; break;
        case 'taiga': top = B.grass_snow; break;
        case 'savanna': top = (hs >>> 7) % 9 === 0 ? B.coarse_dirt : B.grass; break;
        case 'dark': top = (hs >>> 7) % 6 === 0 ? B.podzol : B.grass; break;
        case 'bamboo': top = (hs >>> 7) % 4 === 0 ? B.podzol : B.grass; break;
        case 'pale': top = (hs >>> 7) % 4 === 0 ? B.grass : B.pale_moss_block; break;
        case 'swamp': top = h <= SEA ? B.mud : ((hs >>> 7) % 3 ? B.grass : B.mud); fill = B.mud; break;
        case 'mountain': top = h > SEA + 38 ? B.stone : B.grass; depth = h > SEA + 38 ? 0 : 2; if (h > SEA + 40 && (hs >>> 5) % 4 === 0) top = B.calcite; break;
        case 'peak': top = B.snow; fill = B.stone; depth = 1; break;
      }
      for (let k = 1; k <= depth && h - k > 0; k++) data[idx(x, h - k, z)] = fill;
      if (bi === 'desert') for (let k = depth + 1; k <= depth + 3 && h - k > 1; k++) data[idx(x, h - k, z)] = B.sandstone;
      if (bi === 'badlands') {
        const BANDS = [B.terracotta_orange, B.terracotta, B.terracotta_yellow, B.terracotta_red, B.terracotta, B.terracotta_brown, B.terracotta_white, B.terracotta_light_gray];
        for (let y = h - depth; y < h; y++) if (y > 1) data[idx(x, y, z)] = BANDS[(y + 1000) % BANDS.length];
      }
      data[idx(x, h, z)] = top;
      // вода и лёд
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = B.water;
      if (h < SEA && col.temp < -0.35) data[idx(x, SEA, z)] = B.ice;
      // ледяное море: лёд с полыньями и айсберги
      if (bi === 'frozen_ocean') {
        if (this.nD.noise2(wx * 0.06, wz * 0.06) > -0.35) data[idx(x, SEA, z)] = B.ice;
        const berg = this.nE.noise2(wx * 0.035 + 99, wz * 0.035);
        if (berg > 0.42) {
          const bh = Math.floor((berg - 0.42) * 45);
          for (let y = Math.max(h + 1, SEA - bh); y <= SEA + bh && y < H - 2; y++) data[idx(x, y, z)] = (berg > 0.58 && y < SEA + bh - 2 && y > SEA - bh + 2) ? B.blue_ice : B.packed_ice;
          if (SEA + bh + 1 < H) data[idx(x, SEA + bh + 1, z)] = B.snow;
        }
      }
      // пещеры
      const wet = h <= SEA + 1;
      const entrance = this.nE.noise2(wx * 0.02, wz * 0.02) > 0.62;
      const capTop = wet ? h - 6 : (entrance ? h + 1 : h - 3);
      for (let y = 2; y < capTop && y < H - 1; y++) {
        const a = Gen.sample(gA, x, y, z), b = Gen.sample(gB, x, y, z);
        let carve = a * a + b * b < 0.0055 * (y < 20 ? 1.6 : 1);
        if (!carve && y < 40) carve = Gen.sample(gK, x, y, z) > 0.58 + (40 - y) * 0.002;
        if (carve) data[idx(x, y, z)] = y <= 8 ? B.lava : 0;
      }
      // подземные биомы: ледяные, цветущие, капельные пещеры и глубинная тьма
      const cb = this.nV.noise2(wx * 0.011 + 500, wz * 0.011 - 300);
      const dd = this.nE.noise2(wx * 0.013 - 900, wz * 0.013 + 300);
      const cold = col.temp < -0.3;
      const L = CS * CS;
      for (let y = 9; y < capTop && y < H - 2; y++) {
        const j = idx(x, y, z);
        if (data[j] !== 0) continue;
        const below = data[j - L], above = data[j + L];
        const rockB = below === B.stone || below === B.slate, rockA = above === B.stone || above === B.slate;
        if (!rockB && !rockA) continue;
        const hv = hash(this.seed, wx, y, wz, 8) & 255;
        if (cold) {
          if (rockB) data[j - L] = hv < 170 ? B.snow : B.packed_ice;
          if (rockA) data[j + L] = hv < 128 ? B.packed_ice : B.ice;
        } else if (y < 22 && dd > 0.3) {
          if (rockB && hv < 190) data[j - L] = B.deep_moss;
          if (rockA && hv < 70) data[j + L] = B.deep_moss;
          if (rockB && hv > 250) data[j] = B.deep_lamp;
        } else if (cb > 0.35) {
          if (rockB) {
            data[j - L] = hv < 30 ? B.clay : B.moss;
            if (hv > 150 && hv < 200) data[j] = B.tall_grass;
            else if (hv >= 200 && hv < 212) data[j] = B.bluebell;
            else if (hv >= 212 && hv < 218) data[j] = B.mushroom_brown;
          }
          if (rockA) {
            data[j + L] = B.moss;
            if (hv < 40 && data[j] === 0) { data[j] = B.oak_leaves; if (hv < 15 && data[j - L] === 0) data[j - L] = B.oak_leaves; }
          }
        } else if (cb < -0.4) {
          if (rockB) { data[j - L] = B.dripstone; if (hv < 35) { const n = 1 + (hv % 3); for (let k = 0; k < n && data[j + k * L] === 0; k++) data[j + k * L] = B.dripstone; } }
          if (rockA) { data[j + L] = B.dripstone; if (hv > 220) { const n = 1 + (hv % 3); for (let k = 0; k < n && y - k > 9 && data[j - k * L] === 0; k++) data[j - k * L] = B.dripstone; } }
        }
      }
    }
    // каменные пятна, руды, обсидиан у лавы
    const blob = (id, n, size, y0, y1, repl, rr = r) => {
      for (let i = 0; i < n; i++) {
        let x = rr() * CS, y = y0 + rr() * (y1 - y0), z = rr() * CS;
        for (let k = 0; k < size; k++) {
          const xi = x | 0, yi = y | 0, zi = z | 0;
          if (xi >= 0 && xi < CS && zi >= 0 && zi < CS && yi > 0 && yi < H) {
            const j = idx(xi, yi, zi), cur = data[j];
            if (repl(cur)) data[j] = typeof id === 'function' ? id(cur) : id;
          }
          x += rr() * 2 - 1; y += rr() * 2 - 1; z += rr() * 2 - 1;
        }
      }
    };
    const isStone = (v) => v === B.stone || v === B.slate;
    const onlyStone = (v) => v === B.stone;
    for (const [k, n] of [['granite', 2], ['diorite', 2], ['andesite', 2], ['tuff', 1], ['gravel', 2], ['dirt', 2], ['clay', 1]]) blob(B[k], n, 26, 4, 70, onlyStone);
    blob(B.calcite, 1, 20, 10, 40, isStone);
    blob(B.dripstone, 1, 22, 8, 40, isStone);
    // аметистовая жеода: снаружи базальт, потом кальцит, внутри аметист и пустота
    if (r() < 0.06) {
      const gx = 5 + (r() * 6 | 0), gz = 5 + (r() * 6 | 0), gyc = 12 + (r() * 22 | 0), R0 = 4.6 + r();
      for (let y = gyc - 6; y <= gyc + 6; y++) for (let z = gz - 6; z <= gz + 6; z++) for (let x = gx - 6; x <= gx + 6; x++) {
        if (x < 0 || x >= CS || z < 0 || z >= CS || y < 2) continue;
        if (y >= this.column(cx * CS + x, cz * CS + z).h - 4) continue;
        const d = Math.hypot(x - gx, (y - gyc) * 1.1, z - gz) + ((hash(this.seed, x, y, z, cx, cz) & 255) / 255 - 0.5) * 0.6;
        const id = d < R0 - 2.2 ? 0 : d < R0 - 1.3 ? B.amethyst : d < R0 - 0.5 ? B.calcite : d < R0 + 0.3 ? B.smooth_basalt : -1;
        if (id >= 0) data[idx(x, y, z)] = id;
      }
    }
    const ore = (key, n, size, y0, y1) => blob((cur) => (cur === B.slate ? B['slate_' + key] : B[key]), n, size, y0, y1, isStone);
    ore('coal_ore', 14, 9, 6, 110);
    ore('copper_ore', 8, 8, 8, 72);
    ore('iron_ore', 9, 6, 2, 64);
    ore('gold_ore', 4, 5, 2, 34);
    ore('diamond_ore', 2, 4, 1, 16);
    ore('lapis_ore', 2, 5, 2, 34);
    ore('red_ore', 3, 6, 1, 16);
    blob(B.obsidian, 3, 4, 2, 11, isStone);
    // изумруды — только в горах
    const mid = this.column(cx * CS + 8, cz * CS + 8);
    if (mid.biome === 'mountain' || mid.biome === 'peak') ore('emerald_ore', 4, 1, 24, 110);
    // деревья и растения из соседних чанков (чтобы кроны не обрезались на границе)
    this.decorate(data, cx, cz);
    // тайник — редкая комната с сундуком
    const dr = rng(hash(this.seed, cx, cz, 9));
    if (dr() < 0.025) this.dungeon(data, dr);
    // деревни, шахты, Тёмный город
    buildStructures(this, data, cx, cz);
  }

  structureAt(x, z, y) { return structureAt(this, x, z, y); }
  randomSpot(s, rnd) { return randomSpot(s, rnd); }
  findNearest(test, x, z) { return findNearest(this, test, x, z); }

  dungeon(data, r) {
    const x0 = 3 + (r() * 6 | 0), z0 = 3 + (r() * 6 | 0), y0 = 12 + (r() * 22 | 0);
    for (let y = y0; y < y0 + 5; y++) for (let z = z0; z < z0 + 7; z++) for (let x = x0; x < x0 + 7; x++) {
      const wall = y === y0 || y === y0 + 4 || x === x0 || x === x0 + 6 || z === z0 || z === z0 + 6;
      data[idx(x, y, z)] = wall ? (r() < 0.4 ? B.mossy_cobble : B.cobble) : 0;
    }
    data[idx(x0 + 3, y0 + 1, z0 + 3)] = B.spawner | ([8, 9, 10, 0][r() * 4 | 0] << 12); // гниляк, костяк, паук или тенёк
    data[idx(x0 + 1, y0 + 1, z0 + 5)] = B.chest;
    data[idx(x0 + 1, y0 + 1, z0 + 1)] = B.torch;
    data[idx(x0 + 5, y0 + 1, z0 + 5)] = B.torch;
  }

  decorate(data, cx, cz) {
    const set = (wx, y, wz, id, force) => {
      const x = wx - cx * CS, z = wz - cz * CS;
      if (x < 0 || x >= CS || z < 0 || z >= CS || y < 1 || y >= H) return;
      const j = idx(x, y, z);
      const cur = data[j];
      if (force || cur === 0 || cur === B.tall_grass || cur === B.fern) data[j] = id;
    };
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ncx = cx + dx, ncz = cz + dz;
      const r = rng(hash(this.seed, ncx, ncz, 7));
      const mid = this.column(ncx * CS + 8, ncz * CS + 8).biome;
      const COUNT = { bamboo: 3, pale: 9, forest: 8, birch: 8, dark: 12, taiga: 6, jungle: 14, cherry: 5, swamp: 5, savanna: 2, plains: 1, mountain: 2, desert: 3, badlands: 1, snowy: 2 };
      const n = COUNT[mid] || 0;
      for (let i = 0; i < n; i++) {
        const wx = ncx * CS + (r() * CS | 0), wz = ncz * CS + (r() * CS | 0);
        const roll = r(), roll2 = r();
        const c = this.column(wx, wz);
        if (c.h <= SEA && c.biome !== 'swamp') continue;
        if (this.structureAt(wx, wz)) continue; // в деревне деревья не растут
        if (mid === 'plains' && roll2 > 0.5) continue;
        const y = c.h + 1;
        const kind = this.treeKind(c.biome, roll);
        if (!kind) continue;
        this.tree(kind, wx, y, wz, r, set, c.biome);
      }
    }
    // трава и цветы — только в своём чанке
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const c = this.column(wx, wz);
      const y = c.h + 1;
      if (y >= H) continue;
      const ground = data[idx(x, c.h, z)];
      if (data[idx(x, y, z)] !== 0) continue;
      const hs = hash(this.seed, wx, wz, 3) / 4294967296;
      const fl = this.nD.noise2(wx * 0.05, wz * 0.05);
      // тростник у воды
      if ((ground === B.grass || ground === B.sand || ground === B.mud) && c.h === SEA && hs > 0.86 && hs < 0.93 && c.biome !== 'frozen_ocean'
        && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => this.column(wx + dx, wz + dz).h < SEA)) {
        const n = 1 + ((hs * 7919 | 0) % 3);
        for (let k = 0; k < n && y + k < H; k++) data[idx(x, y + k, z)] = B.sugar_cane;
        continue;
      }
      // бамбук — рощами
      if (c.biome === 'bamboo' && (ground === B.grass || ground === B.podzol) && hs < 0.11 + Math.max(0, fl) * 0.25) {
        const n = 5 + ((hs * 104729 | 0) % 9);
        for (let k = 0; k < n && y + k < H - 1; k++) { if (data[idx(x, y + k, z)] !== 0) break; data[idx(x, y + k, z)] = B.bamboo; }
        continue;
      }
      if (c.biome === 'pale' && (ground === B.grass || ground === B.pale_moss_block)) {
        if (hs < 0.12) data[idx(x, y, z)] = B.pale_moss_carpet;
        else if (hs < 0.135) data[idx(x, y, z)] = B.eyeblossom;
        else if (hs < 0.16) data[idx(x, y, z)] = ground === B.grass ? B.tall_grass : B.pale_moss_carpet;
        else if (hs > 0.997) data[idx(x, y, z)] = B.resin_clump;
        continue;
      }
      if (ground === B.grass) {
        const FLOWERS = c.biome === 'cherry' ? [B.tulip_pink, B.tulip_white, B.daisy] : c.biome === 'plains' ? [B.daisy, B.dandelion, B.poppy, B.cornflower, B.tulip_red, B.tulip_orange] : [B.dandelion, B.poppy, B.bluebell];
        if (hs < (c.biome === 'plains' ? 0.16 : 0.07)) data[idx(x, y, z)] = c.biome === 'jungle' || c.biome === 'taiga' ? B.fern : B.tall_grass;
        else if (hs < 0.17 + (fl > 0.4 ? 0.08 : 0.005)) data[idx(x, y, z)] = FLOWERS[(hs * 997 | 0) % FLOWERS.length];
        else if (c.biome === 'jungle' && hs > 0.995) data[idx(x, y, z)] = B.melon;
        else if (c.biome === 'plains' && hs > 0.9993) data[idx(x, y, z)] = B.pumpkin;
        else if (c.biome === 'plains' && hs > 0.9989) data[idx(x, y, z)] = B.hay;
        else if ((c.biome === 'dark' || c.biome === 'swamp') && hs > 0.985) data[idx(x, y, z)] = hs > 0.993 ? B.mushroom_red : B.mushroom_brown;
      } else if (ground === B.sand && (c.biome === 'desert') && hs < 0.012) {
        data[idx(x, y, z)] = B.dead_bush;
      } else if (ground === B.red_sand && hs < 0.01) {
        data[idx(x, y, z)] = B.dead_bush;
      } else if (ground === B.grass_snow && hs < (c.biome === 'snowy' ? 0.01 : 0.04)) {
        data[idx(x, y, z)] = B.fern;
      }
    }
  }

  treeKind(biome, roll) {
    switch (biome) {
      case 'forest': return roll < 0.75 ? 'oak' : 'birch';
      case 'birch': return 'birch';
      case 'dark': return roll < 0.8 ? 'dark_oak' : 'oak';
      case 'plains': return 'oak';
      case 'taiga': case 'mountain': return 'spruce';
      case 'snowy': return roll < 0.4 ? 'spike' : 'spruce';
      case 'jungle': return roll < 0.85 ? 'jungle' : 'oak';
      case 'bamboo': return roll < 0.6 ? 'jungle' : 'oak';
      case 'pale': return 'pale_oak';
      case 'cherry': return 'cherry';
      case 'swamp': return 'mangrove';
      case 'savanna': return 'acacia';
      case 'desert': case 'badlands': return 'cactus';
      default: return null;
    }
  }

  tree(kind, x, y, z, r, set, biome) {
    const ball = (cy, rad, leaf, squash = 1) => {
      const R = Math.ceil(rad);
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const rr = r();
        if (dx * dx + dz * dz + (dy * squash) * (dy * squash) <= rad * rad + rr * 0.8 - 0.4) set(x + dx, cy + dy, z + dz, leaf);
      }
    };
    if (kind === 'cactus') {
      const n = 1 + (r() * 3 | 0);
      for (let i = 0; i < n; i++) set(x, y + i, z, B.cactus);
      return;
    }
    if (kind === 'spike') {
      // ледяной шпиль
      const th = 7 + (r() * 14 | 0);
      for (let i = 0; i < th; i++) {
        const rad = Math.max(0, 1.7 * (1 - i / th));
        const R = Math.ceil(rad);
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= rad * rad + 0.3) set(x + dx, y + i, z + dz, B.packed_ice, true);
      }
      return;
    }
    if (kind === 'pale_oak') {
      // седой дуб: толстый ствол 2×2, серая крона, висячий мох; в некоторых — Сердце скрипня
      const th = 6 + (r() * 4 | 0);
      set(x, y - 1, z, B.dirt, true);
      const heart = r() < 0.1;
      for (let i = 0; i < th; i++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + dx, y + i, z + dz, heart && i === 3 && !dx && !dz ? B.creaking_heart : B.pale_oak_log, true);
      ball(y + th, 3.4, B.pale_oak_leaves, 1.8);
      for (let i = 0; i < 10; i++) {
        const dx = Math.round((r() - 0.5) * 6), dz = Math.round((r() - 0.5) * 6);
        if (dx * dx + dz * dz > 9 || (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1)) continue;
        const len = 1 + (r() * 3 | 0);
        for (let k = 0; k < len; k++) set(x + dx, y + th - 2 - k, z + dz, B.pale_hanging_moss);
      }
      return;
    }
    const LOG = { oak: B.oak_log, birch: B.birch_log, dark_oak: B.dark_oak_log, spruce: B.spruce_log, jungle: B.jungle_log, cherry: B.cherry_log, mangrove: B.mangrove_log, acacia: B.acacia_log }[kind];
    const LEAF = { oak: B.oak_leaves, birch: B.birch_leaves, dark_oak: B.dark_oak_leaves, spruce: B.spruce_leaves, jungle: B.jungle_leaves, cherry: B.cherry_leaves, mangrove: B.mangrove_leaves, acacia: B.acacia_leaves }[kind];
    set(x, y - 1, z, B.dirt, true);
    if (kind === 'spruce') {
      const th = 6 + (r() * 4 | 0);
      for (let i = 0; i < th; i++) set(x, y + i, z, LOG, true);
      for (let ly = y + 2; ly <= y + th + 1; ly++) {
        const rad = Math.max(0.6, (y + th + 1 - ly) * 0.42 + ((ly - y) % 2 ? 0.6 : 0));
        const R = Math.ceil(rad);
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= rad * rad) set(x + dx, ly, z + dz, LEAF);
      }
      set(x, y + th + 1, z, LEAF);
      if (biome === 'taiga') set(x, y + th + 2, z, B.snow);
      return;
    }
    if (kind === 'birch') {
      const th = 5 + (r() * 3 | 0);
      for (let i = 0; i < th; i++) set(x, y + i, z, LOG, true);
      ball(y + th - 1, 2.0, LEAF, 0.7);
      return;
    }
    if (kind === 'jungle') {
      const th = 8 + (r() * 6 | 0);
      for (let i = 0; i < th; i++) set(x, y + i, z, LOG, true);
      ball(y + th, 3.0, LEAF, 1.6);
      ball(y + (th >> 1), 1.4, LEAF, 1.5);
      return;
    }
    if (kind === 'dark_oak') {
      const th = 5 + (r() * 3 | 0);
      for (let i = 0; i < th; i++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + dx, y + i, z + dz, LOG, true);
      ball(y + th, 3.4, LEAF, 1.8);
      return;
    }
    if (kind === 'acacia') {
      const th = 4 + (r() * 2 | 0);
      const dir = r() < 0.5 ? 1 : -1;
      for (let i = 0; i < th; i++) set(x + (i > 2 ? dir * (i - 2) : 0), y + i, z, LOG, true);
      const tx = x + dir * (th - 3);
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(dx) + Math.abs(dz) <= 4 && r() > 0.1) set(tx + dx, y + th, z + dz, LEAF);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) set(tx + dx, y + th + 1, z + dz, LEAF);
      return;
    }
    if (kind === 'mangrove') {
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let i = -1; i < 2; i++) set(x + dx, y + i, z + dz, LOG, true);
      const th = 5 + (r() * 3 | 0);
      for (let i = 0; i < th; i++) set(x, y + 1 + i, z, LOG, true);
      ball(y + th + 1, 2.6, LEAF, 1.4);
      return;
    }
    if (kind === 'cherry') {
      const th = 4 + (r() * 2 | 0);
      for (let i = 0; i < th; i++) set(x, y + i, z, LOG, true);
      set(x + 1, y + th - 1, z, LOG, true); set(x - 1, y + th - 1, z, LOG, true);
      ball(y + th, 3.0, LEAF, 1.5);
      return;
    }
    // дуб
    const th = 4 + (r() * 3 | 0);
    for (let i = 0; i < th; i++) set(x, y + i, z, LOG, true);
    ball(y + th - 1, 2.5, LEAF, 1.1);
    if (r() < 0.05) set(x, y + th + 1, z, LEAF);
  }

  // ---------- ПЕКЛО ----------
  genHell(data, cx, cz) {
    const gA = this.caveGrid(cx, cz, this.nA, 1 / 44, 1 / 26);
    const gB = this.caveGrid(cx, cz, this.nB, 1 / 18, 1 / 12);
    const LAVA_Y = 30, TOP = 100;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const region = this.nW.noise2(wx * 0.006, wz * 0.006);
      const hs = hash(this.seed, wx, wz, 5);
      for (let y = 0; y < H; y++) {
        let id;
        if (y === 0 || y >= TOP + ((hs >>> (y & 7)) & 1)) id = B.bedrock;
        else {
          const g = Math.max(0, (22 - y) / 22) * 1.4 + Math.max(0, (y - (TOP - 26)) / 26) * 1.4;
          const d = Gen.sample(gA, x, y, z) + Gen.sample(gB, x, y, z) * 0.35 + g - 0.18;
          if (d > 0) id = region > 0.35 ? (y % 9 < 5 ? B.basalt : B.blackstone) : B.pekelnik;
          else id = y <= LAVA_Y ? B.lava : 0;
        }
        data[idx(x, y, z)] = id;
      }
      // поверхность пола: песок душ / магма
      for (let y = 1; y < TOP - 1; y++) {
        const j = idx(x, y, z);
        if (data[j] === B.pekelnik && data[idx(x, y + 1, z)] === 0) {
          if (region < -0.3) { data[j] = (hs & 3) ? B.soul_sand : B.soul_soil; if (data[j] === B.soul_sand && ((hs >>> 9) + y) % 23 === 0) data[idx(x, y + 1, z)] = B.hell_wart_plant; }
          else if (y <= LAVA_Y + 3 && (hs % 5 === 0)) data[j] = B.magma;
        }
        // светокамень свисает с потолка
        if (y > 60 && data[j] === 0 && data[idx(x, y + 1, z)] === B.pekelnik && hs % 37 === 0) {
          for (let k = 0; k < 1 + (hs % 4); k++) if (data[idx(x, y - k, z)] === 0) data[idx(x, y - k, z)] = B.glowstone;
        }
      }
    }
    const r = rng(hash(this.seed, cx, cz, 66));
    const blob = (id, n, size, y0, y1) => {
      for (let i = 0; i < n; i++) {
        let x = r() * CS, y = y0 + r() * (y1 - y0), z = r() * CS;
        for (let k = 0; k < size; k++) {
          const xi = x | 0, yi = y | 0, zi = z | 0;
          if (xi >= 0 && xi < CS && zi >= 0 && zi < CS && yi > 0 && yi < H && data[idx(xi, yi, zi)] === B.pekelnik) data[idx(xi, yi, zi)] = id;
          x += r() * 2 - 1; y += r() * 2 - 1; z += r() * 2 - 1;
        }
      }
    };
    blob(B.hell_quartz_ore, 12, 7, 10, 96);
    blob(B.hell_gold_ore, 8, 5, 10, 96);
    blob(B.peklit_ore, 2, 1, 8, 22);
    blob(B.blackstone, 2, 20, 5, 90);
    // пекельная крепость: редкий мостик из кирпича
    if (r() < 0.04) {
      const y = 50 + (r() * 20 | 0), z = 6 + (r() * 4 | 0);
      for (let x = 0; x < CS; x++) for (let dz = -2; dz <= 2; dz++) {
        data[idx(x, y, z + dz)] = B.pekel_bricks;
        for (let k = 1; k < 4; k++) data[idx(x, y + k, z + dz)] = (Math.abs(dz) === 2 && k === 1) ? B.pekel_bricks : 0;
      }
      data[idx(8, y + 1, z)] = B.chest;
    }
  }
  // ---------- ЭНДЕРМИР ----------
  // Большой остров из звёздного камня посреди пустоты, вокруг центра — обсидиановые столбы с кристаллами.
  // Далеко от центра — маленькие острова с хорусом.
  endPillars() {
    if (this._pillars) return this._pillars;
    const r = rng(hash(this.seed, 7, 7, 777));
    const out = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + r() * 0.15;
      out.push({ x: Math.round(Math.cos(a) * 34), z: Math.round(Math.sin(a) * 34), r: 2 + (r() * 3 | 0), top: END_Y + 14 + (r() * 26 | 0) });
    }
    return (this._pillars = out);
  }
  endIsland(x, z) {
    // толщина главного острова в этом месте (0 — пусто)
    const d = Math.hypot(x, z) / (78 + this.nH.noise2(x * 0.03, z * 0.03) * 10);
    if (d < 1) return Math.max(2, Math.floor((1 - d * d) * 26));
    // дальние острова
    if (Math.hypot(x, z) > 220) {
      const n = this.nC.fbm2(x * 0.012, z * 0.012, 3);
      if (n > 0.25) return Math.floor((n - 0.25) * 40);
    }
    return 0;
  }
  genEnd(data, cx, cz) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const t = this.endIsland(wx, wz);
      if (!t) continue;
      const top = END_Y + Math.round(this.nV.noise2(wx * 0.05, wz * 0.05) * 2);
      for (let y = top - t; y <= top; y++) if (y > 0) data[idx(x, y, z)] = B.star_stone;
      // хорус на дальних островах
      const hs = hash(this.seed, wx, wz, 88);
      if (Math.hypot(wx, wz) > 220 && hs % 97 === 0) {
        const n = 3 + (hs >>> 8) % 6;
        for (let k = 1; k <= n && top + k < H - 1; k++) data[idx(x, top + k, z)] = B.chorus_plant;
        if (top + n + 1 < H) data[idx(x, top + n + 1, z)] = B.chorus_flower;
      }
    }
    // столбы с кристаллами
    for (const p of this.endPillars()) {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const wx = cx * CS + x, wz = cz * CS + z;
        const d = Math.hypot(wx - p.x, wz - p.z);
        if (d > p.r + 0.3) continue;
        for (let y = END_Y - 6; y <= p.top; y++) data[idx(x, y, z)] = B.obsidian;
        if (wx === p.x && wz === p.z) { data[idx(x, p.top + 1, z)] = B.bedrock; data[idx(x, p.top + 2, z)] = B.end_crystal; }
      }
    }
  }

}
