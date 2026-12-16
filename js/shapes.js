// Формы блоков: из каких коробок состоит блок (для рисования и для столкновений).
// Значение клетки мира: номер блока (0..4095) + состояние << 12 (поворот, верх/низ).
import { BLOCKS } from './blocks.js?v=0.4.1';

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
const LANTERN = P([[5, 0, 5, 11, 7, 11], [6, 7, 6, 10, 9, 10]]);
const CAMPFIRE = P([[1, 0, 0, 15, 4, 16], [0, 3, 1, 16, 7, 15]]);
const CAULDRON = P([[0, 3, 0, 16, 4, 16], [0, 4, 0, 16, 16, 2], [0, 4, 14, 16, 16, 16], [0, 4, 2, 2, 16, 14], [14, 4, 2, 16, 16, 14], [0, 0, 0, 4, 3, 4], [12, 0, 0, 16, 3, 4], [0, 0, 12, 4, 3, 16], [12, 0, 12, 16, 3, 16]]);
const POLE = P([[6, 0, 6, 10, 16, 10]]);                                    // бамбук, хорус
const FRAME = P([[0, 0, 0, 16, 13, 16]]);                                   // рамка портала Эндермира
const HEAD = P([[4, 0, 4, 12, 8, 12]]);                                     // черепа и головы
const BREW = P([[7, 0, 7, 9, 14, 9], [1, 0, 1, 15, 2, 15], [2, 2, 6, 5, 9, 9], [11, 2, 6, 14, 9, 9], [6, 2, 11, 10, 9, 14]]);
const EGG = P([[4, 0, 4, 12, 1, 12], [2, 1, 2, 14, 10, 14], [3, 10, 3, 13, 14, 13], [5, 14, 5, 11, 16, 11]]);
const CRYSTAL = P([[2, 0, 2, 14, 2, 14], [4, 4, 4, 12, 12, 12]]);
// тонкая пластина у одной из сторон: 0 −z, 1 +x, 2 +z, 3 −x
const SIDE = (t) => [[[0, 0, 0, 1, 1, t]], [[1 - t, 0, 0, 1, 1, 1]], [[0, 0, 1 - t, 1, 1, 1]], [[0, 0, 0, t, 1, 1]]];
const LADDER = SIDE(1 / 16);
const DOOR = SIDE(3 / 16);
// забор: столб + перекладины к соседям (маска: 1 −z, 2 +x, 4 +z, 8 −x)
const FENCE = [];
for (let m = 0; m < 16; m++) {
  const out = P([[6, 0, 6, 10, 16, 10]]);
  const arm = (a, b) => { out.push(...P([a, b])); };
  if (m & 1) arm([7, 6, 0, 9, 9, 6], [7, 12, 0, 9, 15, 6]);
  if (m & 2) arm([10, 6, 7, 16, 9, 9], [10, 12, 7, 16, 15, 9]);
  if (m & 4) arm([7, 6, 10, 9, 9, 16], [7, 12, 10, 9, 15, 16]);
  if (m & 8) arm([0, 6, 7, 6, 9, 9], [0, 12, 7, 6, 15, 9]);
  FENCE[m] = out;
}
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
    case 'lantern': return LANTERN;
    case 'campfire': return CAMPFIRE;
    case 'cauldron': return CAULDRON;
    case 'ladder': return LADDER[st & 3];
    case 'door': return DOOR[st & 4 ? (st + 1) & 3 : st & 3];    // открыта — повёрнута на четверть
    case 'fence': return FENCE[st & 15];
    case 'pole': return POLE;
    case 'frame': return FRAME;
    case 'head': return HEAD;
    case 'brew': return BREW;
    case 'egg': return EGG;
    case 'crystal': return CRYSTAL;
    default: return FULL;
  }
}

// коробки, в которые нельзя войти
export function collideBoxes(v) {
  const b = BLOCKS[v & 4095];
  if (!b || !b.solid) return null;
  if (b.shape === 'fence') return FULL;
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
