// Формы блоков: из каких коробок состоит блок (для рисования и для столкновений).
// Значение клетки мира: номер блока (0..4095) + состояние << 12 (поворот, верх/низ).
import { BLOCKS } from './blocks.js?v=0.2.2';

export const ID = (v) => v & 4095;
export const ST = (v) => v >> 12;

const FULL = [[0, 0, 0, 1, 1, 1]];
const SLAB_LO = [[0, 0, 0, 1, 0.5, 1]];
const SLAB_HI = [[0, 0.5, 0, 1, 1, 1]];
const CARPET = [[0, 0, 0, 1, 1 / 16, 1]];
const TORCH = [[7 / 16, 0, 7 / 16, 9 / 16, 13 / 16, 9 / 16]];
const P = (a) => a.map((b) => b.map((v) => v / 16));
const ENCH_T = P([[0, 0, 0, 16, 12, 16]]);                                   // стол чар
const ANVIL = P([[2, 0, 2, 14, 4, 14], [4, 4, 5, 12, 5, 11], [6, 5, 6, 10, 10, 10], [0, 10, 3, 16, 16, 13]]);
const GRIND = P([[0, 0, 6, 2, 13, 10], [14, 0, 6, 16, 13, 10], [2, 4, 2, 14, 16, 14]]);
const CUTTER = P([[0, 0, 0, 16, 9, 16], [7.5, 9, 1, 8.5, 15, 15]]);
const STAND = P([[2, 0, 2, 14, 1, 14]]);   // подставка; сама стойка — фигурка (stands.js)
const STAIRS = [];
for (let up = 0; up < 2; up++) for (let f = 0; f < 4; f++) {
  const base = up ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
  const y0 = up ? 0 : 0.5, y1 = up ? 0.5 : 1;
  const half = [[0, y0, 0, 1, y1, 0.5], [0.5, y0, 0, 1, y1, 1], [0, y0, 0.5, 1, y1, 1], [0, y0, 0, 0.5, y1, 1]][f];
  STAIRS[up * 4 + f] = [base, half];
}

export function boxesOf(b, st) {
  switch (b.shape) {
    case 'slab': return st & 1 ? SLAB_HI : SLAB_LO;
    case 'stairs': return STAIRS[st & 7];
    case 'torch': return TORCH;
    case 'carpet': return CARPET;
    case 'ench': return ENCH_T;
    case 'anvil': return ANVIL;
    case 'grind': return GRIND;
    case 'cutter': return CUTTER;
    case 'stand': return STAND;
    default: return FULL;
  }
}

// коробки, в которые нельзя войти
export function collideBoxes(v) {
  const b = BLOCKS[v & 4095];
  if (!b || !b.solid) return null;
  return boxesOf(b, v >> 12);
}

// таблицы для быстрой работы
export const OPAQUE = new Uint8Array(4096);   // целый непрозрачный куб (закрывает соседей и свет)
export const AO = new Uint8Array(4096);       // даёт тень в углах
export const LIGHT = new Uint8Array(4096);    // светится
export const LIQUID = new Uint8Array(4096);
for (const b of BLOCKS) {
  if (!b) continue;
  OPAQUE[b.id] = b.opaque && b.shape === 'cube' ? 1 : 0;
  AO[b.id] = OPAQUE[b.id] || b.leaves ? 1 : 0;
  LIGHT[b.id] = b.light || 0;
  LIQUID[b.id] = b.liquid ? 1 : 0;
}
