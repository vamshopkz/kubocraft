// Чары Кубокрафта: стол чар, книги, наковальня, точило.
// Чары хранятся прямо в вещи: { k: 'diamond_sword', n: 1, e: { sharp: 3, unbreak: 2 } }.
// Новый чар — строка в ENCH: [название, макс. уровень, на что можно, группа-несовместимость].
import { ITEMS } from './blocks.js?v=0.4.1';

// на что можно: sword, axe, pick, shovel, hoe, spear, helmet, chest, legs, boots,
//   tool (кирка/топор/лопата/мотыга), weapon (меч/топор), armor (вся одежда), dur (всё, что ломается),
//   bow, crossbow, rod, mace (луки, арбалеты, удочки и булавы появятся позже — книги уже есть)
export const ENCH = {
  // одежда
  prot: ['Защита', 4, ['armor'], 'prot'],
  fire_prot: ['Защита от огня', 4, ['armor'], 'prot'],
  blast_prot: ['Защита от взрывов', 4, ['armor'], 'prot'],
  proj_prot: ['Защита от стрел', 4, ['armor'], 'prot'],
  thorns: ['Шипы', 3, ['armor']],
  breath: ['Дыхание под водой', 3, ['helmet']],
  aqua: ['Подводная работа', 1, ['helmet']],
  swift_sneak: ['Быстрый шаг крадучись', 3, ['legs']],
  feather: ['Мягкое падение', 4, ['boots']],
  depth: ['Подводная ходьба', 3, ['boots'], 'water'],
  frost: ['Ледоход', 2, ['boots'], 'water'],
  soul_speed: ['Скорость по песку душ', 3, ['boots']],
  // оружие
  sharp: ['Острота', 5, ['weapon'], 'dmg'],
  smite: ['Кара для теней', 5, ['weapon'], 'dmg'],
  bane: ['Гроза огнёвок', 5, ['weapon'], 'dmg'],
  knock: ['Отбрасывание', 2, ['sword']],
  fire: ['Огненный клинок', 2, ['sword']],
  loot: ['Добыча', 3, ['sword']],
  sweep: ['Размах', 3, ['sword']],
  // инструменты
  eff: ['Быстрая работа', 5, ['tool']],
  silk: ['Шёлковое касание', 1, ['tool'], 'luck'],
  fortune: ['Удача', 3, ['tool'], 'luck'],
  unbreak: ['Прочность', 3, ['dur']],
  mending: ['Починка опытом', 1, ['dur']],
  // копьё
  loyal: ['Верность', 3, ['spear'], 'spear'],
  impale: ['Пронзатель', 5, ['spear']],
  riptide: ['Тягун', 3, ['spear'], 'spear'],
  thunder: ['Громовержец', 1, ['spear'], 'spear'],
  // лук, арбалет, удочка, булава
  power: ['Сила', 5, ['bow']],
  punch: ['Отдача', 2, ['bow']],
  flame: ['Горящие стрелы', 1, ['bow']],
  infinity: ['Бесконечность', 1, ['bow'], 'inf'],
  multishot: ['Три стрелы', 1, ['crossbow'], 'pierce'],
  quick: ['Быстрая зарядка', 3, ['crossbow']],
  pierce: ['Пробивание', 4, ['crossbow'], 'pierce'],
  sea_luck: ['Морская удача', 3, ['rod']],
  lure: ['Приманка', 3, ['rod']],
  density: ['Тяжесть', 5, ['mace'], 'mace'],
  breach: ['Пролом', 4, ['mace'], 'mace'],
  wind: ['Порыв ветра', 3, ['mace']],
  // 0.4: чары только для одной вещи
  harvest: ['Урожайность', 3, ['hoe']],
  till: ['Широкая вспашка', 2, ['hoe']],
  dig_wide: ['Широкий копок', 1, ['shovel']],
  treasure: ['Кладоискатель', 3, ['shovel']],
  timber: ['Лесоруб', 1, ['axe']],
  cleave: ['Раскол', 3, ['axe']],
  vein: ['Жила', 1, ['pick']],
  lifesteal: ['Похищение жизни', 3, ['sword']],
  lunge: ['Выпад', 3, ['spear']],
  night_eye: ['Ночной глаз', 1, ['helmet']],
  steady: ['Стойкость', 3, ['chest']],
  // проклятия
  curse_bind: ['Проклятие: не снять', 1, ['armor'], null, true],
  curse_vanish: ['Проклятие: пропажа', 1, ['dur'], null, true],
};
export const ENCH_IDS = Object.keys(ENCH);

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const roman = (n) => ROMAN[n] || String(n);
export const enchLabel = (id, l) => `${ENCH[id][0]}${ENCH[id][1] > 1 ? ' ' + roman(l) : ''}`;
export const isCurse = (id) => !!ENCH[id][4];

// что это за вещь (для чар)
export function kindOf(k) {
  const it = ITEMS[k];
  if (!it) return null;
  if (k === 'book' || k === 'ench_book') return 'book';
  if (it.tool) return it.tool.type;
  if (it.armor !== undefined) return ['helmet', 'chest', 'legs', 'boots'][it.slot];
  return null;
}
function fits(target, kind) {
  if (target === kind) return true;
  if (target === 'tool') return ['pick', 'axe', 'shovel', 'hoe'].includes(kind);
  if (target === 'weapon') return kind === 'sword' || kind === 'axe';
  if (target === 'armor') return ['helmet', 'chest', 'legs', 'boots'].includes(kind);
  if (target === 'dur') return !!kind && kind !== 'book';
  return false;
}
export function canApply(id, k) {
  const kind = kindOf(k);
  if (kind === 'book') return true;
  return ENCH[id][2].some((t) => fits(t, kind));
}
export const enchantable = (k) => kindOf(k) === 'book' ? k === 'book' : !!kindOf(k);
// для чего этот чар (подпись на книге)
const TARGET_RU = { sword: 'меч', axe: 'топор', pick: 'кирка', shovel: 'лопата', hoe: 'мотыга', spear: 'копьё', helmet: 'шлем', chest: 'нагрудник', legs: 'поножи', boots: 'ботинки', tool: 'кирка, топор, лопата, мотыга', weapon: 'меч и топор', armor: 'вся одежда', dur: 'всё, что ломается', bow: 'лук', crossbow: 'арбалет', rod: 'удочка', mace: 'булава' };
export const enchFor = (id) => ENCH[id] ? ENCH[id][2].map((t) => TARGET_RU[t] || t).join(', ') : '';
export const enchOnly = (id) => ENCH[id] && ENCH[id][2].length === 1 && !['tool', 'weapon', 'armor', 'dur'].includes(ENCH[id][2][0]);
const clash = (a, b) => a !== b && ENCH[a][3] && ENCH[a][3] === ENCH[b][3];

// уровень чара у вещи
export const lvl = (s, id) => (s && s.e && s.e[id]) || 0;
export const hasEnch = (s) => !!(s && s.e && Object.keys(s.e).length);
// уровень чара на всей одежде (сумма)
export const armorLvl = (p, id) => p.armor.reduce((a, s) => a + lvl(s, id), 0);
export const armorMax = (p, id) => p.armor.reduce((a, s) => Math.max(a, lvl(s, id)), 0);

export function describe(s) {
  if (!s || !s.e) return [];
  return Object.entries(s.e).map(([id, l]) => (ENCH[id] ? enchLabel(id, l) : id));
}

// все книги чар — для творческого режима: каждый чар каждого уровня,
// а ещё книги с двумя, тремя и четырьмя чарами сразу (если они подходят к одной вещи и не мешают друг другу).
// Всего — в 100 раз больше, чем книг с одним чаром.
let BOOKS = null;
const FAMS = ['helmet', 'chest', 'legs', 'boots', 'sword', 'axe', 'pick', 'shovel', 'hoe', 'spear', 'bow', 'crossbow', 'rod', 'mace'];
export function allBooks() {
  if (BOOKS) return BOOKS;
  const out = [];
  for (const id of ENCH_IDS) for (let l = 1; l <= ENCH[id][1]; l++) out.push({ k: 'ench_book', n: 1, e: { [id]: l } });
  const cap = out.length * 100;
  const ids = ENCH_IDS.filter((id) => !isCurse(id));
  const famsOf = Object.fromEntries(ids.map((id) => [id, new Set(FAMS.filter((f) => ENCH[id][2].some((t) => fits(t, f))))]));
  const push = (combo) => {
    // все сочетания уровней, от самых сильных
    const lv = combo.map((id) => ENCH[id][1]);
    const cur = [...lv];
    for (;;) {
      if (out.length >= cap) return;
      out.push({ k: 'ench_book', n: 1, e: Object.fromEntries(combo.map((id, i) => [id, cur[i]])) });
      let i = combo.length - 1;
      while (i >= 0 && cur[i] === 1) { cur[i] = lv[i]; i--; }
      if (i < 0) return;
      cur[i]--;
    }
  };
  for (let size = 2; size <= 5 && out.length < cap; size++) {
    const rec = (start, combo, fam) => {
      if (out.length >= cap) return;
      if (combo.length === size) { push(combo); return; }
      for (let i = start; i < ids.length; i++) {
        const id = ids[i];
        if (combo.some((o) => clash(o, id))) continue;
        const f = new Set([...fam].filter((x) => famsOf[id].has(x)));
        if (!f.size) continue;
        rec(i + 1, [...combo, id], f);
        if (out.length >= cap) return;
      }
    };
    rec(0, [], new Set(FAMS));
  }
  BOOKS = out;
  return out;
}
export const singleBooks = () => ENCH_IDS.reduce((a, id) => a + ENCH[id][1], 0);

// ---------- стол чар ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }

// три варианта: уровень (сколько нужно опыта), сколько лазурита, какие чары выпадут
export function tableOptions(k, shelves, seed) {
  if (!enchantable(k)) return [];
  const r = rng(seed * 31 + shelves * 7 + k.length);
  const base = 1 + Math.floor(r() * 8) + Math.floor(shelves / 2) + Math.floor(r() * (shelves + 1));
  const costs = [Math.max(1, Math.floor(base / 3)), Math.floor(base * 2 / 3) + 1, Math.max(base, shelves * 2)];
  return costs.map((cost, i) => ({ cost: Math.min(30, cost), lapis: i + 1, list: rollEnch(k, Math.min(30, cost), rng(seed * 97 + i * 13 + 5)) }));
}

// «клады» — их не даёт стол чар, только сундуки в шахтах, тайниках и Тёмном городе
export const TREASURE = new Set(['mending', 'frost', 'soul_speed', 'swift_sneak', 'wind', 'curse_bind', 'curse_vanish', 'vein', 'timber', 'lifesteal']);
export function randomBook(r) {
  const id = ENCH_IDS[Math.floor(r() * ENCH_IDS.length)];
  return { k: 'ench_book', n: 1, e: { [id]: 1 + Math.floor(r() * ENCH[id][1]) } };
}

function rollEnch(k, power, r) {
  const pool = ENCH_IDS.filter((id) => !TREASURE.has(id) && canApply(id, k) && (kindOf(k) !== 'book' || !['bow', 'crossbow', 'rod', 'mace'].includes(ENCH[id][2][0]) || r() < 0.4));
  const out = {};
  let chance = 1;
  while (pool.length && r() < chance) {
    const id = pool.splice(Math.floor(r() * pool.length), 1)[0];
    if (Object.keys(out).some((o) => clash(o, id))) continue;
    const max = ENCH[id][1];
    out[id] = Math.max(1, Math.min(max, Math.round((power / 30) * max + (r() - 0.5))));
    chance = (power + 1) / 50;
    if (kindOf(k) === 'book') chance *= 0.6;
  }
  if (!Object.keys(out).length && pool.length) { const id = pool[0]; out[id] = 1; }
  return out;
}

// полки вокруг стола (в 2 клетках, на высоте стола и выше на 1)
export function countShelves(w, x, y, z, shelfId) {
  let n = 0;
  for (let dy = 0; dy <= 1; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
    if ((w.get(x + dx, y + dy, z + dz) & 4095) === shelfId) n++;
  }
  return Math.min(15, n);
}

// ---------- наковальня ----------
// Соединять можно только вещи С ЧАРАМИ и только с РАЗНЫМИ чарами (так решили в Кубокрафте).
export function anvilCombine(a, b, newName) {
  if (!a) return { err: '' };
  const res = { ...a, e: a.e ? { ...a.e } : undefined };
  let cost = 0;
  if (b) {
    const bookB = b.k === 'ench_book';
    if (!bookB && b.k !== a.k) return { err: 'Соединять можно одинаковые вещи или вещь с книгой' };
    if (a.k === 'ench_book' && !bookB) return { err: 'К книге можно добавить только книгу' };
    if (!hasEnch(a) || !hasEnch(b)) return { err: 'Без чар соединять нельзя' };
    const same = Object.keys(b.e).filter((id) => a.e[id]);
    if (same.length) return { err: `Одинаковые чары соединять нельзя: ${same.map((id) => ENCH[id][0]).join(', ')}` };
    let added = 0;
    for (const [id, l] of Object.entries(b.e)) {
      if (!ENCH[id] || !canApply(id, a.k)) continue;
      if (Object.keys(res.e).some((o) => clash(o, id))) continue;
      res.e[id] = l; added++;
    }
    if (!added) return { err: 'Эти чары сюда не подходят' };
    const it = ITEMS[a.k];
    if (!bookB && it.dur) {
      const left = (it.dur - (a.d || 0)) + (it.dur - (b.d || 0)) + Math.floor(it.dur * 0.12);
      res.d = Math.max(0, it.dur - left) || undefined;
    }
    cost += Object.values(res.e).reduce((x, y) => x + y, 0);
  }
  const nm = (newName || '').trim();
  if (nm && nm !== (a.nm || '')) { res.nm = nm.slice(0, 30); cost += 1; }
  if (!cost) return { err: '' };
  return { res, cost: Math.min(39, cost) };
}

// ---------- точило: снимает чары (кроме проклятий), даёт немного опыта ----------
export function grind(s) {
  if (!hasEnch(s)) return null;
  const e = {};
  let xp = 0;
  for (const [id, l] of Object.entries(s.e)) { if (isCurse(id)) e[id] = l; else xp += l * 3; }
  const out = { ...s, e: Object.keys(e).length ? e : undefined };
  if (out.k === 'ench_book' && !out.e) out.k = 'book';
  if (!out.e) delete out.e;
  return { res: out, xp };
}
