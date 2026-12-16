// Мир: чанки вокруг игрока, чтение/запись блоков, сборка 3D, тики (рост, окисление меди, падение песка).
import * as THREE from 'three';
import { BLOCKS, BY_KEY, ITEMS } from './blocks.js?v=0.4.1';
import { randomBook } from './enchant.js?v=0.4.1';
import { CS, H } from './worldgen.js?v=0.4.1';
import { buildMesh } from './mesher.js?v=0.4.1';
import { LIGHT } from './shapes.js?v=0.4.1';
import { hash } from './noise.js?v=0.4.1';

export const key = (cx, cz) => cx + ',' + cz;
const STONE = BY_KEY.stone.id, BEDROCK = BY_KEY.bedrock.id;

// сжатие чанка для сохранения: пары (сколько, значение)
export function rleEncode(d) {
  const out = [];
  let prev = d[0], n = 1;
  for (let i = 1; i < d.length; i++) {
    if (d[i] === prev && n < 65535) n++;
    else { out.push(n, prev); prev = d[i]; n = 1; }
  }
  out.push(n, prev);
  return Uint16Array.from(out);
}
export function rleDecode(r) {
  const d = new Uint16Array(CS * CS * H);
  let p = 0;
  for (let i = 0; i < r.length; i += 2) { d.fill(r[i + 1], p, p + r[i]); p += r[i]; }
  return d;
}

class Chunk {
  constructor(cx, cz, data) {
    this.cx = cx; this.cz = cz; this.data = data;
    this.meshes = {}; this.dirty = true; this.modified = false;
    this.scan();
  }
  scan() {
    let top = 0, lights = 0;
    const d = this.data;
    for (let i = 0; i < d.length; i++) {
      const v = d[i] & 4095;
      if (v) { top = (i / (CS * CS)) | 0; if (LIGHT[v]) lights++; }
    }
    this.top = top; this.lights = lights;
  }
}

// цепочка окисления меди
function ageKey(k) {
  if (!k.includes('copper')) return null;
  if (k.startsWith('oxidized_')) return null;
  if (k.startsWith('weathered_')) return 'oxidized_' + k.slice(10);
  if (k.startsWith('exposed_')) return 'weathered_' + k.slice(8);
  return 'exposed_' + k;
}
export function unageKey(k) {
  if (k.startsWith('oxidized_')) return 'weathered_' + k.slice(9);
  if (k.startsWith('weathered_')) return 'exposed_' + k.slice(10);
  if (k.startsWith('exposed_')) return k.slice(8);
  return null;
}

export class World {
  constructor({ gen, dim, scene, atlas, mats, saved }) {
    Object.assign(this, { gen, dim, scene, atlas, mats });
    this.saved = saved || new Map();
    this.chunks = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chests = new Map();
    this.onSet = null;
    this.tickT = 0;
  }

  chunk(cx, cz) { return this.chunks.get(key(cx, cz)); }

  getV(x, y, z) {
    if (y < 0) return BEDROCK;
    if (y >= H) return 0;
    const c = this.chunks.get(key(x >> 4, z >> 4));
    if (!c) return STONE;
    return c.data[(y * CS + (z & 15)) * CS + (x & 15)];
  }
  get(x, y, z) { return this.getV(x, y, z) & 4095; }
  block(x, y, z) { return BLOCKS[this.get(x, y, z)]; }
  loaded(x, z) { return this.chunks.has(key(x >> 4, z >> 4)); }

  set(x, y, z, id, st = 0, opt = {}) {
    if (y < 0 || y >= H) return false;
    const c = this.chunks.get(key(x >> 4, z >> 4));
    if (!c) return false;
    const i = (y * CS + (z & 15)) * CS + (x & 15);
    const old = c.data[i];
    const v = id | (st << 12);
    if (old === v) return false;
    c.data[i] = v;
    c.modified = true;
    if (id && y > c.top) c.top = y;
    const lightChange = LIGHT[old & 4095] || LIGHT[id];
    if (lightChange) c.lights += (LIGHT[id] ? 1 : 0) - (LIGHT[old & 4095] ? 1 : 0);
    this.markDirty(x, z, lightChange);
    if (BLOCKS[old & 4095].chest && id !== (old & 4095)) this.chests.delete(`${x},${y},${z}`);
    if (this.onSet && !opt.remote) this.onSet(x, y, z, v);
    // сухой бетон у воды твердеет
    const nb = BLOCKS[id];
    if (nb && nb.hardens && !opt.remote && this.nearWater(x, y, z)) { this.set(x, y, z, BY_KEY[nb.hardens].id, 0, { noFall: true }); return true; }
    if (!opt.noFall) this.checkFall(x, y, z);
    return true;
  }

  markDirty(x, z, wide) {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!wide) {
        if (dx === -1 && lx !== 0) continue;
        if (dx === 1 && lx !== 15) continue;
        if (dz === -1 && lz !== 0) continue;
        if (dz === 1 && lz !== 15) continue;
      }
      const n = this.chunks.get(key(cx + dx, cz + dz));
      if (n) n.dirty = true;
    }
  }

  nearWater(x, y, z) {
    const wid = BY_KEY.water.id;
    return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => this.get(x + a, y + b, z + c) === wid);
  }

  // песок, гравий, сухой бетон и наковальня падают
  checkFall(x, y, z) {
    const b = BLOCKS[this.get(x, y, z)];
    if (b && b.falls) this.fall(x, y, z);
    const up = BLOCKS[this.get(x, y + 1, z)];
    if (up && up.falls) this.fall(x, y + 1, z);
  }
  fall(x, y, z) {
    let yy = y;
    while (yy > 0) {
      const below = BLOCKS[this.get(x, yy - 1, z)];
      if (below.solid) break;
      yy--;
    }
    if (yy === y) return;
    const v = this.getV(x, y, z);
    // в игре — летит по-настоящему (main.js подключает onFall)
    if (this.onFall) { this.set(x, y, z, 0, 0); this.onFall(v, x, y, z); return; }
    this.set(x, y, z, 0, 0, { noFall: true });
    this.set(x, yy, z, v & 4095, v >> 12, { noFall: true });
    const up = BLOCKS[this.get(x, y + 1, z)];
    if (up && up.falls) this.fall(x, y + 1, z);
  }

  // загрузка/выгрузка чанков вокруг игрока; budget — сколько мс можно потратить
  update(px, pz, radius, budget) {
    const t0 = performance.now();
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    if (!this._order || this._r !== radius) {
      this._r = radius;
      this._order = [];
      for (let dz = -radius - 1; dz <= radius + 1; dz++) for (let dx = -radius - 1; dx <= radius + 1; dx++) {
        if (dx * dx + dz * dz <= (radius + 1.5) * (radius + 1.5)) this._order.push([dx, dz, dx * dx + dz * dz]);
      }
      this._order.sort((a, b) => a[2] - b[2]);
    }
    let pending = 0;
    // сначала строим ближние, потом создаём новые
    for (const [dx, dz, d2] of this._order) {
      if (performance.now() - t0 > budget) { pending++; continue; }
      const cx = pcx + dx, cz = pcz + dz;
      const k = key(cx, cz);
      let c = this.chunks.get(k);
      if (!c) {
        const s = this.saved.get(k);
        c = new Chunk(cx, cz, s ? rleDecode(s) : this.gen.generate(cx, cz));
        if (s) c.modified = true;
        this.chunks.set(k, c);
        for (let ddz = -1; ddz <= 1; ddz++) for (let ddx = -1; ddx <= 1; ddx++) { const n = this.chunks.get(key(cx + ddx, cz + ddz)); if (n) n.dirty = true; }
        pending++;
        continue;
      }
      if (c.dirty && d2 <= radius * radius + 1) {
        const nb = this.neighbors(cx, cz);
        if (nb) { this.remesh(c, nb); }
        else pending++;
      }
    }
    // выгрузка далёких
    if (Math.random() < 0.05) {
      const far = (radius + 3) * (radius + 3);
      for (const [k, c] of this.chunks) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > far) this.unload(k, c);
      }
    }
    return pending;
  }

  neighbors(cx, cz) {
    const nb = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.chunks.get(key(cx + dx, cz + dz));
      if (!n) return null;
      nb.push(n);
    }
    return nb;
  }

  remesh(c, nb) {
    c.dirty = false;
    const g = buildMesh(nb, this.atlas, { noSky: this.dim === 'hell' });
    c.stands = g.stands;
    for (const pass of ['solid', 'cutout', 'trans']) {
      let m = c.meshes[pass];
      if (m) { m.geometry.dispose(); }
      if (!g[pass]) { if (m) { this.group.remove(m); delete c.meshes[pass]; } continue; }
      if (!m) {
        m = new THREE.Mesh(g[pass], this.mats[pass]);
        m.matrixAutoUpdate = false;
        m.frustumCulled = true;
        if (pass === 'trans') m.renderOrder = 2;
        c.meshes[pass] = m;
        this.group.add(m);
      } else m.geometry = g[pass];
    }
  }

  unload(k, c) {
    for (const m of Object.values(c.meshes)) { this.group.remove(m); m.geometry.dispose(); }
    if (c.modified) this.saved.set(k, rleEncode(c.data));
    this.chunks.delete(k);
  }

  // всё изменённое — для сохранения
  modifiedChunks() {
    const out = new Map(this.saved);
    for (const [k, c] of this.chunks) if (c.modified) out.set(k, rleEncode(c.data));
    return out;
  }

  dispose() {
    for (const [k, c] of this.chunks) this.unload(k, c);
    this.scene.remove(this.group);
  }

  // тики: рост пшеницы, окисление меди, трава расползается
  tick(dt, px, pz) {
    this.tickT += dt;
    if (this.tickT < 0.2) return;
    this.tickT = 0;
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const c = this.chunk(pcx + dx, pcz + dz);
      if (!c) continue;
      for (let n = 0; n < 4; n++) {
        const x = Math.random() * CS | 0, z = Math.random() * CS | 0, y = Math.random() * (c.top + 1) | 0;
        const v = c.data[(y * CS + z) * CS + x];
        const b = BLOCKS[v & 4095];
        if (!b || !v) continue;
        const wx = c.cx * CS + x, wz = c.cz * CS + z;
        if (b.crop) {
          const st = v >> 12;
          if (st < 3 && Math.random() < 0.35) this.set(wx, y, wz, b.id, st + 1);
        } else if (b.ages && Math.random() < 0.08) {
          const nk = ageKey(b.key);
          if (nk && BY_KEY[nk]) this.set(wx, y, wz, BY_KEY[nk].id, v >> 12);
        } else if (b.key === 'dirt' && this.get(wx, y + 1, wz) === 0) {
          for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (this.get(wx + ox, y, wz + oz) === BY_KEY.grass.id) { this.set(wx, y, wz, BY_KEY.grass.id); break; }
          }
        } else if (b.key === 'grass' && BLOCKS[this.get(wx, y + 1, wz)].opaque) {
          this.set(wx, y, wz, BY_KEY.dirt.id);
        }
      }
    }
  }

  // луч от глаз: какой блок под прицелом
  raycast(o, d, maxDist) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const tdx = Math.abs(1 / d.x), tdy = Math.abs(1 / d.y), tdz = Math.abs(1 / d.z);
    let tx = (sx > 0 ? x + 1 - o.x : o.x - x) * tdx;
    let ty = (sy > 0 ? y + 1 - o.y : o.y - y) * tdy;
    let tz = (sz > 0 ? z + 1 - o.z : o.z - z) * tdz;
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 200 && t <= maxDist; i++) {
      const v = this.getV(x, y, z);
      const b = BLOCKS[v & 4095];
      if (b && b.selectable && t > 0 || (i === 0 && b && b.selectable && b.shape !== 'cube')) {
        return { x, y, z, nx, ny, nz, v, b, t, px: o.x + d.x * t, py: o.y + d.y * t, pz: o.z + d.z * t };
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }

  // содержимое сундука (в тайниках — добыча)
  chest(x, y, z) {
    const k = `${x},${y},${z}`;
    let s = this.chests.get(k);
    if (!s) {
      s = new Array(BLOCKS[this.get(x, y, z) & 4095].chestSize || 27).fill(null);
      const h = hash(x, y, z, 42);
      if (this.isGeneratedChest(x, y, z)) {
        const st = this.gen.structureAt ? this.gen.structureAt(x, z, y) : null;
        let LOOT = this.dim === 'hell'
          ? [['gold', 6], ['peklit', 1], ['diamond', 2], ['quartz', 12], ['golden_apple', 1], ['obsidian', 4], ['iron', 5], ['blaze_rod', 3], ['hell_wart', 6], ['ghast_tear', 1], ['magma_cream', 2]]
          : [['iron', 6], ['gold', 4], ['diamond', 2], ['bread', 4], ['apple', 5], ['coal', 12], ['emerald', 3], ['seeds', 8], ['golden_apple', 1], ['portal_key', 1], ['torch', 16], ['leather', 5], ['bone', 6], ['string', 5], ['gunpowder', 4], ['rotten_flesh', 5], ['ender_pearl', 1], ['glass_bottle', 3]];
        if (st && st.kind === 'village') LOOT = [['bread', 6], ['apple', 6], ['wheat', 12], ['seeds', 12], ['emerald', 3], ['iron', 3], ['cooked_meat', 5], ['leather', 6], ['leather_helmet', 1], ['leather_boots', 1], ['dye_red', 3], ['dye_blue', 3], ['iron_hoe', 1]];
        else if (st && st.kind === 'city') LOOT = [['diamond', 4], ['emerald', 6], ['golden_apple', 2], ['portal_key', 1], ['iron', 8], ['gold', 6], ['deep_lamp', 8], ['diamond_pick', 1], ['diamond_chest', 1], ['diamond_spear', 1], ['iron_helmet', 1]];
        else if (st && st.kind === 'stronghold') LOOT = [['ender_pearl', 3], ['iron', 6], ['gold', 4], ['bread', 4], ['apple', 4], ['red_dust', 8], ['diamond', 2], ['golden_apple', 1], ['iron_sword', 1], ['iron_chest', 1], ['ender_eye', 1], ['paper', 6], ['book', 3]];
        else if (st && st.kind === 'mine') LOOT = [['coal', 16], ['iron', 8], ['gold', 5], ['copper', 10], ['torch', 24], ['rail', 16], ['bread', 5], ['iron_pick', 1], ['diamond', st.type.includes('deep') ? 3 : 1], ['lamp', 4], ['golden_apple', 1]];
        LOOT = LOOT.filter(([k2]) => ITEMS[k2]);
        let r = h;
        for (let i = 0; i < 7; i++) {
          r = (Math.imul(r, 1103515245) + 12345) >>> 0;
          const [k2, mx] = LOOT[r % LOOT.length];
          s[(r >>> 8) % 27] = { k: k2, n: 1 + ((r >>> 16) % mx) };
        }
        // в тайниках, шахтах и Тёмном городе бывают книги чар — и редкие «клады», которых нет на столе
        if (!(st && st.kind === 'village') && h % 3 !== 0) {
          let q = h ^ 0x9e3779b9;
          const rnd = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296);
          s[13] = randomBook(rnd);
          if (st && (st.kind === 'city' || st.kind === 'stronghold') && rnd() < 0.6) s[4] = randomBook(rnd);
          if (st && st.kind === 'stronghold') { s[5] = randomBook(rnd); if (rnd() < 0.5) s[6] = randomBook(rnd); }
          s[22] = s[22] || { k: 'lapis', n: 2 + (h >>> 20) % 8 };
        }
      }
      this.chests.set(k, s);
    }
    return s;
  }
  isGeneratedChest(x, y, z) {
    const c = this.chunk(x >> 4, z >> 4);
    if (!c) return false;
    const fresh = this.gen.generate(x >> 4, z >> 4);
    return (fresh[(y * CS + (z & 15)) * CS + (x & 15)] & 4095) === BY_KEY.chest.id;
  }
}
