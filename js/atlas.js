// Собирает все картинки блоков и предметов в один большой лист (атлас) для видеокарты
// и рисует значки для инвентаря.
import * as THREE from 'three';
import { BLOCKS, ITEMS, allTextureNames, COLORS } from './blocks.js?v=0.4.1';
import { VERSION } from './version.js?v=0.4.1';
import { boxesOf } from './shapes.js?v=0.4.1';

const COLS = 32;

function loadImg(src, tries = 3) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    // сайт иногда отвечает ошибкой сразу после выкладки — пробуем ещё раз
    im.onerror = () => (tries > 1 ? setTimeout(() => loadImg(src + (src.includes('?') ? '&' : '?') + 'r=' + tries, tries - 1).then(res), 700) : res(null));
    im.src = src;
  });
}

function placeholder(t) {
  const c = document.createElement('canvas');
  c.width = c.height = t;
  const g = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
    g.fillStyle = (x + y) % 2 ? '#000' : '#f0f';
    g.fillRect(x * t / 2, y * t / 2, t / 2, t / 2);
  }
  return c;
}

export async function loadAtlas(onProgress) {
  const names = allTextureNames();
  for (let i = 0; i < 4; i++) names.push(`wheat_${i}`);
  const uniq = [...new Set(names)];
  const imgs = {};
  let done = 0;
  await Promise.all(uniq.map(async (n) => {
    const src = 'textures/' + (n.startsWith('items/') ? n : 'blocks/' + n) + '.png?v=' + VERSION;
    imgs[n] = await loadImg(src);
    done++;
    if (onProgress) onProgress(done / uniq.length);
  }));
  let tile = 16;
  for (const im of Object.values(imgs)) if (im) tile = Math.max(tile, Math.min(64, im.width));
  const rows = Math.ceil(uniq.length / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = COLS * tile;
  canvas.height = rows * tile;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const uv = {};
  const tiles = {};
  const eps = 0.02 / tile;
  uniq.forEach((n, i) => {
    const cx = (i % COLS) * tile, cy = Math.floor(i / COLS) * tile;
    g.drawImage(imgs[n] || placeholder(tile), cx, cy, tile, tile);
    const u0 = cx / canvas.width, u1 = (cx + tile) / canvas.width;
    const v1 = 1 - cy / canvas.height, v0 = 1 - (cy + tile) / canvas.height;
    uv[n] = [u0 + eps, v0 + eps, u1 - eps, v1 - eps];
    tiles[n] = [cx, cy];
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace;
  return new Atlas(canvas, texture, uv, tiles, tile);
}

class Atlas {
  constructor(canvas, texture, uv, tiles, tile) {
    Object.assign(this, { canvas, texture, uv, tiles, tile });
    this.icons = new Map();
  }

  // картинка tile×tile одной текстуры
  tex(name) {
    const c = document.createElement('canvas');
    c.width = c.height = this.tile;
    const g = c.getContext('2d');
    const [x, y] = this.tiles[name] || [0, 0];
    g.drawImage(this.canvas, x, y, this.tile, this.tile, 0, 0, this.tile, this.tile);
    return c;
  }

  // значок предмета (data URL), color — для крашеной кожаной одежды
  icon(key, color) {
    const ck = key + (color || '');
    if (this.icons.has(ck)) return this.icons.get(ck);
    const it = ITEMS[key];
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (!it) { this.icons.set(ck, ''); return ''; }
    if (it.icon.cube != null) {
      const b = BLOCKS[it.icon.cube];
      const boxes = b.shape === 'slab' ? [[0, 0, 0, 1, 0.5, 1]] : b.shape === 'stairs' ? [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 1, 1, 0.5]] : b.shape === 'carpet' ? [[0, 0, 0, 1, 0.12, 1]] : boxesOf(b, b.fence ? 10 : 0);
      this.drawIso(g, b, boxes, S);
    } else if (it.layers) {
      // зелья и яйца: картинка из слоёв, каждый слой своего цвета
      for (const [tex, col] of it.layers) { const src = this.tex(tex); g.drawImage(col ? tint(src, col) : src, 4, 4, S - 8, S - 8); }
    } else {
      let src = this.tex(it.icon.tex);
      if (it.dyeable) {
        const hex = color ? (COLORS.find((x) => x[0] === color) || [])[2] : '#a0663a';
        src = tint(src, hex || '#a0663a');
      }
      g.drawImage(src, 4, 4, S - 8, S - 8);
    }
    const url = c.toDataURL();
    this.icons.set(ck, url);
    return url;
  }

  drawIso(g, b, boxes, S) {
    const s = S * 0.48, cx = S / 2, cy = S * 0.27;
    const P = (x, y, z) => [cx + (x - z) * s * 0.866, cy + (x + z) * s * 0.5 - (y - 1) * s];
    const T = this.tile;
    const face = (name, sx, sy, sw, sh, p0, p1, p2, dark) => {
      const [tx, ty] = this.tiles[name] || [0, 0];
      g.save();
      g.beginPath();
      g.moveTo(...p0); g.lineTo(...p1); g.lineTo(p1[0] + p2[0] - p0[0], p1[1] + p2[1] - p0[1]); g.lineTo(...p2); g.closePath();
      g.clip();
      g.setTransform((p1[0] - p0[0]) / (sw * T), (p1[1] - p0[1]) / (sw * T), (p2[0] - p0[0]) / (sh * T), (p2[1] - p0[1]) / (sh * T), p0[0], p0[1]);
      g.drawImage(this.canvas, tx + sx * T, ty + sy * T, sw * T, sh * T, 0, 0, sw * T, sh * T);
      if (dark) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(-1, -1, sw * T + 2, sh * T + 2); }
      g.restore();
    };
    const sorted = [...boxes].sort((a, b2) => (a[0] + a[2]) - (b2[0] + b2[2]) || a[1] - b2[1]);
    for (const [x0, y0, z0, x1, y1, z1] of sorted) {
      face(b.tex.top, x0, z0, x1 - x0, z1 - z0, P(x0, y1, z0), P(x1, y1, z0), P(x0, y1, z1), 0);
      face(b.tex.front || b.tex.side, x0, 1 - y1, x1 - x0, y1 - y0, P(x0, y1, z1), P(x1, y1, z1), P(x0, y0, z1), 0.18);
      face(b.tex.side, 1 - z1, 1 - y1, z1 - z0, y1 - y0, P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z1), 0.36);
    }
  }
}

export function tint(src, hex) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = hex;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(src, 0, 0);
  return c;
}
