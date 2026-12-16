// Кубокрафт — все блоки и предметы игры.
//
// КАК ПОМЕНЯТЬ КАРТИНКУ БЛОКА: замени файл web/textures/blocks/<имя>.png
//   (имя картинки — в строке блока, например 'grass_top'). Размер 16×16 (или 32×32, 64×64).
// КАК ДОБАВИТЬ БЛОК: допиши block(...) В САМЫЙ КОНЕЦ списка блоков (номера раздаются по порядку,
//   и по ним в сохранённых мирах записано, где какой блок — середину не трогать).
// КАК ДОБАВИТЬ ПРЕДМЕТ: item(...) + картинка web/textures/items/<ключ>.png.
//
// Свойства блока:
//   hard   — сколько секунд ломать рукой (Infinity — не ломается)
//   tool   — чем ломать быстрее: 'pick' кирка, 'axe' топор, 'shovel' лопата
//   tier   — какая кирка нужна, чтобы блок выпал: 1 деревянная, 2 каменная, 3 железная, 4 алмазная
//   drop   — что выпадает (ключ предмета), null — ничего
//   shape  — 'cube' кубик, 'cross' растение, 'torch' факел, 'liquid' жидкость, 'slab' плита, 'stairs' ступеньки
//   rot    — 'axis' (бревно ложится по направлению), 'facing' (лицом к игроку: печь, сундук)
//   pass   — 'solid' обычный, 'cutout' с дырками (листья, стекло), 'trans' полупрозрачный
//   light  — светится (0..15)
//   sound  — звук: stone, wood, dirt, grass, sand, snow, glass, fluff, metal

import { MOBS } from './mobdata.js?v=0.4.0';
import { BASES, WATER, potionVariants } from './potions.js?v=0.4.0';

export const BLOCKS = [];
export const BY_KEY = {};
export const ITEMS = {};

// разделы творческого режима
export const CATS = [
  ['build', 'Стройка'], ['nature', 'Природа'], ['stairs', 'Ступеньки'], ['color', 'Цветные'],
  ['ores', 'Руды'], ['deco', 'Утварь'], ['plants', 'Растения'], ['hell', 'Пекло'],
  ['tools', 'Инструменты'], ['armor', 'Одежда'], ['food', 'Еда'], ['items', 'Вещи'], ['ench', 'Чары'], ['potion', 'Зелья'], ['eggs', 'Яйца'],
];

const DEF = {
  solid: true, opaque: true, selectable: true, shape: 'cube', pass: 'solid',
  hard: 1.5, tool: null, tier: 0, light: 0, sound: 'stone', stack: 64, cullSame: false, tags: [], cat: 'build',
};

let NEXT = 0;
function block(key, name, tex, opt = {}) {
  const b = { ...DEF, ...opt, id: NEXT++, key, name };
  if (typeof tex === 'string') tex = { all: tex };
  tex = tex || {};
  b.tex = { top: tex.top || tex.all, bottom: tex.bottom || tex.top || tex.all, side: tex.side || tex.all, front: tex.front || tex.side || tex.all };
  if (b.drop === undefined) b.drop = key;
  BLOCKS[b.id] = b;
  BY_KEY[key] = b;
  if (b.id !== 0) {
    ITEMS[key] = {
      key, name, block: b.id, stack: b.stack, cat: b.cat, tags: b.tags,
      icon: b.iconTex ? { tex: b.iconTex } : (['cube', 'slab', 'stairs'].includes(b.shape) || b.iconCube) ? { cube: b.id } : { tex: b.tex.side },
    };
  }
  return b;
}

function item(key, name, opt = {}) {
  ITEMS[key] = { key, name, stack: 64, cat: 'items', tags: [], icon: { tex: 'items/' + (opt.texKey || key) }, ...opt };
}

const NAT = { cat: 'nature' };
const PLANT = { solid: false, opaque: false, shape: 'cross', pass: 'cutout', hard: 0, sound: 'grass', cat: 'plants' };
const PICK = (tier = 1, hard = 1.5) => ({ hard, tool: 'pick', tier });

// прилагательные по цвету (м/ж/ср/мн)
export const COLORS = [
  ['white', 'Белый', '#ececec'], ['light_gray', 'Светло-серый', '#a0a0a6'], ['gray', 'Серый', '#5a5d63'],
  ['black', 'Чёрный', '#25252a'], ['brown', 'Коричневый', '#7a4e2d'], ['red', 'Красный', '#c63a34'],
  ['orange', 'Оранжевый', '#ef7f22'], ['yellow', 'Жёлтый', '#f5cc33'], ['lime', 'Лаймовый', '#80c82e'],
  ['green', 'Зелёный', '#4c7a26'], ['cyan', 'Бирюзовый', '#1f9aa0'], ['light_blue', 'Голубой', '#4ab4e6'],
  ['blue', 'Синий', '#3550b4'], ['purple', 'Фиолетовый', '#8a3cbc'], ['magenta', 'Пурпурный', '#c34fbe'],
  ['pink', 'Розовый', '#ef8fb0'],
];
export function adj(m, form) {
  const soft = /ий$/.test(m) && !/[кгх]ий$/.test(m);
  const stem = m.replace(/(ый|ий|ой)$/, '');
  const end = { m: m.slice(stem.length), f: soft ? 'яя' : 'ая', n: soft ? 'ее' : 'ое', p: soft ? 'ие' : (/[кгхжшчщ]$/.test(stem) ? 'ие' : 'ые') }[form];
  return stem + end;
}

// ================== БЛОКИ (новые — только в конец!) ==================
block('air', 'Воздух', null, { solid: false, opaque: false, selectable: false, shape: 'none', drop: null });

// --- природа ---
block('grass', 'Трава', { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, { ...NAT, hard: 0.6, tool: 'shovel', drop: 'dirt', sound: 'grass' });
block('dirt', 'Земля', 'dirt', { ...NAT, hard: 0.5, tool: 'shovel', sound: 'dirt' });
block('coarse_dirt', 'Каменистая земля', 'coarse_dirt', { ...NAT, hard: 0.5, tool: 'shovel', sound: 'dirt' });
block('podzol', 'Лесная подстилка', { top: 'podzol_top', side: 'podzol_side', bottom: 'dirt' }, { ...NAT, hard: 0.5, tool: 'shovel', sound: 'dirt', drop: 'dirt' });
block('grass_snow', 'Снежная трава', { top: 'snow', side: 'grass_snow_side', bottom: 'dirt' }, { ...NAT, hard: 0.6, tool: 'shovel', drop: 'dirt', sound: 'snow' });
block('snow', 'Снег', 'snow', { ...NAT, hard: 0.3, tool: 'shovel', sound: 'snow' });
block('ice', 'Лёд', 'ice', { ...NAT, opaque: false, pass: 'trans', cullSame: true, hard: 0.5, tool: 'pick', sound: 'glass' });
block('packed_ice', 'Плотный лёд', 'packed_ice', { ...NAT, hard: 0.6, tool: 'pick', sound: 'glass' });
block('blue_ice', 'Синий лёд', 'blue_ice', { ...NAT, hard: 1, tool: 'pick', sound: 'glass' });
block('sand', 'Песок', 'sand', { ...NAT, hard: 0.5, tool: 'shovel', sound: 'sand', falls: true });
block('red_sand', 'Красный песок', 'red_sand', { ...NAT, hard: 0.5, tool: 'shovel', sound: 'sand', falls: true });
block('gravel', 'Гравий', 'gravel', { ...NAT, hard: 0.6, tool: 'shovel', sound: 'sand', falls: true });
block('clay', 'Глина', 'clay', { ...NAT, hard: 0.6, tool: 'shovel', sound: 'dirt' });
block('mud', 'Грязь', 'mud', { ...NAT, hard: 0.5, tool: 'shovel', sound: 'dirt' });
block('moss', 'Мох', 'moss', { ...NAT, hard: 0.2, sound: 'grass' });
block('water', 'Вода', 'water', { ...NAT, solid: false, opaque: false, selectable: false, shape: 'liquid', pass: 'trans', cullSame: true, drop: null, liquid: true });
block('lava', 'Лава', 'lava', { cat: 'hell', solid: false, opaque: false, selectable: false, shape: 'liquid', pass: 'solid', cullSame: true, drop: null, liquid: true, lava: true, light: 15 });
block('bedrock', 'Твердь', 'bedrock', { ...NAT, hard: Infinity, drop: null });
block('obsidian', 'Обсидиан', 'obsidian', { ...NAT, ...PICK(4, 15) });

// --- камни ---
block('stone', 'Камень', 'stone', { ...PICK(1), drop: 'cobble' });
block('cobble', 'Булыжник', 'cobble', PICK(1, 2));
block('mossy_cobble', 'Замшелый булыжник', 'mossy_cobble', PICK(1, 2));
block('smooth_stone', 'Гладкий камень', 'smooth_stone', PICK(1, 2));
block('stone_bricks', 'Каменные кирпичи', 'stone_bricks', PICK(1));
block('mossy_stone_bricks', 'Замшелые каменные кирпичи', 'mossy_stone_bricks', PICK(1));
block('cracked_stone_bricks', 'Треснувшие каменные кирпичи', 'cracked_stone_bricks', PICK(1));
block('chiseled_stone_bricks', 'Резные каменные кирпичи', 'chiseled_stone_bricks', PICK(1));
block('granite', 'Гранит', 'granite', PICK(1));
block('polished_granite', 'Полированный гранит', 'polished_granite', PICK(1));
block('diorite', 'Диорит', 'diorite', PICK(1));
block('polished_diorite', 'Полированный диорит', 'polished_diorite', PICK(1));
block('andesite', 'Андезит', 'andesite', PICK(1));
block('polished_andesite', 'Полированный андезит', 'polished_andesite', PICK(1));
block('calcite', 'Кальцит', 'calcite', PICK(1, 0.75));
block('tuff', 'Туф', 'tuff', PICK(1));
block('polished_tuff', 'Полированный туф', 'polished_tuff', PICK(1));
block('tuff_bricks', 'Туфовые кирпичи', 'tuff_bricks', PICK(1));
block('chiseled_tuff', 'Резной туф', 'chiseled_tuff', PICK(1));
block('slate', 'Сланец', { top: 'slate_top', side: 'slate_side' }, { ...PICK(1, 3), drop: 'cobbled_slate', rot: 'axis' });
block('cobbled_slate', 'Сланцевый булыжник', 'cobbled_slate', PICK(1, 3.5));
block('polished_slate', 'Полированный сланец', 'polished_slate', PICK(1, 3.5));
block('slate_bricks', 'Сланцевые кирпичи', 'slate_bricks', PICK(1, 3.5));
block('slate_tiles', 'Сланцевая плитка', 'slate_tiles', PICK(1, 3.5));
block('chiseled_slate', 'Резной сланец', 'chiseled_slate', PICK(1, 3.5));
block('basalt', 'Базальт', { top: 'basalt_top', side: 'basalt_side' }, { ...PICK(1), rot: 'axis' });
block('polished_basalt', 'Полированный базальт', { top: 'polished_basalt_top', side: 'polished_basalt_side' }, { ...PICK(1), rot: 'axis' });
block('smooth_basalt', 'Гладкий базальт', 'smooth_basalt', PICK(1));
block('dripstone', 'Натёчный камень', 'dripstone', PICK(1));
block('amethyst', 'Аметистовый блок', 'amethyst', { ...PICK(1), sound: 'glass' });
block('quartz_block', 'Кварцевый блок', 'quartz', PICK(1, 0.8));
block('quartz_bricks', 'Кварцевые кирпичи', 'quartz_bricks', PICK(1, 0.8));
block('quartz_pillar', 'Кварцевая колонна', { top: 'quartz_pillar_top', side: 'quartz_pillar_side' }, { ...PICK(1, 0.8), rot: 'axis' });
block('chiseled_quartz', 'Резной кварц', 'chiseled_quartz', PICK(1, 0.8));
block('smooth_quartz', 'Гладкий кварц', 'smooth_quartz', PICK(1, 0.8));
block('sandstone', 'Песчаник', { top: 'sandstone_top', side: 'sandstone_side', bottom: 'sandstone_bottom' }, PICK(1, 0.8));
block('cut_sandstone', 'Тёсаный песчаник', { top: 'sandstone_top', side: 'cut_sandstone' }, PICK(1, 0.8));
block('smooth_sandstone', 'Гладкий песчаник', 'sandstone_top', PICK(1, 0.8));
block('chiseled_sandstone', 'Резной песчаник', { top: 'sandstone_top', side: 'chiseled_sandstone' }, PICK(1, 0.8));
block('red_sandstone', 'Красный песчаник', { top: 'red_sandstone_top', side: 'red_sandstone_side', bottom: 'red_sandstone_bottom' }, PICK(1, 0.8));
block('cut_red_sandstone', 'Тёсаный красный песчаник', { top: 'red_sandstone_top', side: 'cut_red_sandstone' }, PICK(1, 0.8));
block('smooth_red_sandstone', 'Гладкий красный песчаник', 'red_sandstone_top', PICK(1, 0.8));
block('chiseled_red_sandstone', 'Резной красный песчаник', { top: 'red_sandstone_top', side: 'chiseled_red_sandstone' }, PICK(1, 0.8));
block('bricks', 'Кирпичи', 'bricks', PICK(1, 2));
block('packed_mud', 'Утрамбованная грязь', 'packed_mud', { hard: 1, sound: 'dirt' });
block('mud_bricks', 'Кирпичи из грязи', 'mud_bricks', PICK(1, 1.5));
block('terracotta', 'Терракота', 'terracotta', { ...PICK(1, 1.25), cat: 'color' });

// --- руды ---
const ORES = [
  ['coal', 'Угольная', 1], ['copper', 'Медная', 2], ['iron', 'Железная', 2],
  ['gold', 'Золотая', 3], ['diamond', 'Алмазная', 3], ['emerald', 'Изумрудная', 3],
];
for (const [o, a, tier] of ORES) block(`${o}_ore`, `${a} руда`, `${o}_ore`, { ...PICK(tier, 3), drop: o, cat: 'ores', xp: tier });
for (const [o, a, tier] of ORES) block(`slate_${o}_ore`, `Сланцевая ${a.toLowerCase()} руда`, `slate_${o}_ore`, { ...PICK(tier, 4.5), drop: o, cat: 'ores', xp: tier });

// --- металлы ---
block('coal_block', 'Угольный блок', 'coal_block', { ...PICK(1, 5), cat: 'ores' });
const COPPER = [['', 'Медный блок', 'Резная медь'], ['exposed_', 'Потемневшая медь', 'Потемневшая резная медь'], ['weathered_', 'Позеленевшая медь', 'Позеленевшая резная медь'], ['oxidized_', 'Окисленная медь', 'Окисленная резная медь']];
for (const [p, n1, n2] of COPPER) {
  block(`${p}copper_block`, n1, `${p}copper_block`, { ...PICK(2, 3), cat: 'ores', sound: 'metal', ages: p !== 'oxidized_' });
  block(`${p}cut_copper`, n2, `${p}cut_copper`, { ...PICK(2, 3), cat: 'ores', sound: 'metal', ages: p !== 'oxidized_' });
}
block('iron_block', 'Железный блок', 'iron_block', { ...PICK(2, 5), cat: 'ores', sound: 'metal' });
block('gold_block', 'Золотой блок', 'gold_block', { ...PICK(3, 3), cat: 'ores', sound: 'metal' });
block('diamond_block', 'Алмазный блок', 'diamond_block', { ...PICK(3, 5), cat: 'ores', sound: 'metal' });
block('emerald_block', 'Изумрудный блок', 'emerald_block', { ...PICK(3, 5), cat: 'ores', sound: 'metal' });
block('peklit_block', 'Назаритовый блок', 'peklit_block', { ...PICK(4, 50), cat: 'ores', sound: 'metal' });

// --- дерево ---
export const WOODS = [
  ['oak', 'Дубовое', 'Дубовые'], ['birch', 'Берёзовое', 'Берёзовые'], ['spruce', 'Еловое', 'Еловые'],
  ['jungle', 'Тропическое', 'Тропические'], ['acacia', 'Акациевое', 'Акациевые'], ['dark_oak', 'Тёмное дубовое', 'Тёмные дубовые'],
  ['cherry', 'Вишнёвое', 'Вишнёвые'], ['mangrove', 'Мангровое', 'Мангровые'],
];
const WOOD = { hard: 2, tool: 'axe', sound: 'wood' };
for (const [w, n, p] of WOODS) {
  block(`${w}_log`, `${n} бревно`, { top: `${w}_log_top`, side: `${w}_log_side` }, { ...WOOD, ...NAT, rot: 'axis', tags: ['log'] });
  block(`stripped_${w}_log`, `Ошкуренное ${n.toLowerCase()} бревно`, { top: `stripped_${w}_log_top`, side: `stripped_${w}_log_side` }, { ...WOOD, rot: 'axis', tags: ['log'] });
  block(`${w}_planks`, `${p} доски`, `${w}_planks`, { ...WOOD, tags: ['planks'] });
  block(`${w}_leaves`, w === 'spruce' ? 'Еловая хвоя' : `${p} листья`, `${w}_leaves`, { opaque: false, pass: 'cutout', hard: 0.2, sound: 'grass', leaves: true, cat: 'plants', drop: null, flammable: true });
}
block('bamboo_block', 'Бамбуковый блок', { top: 'bamboo_log_top', side: 'bamboo_log_side' }, { ...WOOD, ...NAT, rot: 'axis', tags: ['log'] });
block('stripped_bamboo_block', 'Ошкуренный бамбуковый блок', { top: 'stripped_bamboo_log_top', side: 'stripped_bamboo_log_side' }, { ...WOOD, rot: 'axis', tags: ['log'] });
block('bamboo_planks', 'Бамбуковые доски', 'bamboo_planks', { ...WOOD, tags: ['planks'] });

// --- цветные ---
for (const [c, m] of COLORS) block(`fluff_${c}`, `${m} пух`, `fluff_${c}`, { hard: 0.8, sound: 'fluff', cat: 'color', tags: ['fluff'] });
for (const [c, m] of COLORS) block(`concrete_${c}`, `${m} бетон`, `concrete_${c}`, { ...PICK(1, 1.8), cat: 'color' });
for (const [c, m] of COLORS) block(`terracotta_${c}`, `${adj(m, 'f')} терракота`, `terracotta_${c}`, { ...PICK(1, 1.25), cat: 'color' });
block('glass', 'Стекло', 'glass', { opaque: false, pass: 'cutout', cullSame: true, hard: 0.3, sound: 'glass', cat: 'color' });
for (const [c, m] of COLORS) block(`glass_${c}`, `${adj(m, 'n')} стекло`, `glass_${c}`, { opaque: false, pass: 'trans', cullSame: true, hard: 0.3, sound: 'glass', cat: 'color' });

// --- утварь ---
block('workbench', 'Верстак', { top: 'workbench_top', side: 'workbench_side', bottom: 'oak_planks' }, { ...WOOD, cat: 'deco', station: 'bench' });
block('furnace', 'Печь', { top: 'furnace_top', side: 'furnace_side', front: 'furnace_front' }, { ...PICK(1, 3.5), cat: 'deco', rot: 'facing', station: 'furnace' });
block('chest', 'Сундук', { top: 'chest_top', side: 'chest_side', front: 'chest_front' }, { ...WOOD, cat: 'deco', rot: 'facing', chest: true });
block('bookshelf', 'Книжная полка', { top: 'oak_planks', side: 'bookshelf' }, { ...WOOD, cat: 'deco' });
block('lamp', 'Лампа', 'lamp', { hard: 0.3, sound: 'glass', cat: 'deco', light: 15 });
block('torch', 'Факел', 'torch', { solid: false, opaque: false, shape: 'torch', pass: 'cutout', light: 14, hard: 0, sound: 'wood', cat: 'deco' });
block('glowstone', 'Светокамень', 'glowstone', { hard: 0.3, sound: 'glass', cat: 'hell', light: 15 });
block('hay', 'Сноп сена', { top: 'hay_top', side: 'hay_side' }, { hard: 0.5, sound: 'grass', cat: 'deco', rot: 'axis' });
block('pumpkin', 'Тыква', { top: 'pumpkin_top', side: 'pumpkin_side' }, { hard: 1, tool: 'axe', sound: 'wood', cat: 'plants' });
block('melon', 'Арбуз', { top: 'melon_top', side: 'melon_side' }, { hard: 1, tool: 'axe', sound: 'wood', cat: 'plants', food: 0 });
block('cactus', 'Кактус', { top: 'cactus_top', side: 'cactus_side' }, { hard: 0.4, sound: 'grass', cat: 'plants', hurts: 1 });

// --- растения ---
block('tall_grass', 'Высокая трава', 'tall_grass', { ...PLANT, drop: null });
block('fern', 'Папоротник', 'fern', { ...PLANT, drop: null });
block('dead_bush', 'Сухой куст', 'dead_bush', PLANT);
const FLOWERS = [
  ['tulip_red', 'Красный тюльпан'], ['tulip_orange', 'Оранжевый тюльпан'], ['tulip_pink', 'Розовый тюльпан'],
  ['tulip_white', 'Белый тюльпан'], ['daisy', 'Ромашка'], ['dandelion', 'Одуванчик'], ['cornflower', 'Василёк'],
  ['poppy', 'Мак'], ['bluebell', 'Колокольчик'],
];
for (const [k, n] of FLOWERS) block(k, n, k, { ...PLANT, tags: ['flower'] });
block('mushroom_red', 'Мухомор', 'mushroom_red', PLANT);
block('mushroom_brown', 'Гриб', 'mushroom_brown', PLANT);

// --- Пекло ---
const HELL = { cat: 'hell' };
block('pekelnik', 'Пекельник', 'pekelnik', { ...HELL, ...PICK(1, 0.4) });
block('pekel_bricks', 'Пекельный кирпич', 'pekel_bricks', { ...HELL, ...PICK(1, 2) });
block('red_pekel_bricks', 'Красный пекельный кирпич', 'red_pekel_bricks', { ...HELL, ...PICK(1, 2) });
block('soul_sand', 'Песок душ', 'soul_sand', { ...HELL, hard: 0.5, tool: 'shovel', sound: 'sand', slow: 0.4 });
block('soul_soil', 'Земля душ', 'soul_soil', { ...HELL, hard: 0.5, tool: 'shovel', sound: 'sand' });
block('magma', 'Магма', 'magma', { ...HELL, ...PICK(1, 0.5), light: 3, hurts: 1 });
block('blackstone', 'Чернокамень', { top: 'blackstone_top', side: 'blackstone' }, { ...HELL, ...PICK(1) });
block('polished_blackstone', 'Полированный чернокамень', 'polished_blackstone', { ...HELL, ...PICK(1, 2) });
block('blackstone_bricks', 'Кирпичи из чернокамня', 'blackstone_bricks', { ...HELL, ...PICK(1, 2) });
block('hell_quartz_ore', 'Пекельная кварцевая руда', 'hell_quartz_ore', { ...HELL, ...PICK(1, 3), drop: 'quartz', xp: 2 });
block('hell_gold_ore', 'Пекельная золотая руда', 'hell_gold_ore', { ...HELL, ...PICK(1, 3), drop: 'gold', xp: 1 });
block('peklit_ore', 'Назаритовая руда', { top: 'peklit_ore_top', side: 'peklit_ore_side' }, { ...HELL, ...PICK(4, 30), drop: 'peklit', xp: 5 });
block('portal', 'Портал', 'portal', { ...HELL, solid: false, opaque: false, pass: 'trans', light: 11, hard: 0.2, drop: null, sound: 'glass', portal: true });

// --- ступеньки и плиты ---
const STAIRS = [
  'stone', 'cobble', 'mossy_cobble', 'stone_bricks', 'mossy_stone_bricks', 'granite', 'polished_granite',
  'diorite', 'polished_diorite', 'andesite', 'polished_andesite', 'tuff', 'polished_tuff', 'tuff_bricks',
  'cobbled_slate', 'polished_slate', 'slate_bricks', 'slate_tiles', 'sandstone', 'smooth_sandstone',
  'red_sandstone', 'smooth_red_sandstone', 'bricks', 'mud_bricks', 'quartz_block', 'smooth_quartz',
  'cut_copper', 'exposed_cut_copper', 'weathered_cut_copper', 'oxidized_cut_copper',
  'blackstone', 'polished_blackstone', 'blackstone_bricks', 'pekel_bricks', 'red_pekel_bricks',
  ...WOODS.map(([w]) => `${w}_planks`), 'bamboo_planks',
];
const SLABS_ONLY = ['smooth_stone', 'cut_sandstone', 'cut_red_sandstone'];
for (const k of [...STAIRS, ...SLABS_ONLY]) {
  const b = BY_KEY[k];
  const base = { hard: b.hard, tool: b.tool, tier: b.tier, sound: b.sound, opaque: false, cat: 'stairs', tags: b.tags.includes('planks') ? ['wood_shape'] : [] };
  const tex = { top: b.tex.top, side: b.tex.side, bottom: b.tex.bottom };
  if (!SLABS_ONLY.includes(k)) block(`${k}_stairs`, `Ступеньки: ${b.name.toLowerCase()}`, tex, { ...base, shape: 'stairs', ages: b.ages });
  block(`${k}_slab`, `Плита: ${b.name.toLowerCase()}`, tex, { ...base, shape: 'slab', ages: b.ages });
}

// --- ферма (новые блоки — сюда, в конец) ---
block('farmland', 'Грядка', { top: 'farmland_top', side: 'dirt' }, { ...NAT, hard: 0.6, tool: 'shovel', sound: 'dirt', drop: 'dirt' });
block('wheat_crop', 'Пшеница на грядке', 'wheat_3', { ...PLANT, drop: 'wheat', crop: true, stages: ['wheat_0', 'wheat_1', 'wheat_2', 'wheat_3'] });

// --- подземелья: шахты и Тёмный город (новые блоки — только в конец!) ---
block('deep_moss', 'Глубинный мох', 'deep_moss', { ...NAT, hard: 0.4, sound: 'grass', tool: 'hoe' });
block('deep_lamp', 'Глубинный фонарь', 'deep_lamp', { hard: 0.5, sound: 'glass', cat: 'deco', light: 15 });
block('cobweb', 'Паутина', 'cobweb', { ...PLANT, cat: 'deco', hard: 2, tool: 'sword', drop: null, web: true });
block('rail', 'Рельсы', 'rail', { solid: false, opaque: false, shape: 'carpet', pass: 'cutout', hard: 0.7, tool: 'pick', sound: 'metal', cat: 'deco' });

// --- станки, чары, стойка для брони, ковры, лазурит (новые блоки — только в конец!) ---
const STATION = { cat: 'deco', opaque: false, iconCube: true };
block('enchant_table', 'Стол чар', { top: 'ench_top', side: 'ench_side', bottom: 'ench_bottom' }, { ...STATION, ...PICK(1, 5), shape: 'ench', station: 'enchant', light: 7 });
block('anvil', 'Наковальня', { top: 'anvil_top', side: 'anvil_side' }, { ...STATION, ...PICK(1, 5), shape: 'anvil', station: 'anvil', sound: 'metal', falls: true, anvil: 0 });
block('grindstone', 'Точило', { top: 'grind_top', side: 'grind_side' }, { ...STATION, ...PICK(1, 2), shape: 'grind', station: 'grind' });
block('smithing_table', 'Кузнечный стол', { top: 'smith_top', side: 'smith_side', bottom: 'dark_oak_planks' }, { ...STATION, opaque: true, hard: 2.5, tool: 'axe', sound: 'wood', station: 'smith' });
block('stonecutter', 'Камнерез', { top: 'cutter_top', side: 'cutter_side', bottom: 'smooth_stone' }, { ...STATION, ...PICK(1, 3.5), shape: 'cutter', station: 'cutter' });
block('smoker', 'Коптильня', { top: 'smoker_top', side: 'smoker_side', front: 'smoker_front', bottom: 'smoker_top' }, { ...STATION, opaque: true, ...PICK(1, 3.5), rot: 'facing', station: 'smoker' });
block('blast_furnace', 'Плавильная печь', { top: 'blast_top', side: 'blast_side', front: 'blast_front', bottom: 'blast_top' }, { ...STATION, opaque: true, ...PICK(1, 3.5), rot: 'facing', station: 'blast' });
block('loom', 'Ткацкий станок', { top: 'loom_top', side: 'loom_side', front: 'loom_front', bottom: 'oak_planks' }, { ...STATION, opaque: true, hard: 2.5, tool: 'axe', sound: 'wood', rot: 'facing', station: 'loom' });
block('barrel', 'Бочка', { top: 'barrel_top', side: 'barrel_side', bottom: 'barrel_top' }, { ...STATION, opaque: true, hard: 2.5, tool: 'axe', sound: 'wood', chest: true });
block('armor_stand', 'Стойка для брони', 'oak_planks', { cat: 'deco', opaque: false, shape: 'stand', hard: 0.6, tool: 'axe', sound: 'wood', chest: true, chestSize: 4, stand: true, rot: 'facing', iconTex: 'items/armor_stand' });
block('lapis_ore', 'Лазуритовая руда', 'lapis_ore', { ...PICK(2, 3), cat: 'ores', drop: 'lapis', xp: 3 });
block('slate_lapis_ore', 'Сланцевая лазуритовая руда', 'slate_lapis_ore', { ...PICK(2, 4.5), cat: 'ores', drop: 'lapis', xp: 3 });
block('lapis_block', 'Лазуритовый блок', 'lapis_block', { ...PICK(1, 3), cat: 'ores' });
for (const [c, m] of COLORS) block(`carpet_${c}`, `${m} ковёр`, `fluff_${c}`, { solid: false, opaque: false, shape: 'carpet', hard: 0.1, sound: 'fluff', cat: 'color', iconCube: true });

// --- 0.3: ещё блоки (новые — сюда, в конец) ---
const ANV = { ...STATION, ...PICK(1, 5), shape: 'anvil', station: 'anvil', sound: 'metal', falls: true };
block('anvil_chipped', 'Надбитая наковальня', { top: 'anvil_top_1', side: 'anvil_side_1' }, { ...ANV, anvil: 1 });
block('anvil_damaged', 'Треснувшая наковальня', { top: 'anvil_top_2', side: 'anvil_side_2' }, { ...ANV, anvil: 2 });
block('polished_stone', 'Полированный камень', 'polished_stone', PICK(1, 1.5));
block('prismarine', 'Морской камень', 'prismarine', PICK(1, 1.5));
block('prismarine_bricks', 'Морской кирпич', 'prismarine_bricks', PICK(1, 1.5));
block('dark_prismarine', 'Тёмный морской камень', 'dark_prismarine', PICK(1, 1.5));
block('sea_lantern', 'Морской фонарь', 'sea_lantern', { hard: 0.3, sound: 'glass', light: 15, cat: 'deco' });
block('sponge', 'Губка', 'sponge', { hard: 0.6, sound: 'fluff', sponge: true, cat: 'deco' });
block('wet_sponge', 'Мокрая губка', 'wet_sponge', { hard: 0.6, sound: 'fluff', cat: 'deco' });
block('slime_block', 'Блок слизи', 'slime_block', { opaque: false, pass: 'trans', cullSame: true, hard: 0, sound: 'fluff', bounce: true, cat: 'deco' });
block('honey_block', 'Медовый блок', 'honey_block', { opaque: false, pass: 'trans', cullSame: true, hard: 0, sound: 'fluff', sticky: true, slow: 0.4, cat: 'deco' });
block('honeycomb_block', 'Блок сот', 'honeycomb_block', { hard: 0.6, sound: 'fluff', cat: 'deco' });
block('star_stone', 'Звёздный камень', 'star_stone', PICK(1, 3));
block('star_stone_bricks', 'Звёздные кирпичи', 'star_stone_bricks', PICK(1, 3));
block('purple_block', 'Пурпурный блок', 'purple_block', PICK(1, 1.5));
block('purple_pillar', 'Пурпурная колонна', { top: 'purple_pillar_top', side: 'purple_pillar_side' }, { ...PICK(1, 1.5), rot: 'axis' });
block('mycelium', 'Грибница', { top: 'mycelium_top', side: 'mycelium_side', bottom: 'dirt' }, { ...NAT, hard: 0.6, tool: 'shovel', drop: 'dirt', sound: 'grass' });
block('red_mushroom_block', 'Шляпка красного гриба', 'red_mushroom_block', { ...NAT, hard: 0.2, tool: 'axe', sound: 'wood' });
block('brown_mushroom_block', 'Шляпка бурого гриба', 'brown_mushroom_block', { ...NAT, hard: 0.2, tool: 'axe', sound: 'wood' });
block('mushroom_stem', 'Ножка гриба', 'mushroom_stem', { ...NAT, hard: 0.2, tool: 'axe', sound: 'wood' });
block('raw_iron_block', 'Блок сырого железа', 'raw_iron_block', { ...PICK(2, 5), cat: 'ores' });
block('raw_gold_block', 'Блок сырого золота', 'raw_gold_block', { ...PICK(3, 5), cat: 'ores' });
block('raw_copper_block', 'Блок сырой меди', 'raw_copper_block', { ...PICK(2, 5), cat: 'ores' });
export const CORALS = [['blue', 'Синий'], ['pink', 'Розовый'], ['purple', 'Фиолетовый'], ['red', 'Красный'], ['yellow', 'Жёлтый']];
for (const [c, m] of CORALS) block(`coral_${c}`, `${m} коралловый блок`, `coral_${c}`, { ...PICK(1, 1.5), cat: 'nature', drop: `dead_coral_${c}` });
for (const [c, m] of CORALS) block(`dead_coral_${c}`, `Мёртвый ${m.toLowerCase()} коралловый блок`, `dead_coral_${c}`, { ...PICK(1, 1.5), cat: 'nature' });
block('hell_wart_block', 'Блок пекельного нароста', 'hell_wart_block', { hard: 1, tool: 'hoe', sound: 'grass', cat: 'hell' });
block('blue_wart_block', 'Блок синего нароста', 'blue_wart_block', { hard: 1, tool: 'hoe', sound: 'grass', cat: 'hell' });
block('shroomlight', 'Светогриб', 'shroomlight', { hard: 1, sound: 'grass', light: 15, cat: 'hell' });
block('crying_obsidian', 'Плачущий обсидиан', 'crying_obsidian', { ...PICK(4, 50), light: 10, cat: 'hell' });
block('bone_block', 'Костяной блок', { top: 'bone_block_top', side: 'bone_block_side' }, { ...PICK(1, 2), rot: 'axis', cat: 'build' });
block('dried_kelp_block', 'Блок сушёных водорослей', { top: 'kelp_block_top', side: 'kelp_block_side' }, { hard: 0.5, sound: 'grass', cat: 'nature' });
block('red_ore', 'Красная руда', 'red_ore', { ...PICK(3, 3), cat: 'ores', drop: 'red_dust', dropN: [4, 5], xp: 3 });
block('slate_red_ore', 'Сланцевая красная руда', 'slate_red_ore', { ...PICK(3, 4.5), cat: 'ores', drop: 'red_dust', dropN: [4, 5], xp: 3 });
block('red_dust_block', 'Блок красной пыли', 'red_dust_block', { ...PICK(1, 5), cat: 'ores', light: 4 });
block('carved_pumpkin', 'Вырезанная тыква', { top: 'pumpkin_top', side: 'pumpkin_side', front: 'carved_pumpkin' }, { hard: 1, tool: 'axe', sound: 'wood', rot: 'facing', cat: 'plants' });
block('jack_lantern', 'Тыква-светильник', { top: 'pumpkin_top', side: 'pumpkin_side', front: 'jack_lantern' }, { hard: 1, tool: 'axe', sound: 'wood', rot: 'facing', light: 15, cat: 'deco' });
block('beehive', 'Улей', { top: 'beehive_top', side: 'beehive_side', front: 'beehive_front' }, { hard: 0.6, tool: 'axe', sound: 'wood', rot: 'facing', cat: 'deco' });
block('target', 'Мишень', { top: 'target_top', side: 'target_side' }, { hard: 0.5, tool: 'hoe', sound: 'grass', cat: 'deco' });
block('lodestone', 'Магнитный камень', { top: 'lodestone_top', side: 'lodestone_side' }, { ...PICK(1, 3.5), cat: 'deco' });
block('note_block', 'Нотный блок', 'note_block', { hard: 0.8, tool: 'axe', sound: 'wood', note: true, cat: 'deco' });
block('jukebox', 'Проигрыватель', { top: 'jukebox_top', side: 'jukebox_side' }, { hard: 2, tool: 'axe', sound: 'wood', jukebox: true, cat: 'deco' });
block('tnt', 'Динамит', { top: 'tnt_top', side: 'tnt_side', bottom: 'tnt_bottom' }, { hard: 0, sound: 'grass', tnt: true, cat: 'deco' });
block('spawner', 'Клетка призыва', 'spawner', { opaque: false, pass: 'cutout', ...PICK(1, 5), drop: null, sound: 'metal', spawner: true, cat: 'deco', iconCube: true });
block('beacon', 'Маяк', { top: 'beacon_top', side: 'beacon_side', bottom: 'obsidian' }, { opaque: false, pass: 'trans', hard: 3, sound: 'glass', light: 15, cat: 'deco' });
block('copper_grate', 'Медная решётка', 'copper_grate', { opaque: false, pass: 'cutout', ...PICK(2, 3), sound: 'metal', cat: 'ores' });
block('copper_bulb', 'Медная лампа', 'copper_bulb', { ...PICK(2, 3), sound: 'metal', light: 15, cat: 'ores' });
block('reinforced_slate', 'Укреплённый сланец', { top: 'reinforced_slate_top', side: 'reinforced_slate_side' }, { hard: Infinity, drop: null, cat: 'build' });
block('lantern', 'Фонарь', 'lantern', { opaque: false, pass: 'cutout', shape: 'lantern', ...PICK(1, 3.5), sound: 'metal', light: 15, cat: 'deco', iconTex: 'items/lantern' });
block('soul_lantern', 'Синий фонарь', 'soul_lantern', { opaque: false, pass: 'cutout', shape: 'lantern', ...PICK(1, 3.5), sound: 'metal', light: 10, cat: 'deco', iconTex: 'items/soul_lantern' });
block('campfire', 'Костёр', { top: 'campfire_top', side: 'campfire_side' }, { opaque: false, pass: 'cutout', shape: 'campfire', hard: 2, tool: 'axe', sound: 'wood', light: 15, hurts: 1, cat: 'deco', iconTex: 'items/campfire' });
block('cauldron', 'Котёл', { top: 'cauldron_top', side: 'cauldron_side', bottom: 'cauldron_bottom' }, { opaque: false, shape: 'cauldron', ...PICK(1, 2), sound: 'metal', cat: 'deco', iconCube: true });
block('ladder', 'Лестница', 'ladder', { solid: false, opaque: false, pass: 'cutout', shape: 'ladder', hard: 0.4, tool: 'axe', sound: 'wood', climb: true, cat: 'deco' });
for (const [d, n, tex, hard, tool, snd] of [['oak_door', 'Дубовая дверь', 'oak_door', 3, 'axe', 'wood'], ['iron_door', 'Железная дверь', 'iron_door', 5, 'pick', 'metal']]) {
  block(d, n, { top: `${tex}_bottom`, side: `${tex}_bottom`, bottom: `${tex}_bottom` }, { opaque: false, pass: 'cutout', shape: 'door', hard, tool, sound: snd, door: 'lo', cat: 'deco', iconTex: `items/${d}` });
  block(`${d}_top`, n, { top: `${tex}_top`, side: `${tex}_top`, bottom: `${tex}_top` }, { opaque: false, pass: 'cutout', shape: 'door', hard, tool, sound: snd, door: 'hi', drop: d, hidden: true, cat: 'deco' });
}
for (const [w, n] of WOODS) block(`${w}_fence`, `${n.replace(/ое(?=\s|$)/g, 'ый')} забор`, `${w}_planks`, { opaque: false, shape: 'fence', hard: 2, tool: 'axe', sound: 'wood', fence: true, cat: 'deco', iconCube: true, tags: ['fence'] });
for (const [c, m] of COLORS) block(`powder_${c}`, `${m} сухой бетон`, `powder_${c}`, { hard: 0.5, tool: 'shovel', sound: 'sand', falls: true, hardens: `concrete_${c}`, cat: 'color' });
for (const [c, m] of COLORS) block(`glazed_${c}`, `${adj(m, 'f')} глазурованная терракота`, `glazed_${c}`, { ...PICK(1, 1.4), rot: 'facing', cat: 'color', tex2: true });
const STAIRS2 = ['polished_stone', 'prismarine', 'prismarine_bricks', 'dark_prismarine', 'star_stone_bricks', 'purple_block', 'polished_basalt', 'smooth_basalt', 'calcite', 'quartz_bricks', 'end_less'].filter((k) => BY_KEY[k]);
for (const k of STAIRS2) {
  const b = BY_KEY[k];
  const base = { hard: b.hard, tool: b.tool, tier: b.tier, sound: b.sound, opaque: false, cat: 'stairs', tags: [] };
  const tex = { top: b.tex.top, side: b.tex.side, bottom: b.tex.bottom };
  block(`${k}_stairs`, `Ступеньки: ${b.name.toLowerCase()}`, tex, { ...base, shape: 'stairs' });
  block(`${k}_slab`, `Плита: ${b.name.toLowerCase()}`, tex, { ...base, shape: 'slab' });
}

// --- 0.4: бамбук, Седой лес, Эндермир, зелья, черепа ---
block('bamboo', 'Бамбук', { top: 'bamboo_top', side: 'bamboo_stalk' }, { opaque: false, pass: 'cutout', shape: 'pole', hard: 0.5, tool: 'axe', sound: 'wood', cat: 'plants', iconTex: 'items/bamboo' });
block('sugar_cane', 'Тростник', 'sugar_cane', { ...PLANT, iconTex: 'items/sugar_cane' });
block('hell_wart_plant', 'Пекельный нарост', 'hell_wart_plant', { ...PLANT, cat: 'hell', drop: 'hell_wart', dropN: [1, 3], hidden: true });
block('pale_oak_log', 'Седое бревно', { top: 'pale_oak_log_top', side: 'pale_oak_log_side' }, { ...WOOD, ...NAT, rot: 'axis', tags: ['log'] });
block('stripped_pale_oak_log', 'Ошкуренное седое бревно', { top: 'stripped_pale_oak_log_top', side: 'stripped_pale_oak_log_side' }, { ...WOOD, rot: 'axis', tags: ['log'] });
block('pale_oak_planks', 'Седые доски', 'pale_oak_planks', { ...WOOD, tags: ['planks'] });
block('pale_oak_leaves', 'Седые листья', 'pale_oak_leaves', { opaque: false, pass: 'cutout', hard: 0.2, sound: 'grass', leaves: true, cat: 'plants', drop: null, flammable: true });
block('pale_oak_fence', 'Седой забор', 'pale_oak_planks', { opaque: false, shape: 'fence', hard: 2, tool: 'axe', sound: 'wood', fence: true, cat: 'deco', iconCube: true, tags: ['fence'] });
for (const [k, n, t] of [['pale_oak_planks', 'седые доски', 'pale_oak_planks'], ['resin_bricks', 'смоляные кирпичи', 'resin_bricks']]) {
  const base = { hard: 2, tool: k.startsWith('pale') ? 'axe' : 'pick', tier: k.startsWith('pale') ? 0 : 1, sound: k.startsWith('pale') ? 'wood' : 'stone', opaque: false, cat: 'stairs', tags: k.startsWith('pale') ? ['wood_shape'] : [] };
  if (k === 'resin_bricks') block('resin_bricks', 'Смоляные кирпичи', 'resin_bricks', PICK(1, 1.5));
  block(`${k}_stairs`, `Ступеньки: ${n}`, t, { ...base, shape: 'stairs' });
  block(`${k}_slab`, `Плита: ${n}`, t, { ...base, shape: 'slab' });
}
block('pale_moss_block', 'Седой мох', 'pale_moss', { hard: 0.1, tool: 'hoe', sound: 'grass', cat: 'nature' });
block('pale_moss_carpet', 'Седой мшистый ковёр', 'pale_moss', { solid: false, opaque: false, pass: 'cutout', shape: 'carpet', hard: 0.1, sound: 'grass', cat: 'plants' });
block('pale_hanging_moss', 'Седой висячий мох', 'pale_hanging_moss', { ...PLANT, hangs: true });
block('eyeblossom', 'Глазоцвет', 'eyeblossom_closed', { ...PLANT, eyeblossom: 'eyeblossom_open' });
block('eyeblossom_open', 'Открытый глазоцвет', 'eyeblossom_open', { ...PLANT, light: 4, eyeblossom: 'eyeblossom' });
block('resin_clump', 'Комок смолы', 'resin_clump', { ...PLANT, cat: 'nature' });
block('resin_block', 'Блок смолы', 'resin_block', { hard: 0.3, sound: 'dirt', cat: 'build' });
block('chiseled_resin_bricks', 'Резные смоляные кирпичи', 'chiseled_resin_bricks', PICK(1, 1.5));
block('creaking_heart', 'Сердце скрипня', { top: 'creaking_heart_top', side: 'creaking_heart_side' }, { ...WOOD, rot: 'axis', cat: 'nature', light: 3 });
block('end_frame', 'Рамка портала Эндермира', { top: 'end_frame_top', side: 'end_frame_side', bottom: 'star_stone' }, { opaque: false, shape: 'frame', hard: Infinity, sound: 'stone', cat: 'deco', iconCube: true, light: 1 });
block('end_frame_eye', 'Рамка портала с Оком', { top: 'end_frame_top_eye', side: 'end_frame_side', bottom: 'star_stone' }, { opaque: false, shape: 'frame', hard: Infinity, sound: 'stone', cat: 'deco', iconCube: true, light: 3, drop: null });
block('end_portal', 'Портал в Эндермир', 'end_portal', { solid: false, opaque: false, selectable: false, shape: 'carpet', pass: 'solid', hard: Infinity, drop: null, light: 15, endPortal: true, cat: 'deco', hidden: true });
block('end_rod', 'Эндер-жезл', 'end_rod', { solid: false, opaque: false, pass: 'cutout', shape: 'torch', hard: 0, light: 14, sound: 'glass', cat: 'deco', iconTex: 'items/end_rod' });
block('chorus_plant', 'Хорус', 'chorus_plant', { opaque: false, pass: 'cutout', shape: 'pole', hard: 0.4, tool: 'axe', sound: 'wood', drop: 'chorus_fruit', cat: 'plants' });
block('chorus_flower', 'Цветок хоруса', 'chorus_flower', { opaque: false, pass: 'cutout', hard: 0.4, tool: 'axe', sound: 'wood', cat: 'plants' });
block('dragon_egg', 'Яйцо дракона', 'dragon_egg', { opaque: false, shape: 'egg', hard: 3, light: 1, sound: 'stone', cat: 'deco', iconCube: true });
block('end_crystal', 'Кристалл Края', 'end_crystal', { opaque: false, pass: 'cutout', shape: 'crystal', hard: 0, light: 15, crystal: true, sound: 'glass', cat: 'deco', iconCube: true, drop: null });
block('brewing_stand', 'Варочная стойка', { top: 'brewing_top', side: 'brewing_side', bottom: 'cobble' }, { ...STATION, shape: 'brew', ...PICK(1, 0.5), station: 'brew', light: 1, iconTex: 'items/brewing_stand' });
const HEAD = { opaque: false, shape: 'head', hard: 1, sound: 'stone', cat: 'deco', rot: 'facing', iconCube: true };
for (const [k, n] of [['wither_skull', 'Череп чёрного скелета'], ['skeleton_skull', 'Череп костяка'], ['zombie_head', 'Голова гниляка'], ['creeper_head', 'Голова шипуна'], ['dragon_head', 'Голова дракона']]) {
  block(k, n, { top: `${k}_top`, side: `${k}_side`, front: `${k}_front`, bottom: `${k}_top` }, HEAD);
}
block('infested_stone', 'Камень с чешуйницей', 'stone', { hard: 0.75, tool: 'pick', infested: true, drop: null, cat: 'build' });
block('infested_stone_bricks', 'Кирпичи с чешуйницей', 'stone_bricks', { hard: 0.75, tool: 'pick', infested: true, drop: null, cat: 'build' });

// ================== ПРЕДМЕТЫ ==================
item('stick', 'Палка');
item('coal', 'Уголь', { fuel: 8 });
item('copper', 'Медь');
item('iron', 'Железо');
item('gold', 'Золото');
item('diamond', 'Алмаз');
item('emerald', 'Изумруд');
item('quartz', 'Кварц');
item('peklit', 'Назарит');
item('leather', 'Кожа');
item('portal_key', 'Ключ Пекла', { stack: 1, use: 'portal' });
item('lapis', 'Лазурит', { cat: 'ench' });
item('paper', 'Бумага');
item('book', 'Книга', { cat: 'ench' });
item('ench_book', 'Зачарованная книга', { cat: 'ench', stack: 1 });
item('flint', 'Кремень');
item('flint_and_steel', 'Огниво', { stack: 1, dur: 64, use: 'ignite', cat: 'tools' });
item('red_dust', 'Красная пыль');
item('slimeball', 'Слизь');
item('honeycomb', 'Соты');
// яйца призыва (для всех существ из mobdata.js): по земле — появится существо, по клетке призыва — она станет звать его
export const EGGS = Object.entries(MOBS).map(([k, m]) => [k, m.name, m.egg[0], m.egg[1]]);
for (const [k, n, a, b] of EGGS) item(`egg_${k}`, `Яйцо призыва: ${n}`, { use: 'egg', mob: k, cat: 'eggs', texKey: 'egg_base', layers: [['items/egg_base', a], ['items/egg_spots', b]] });

// --- 0.4: добыча с существ, Эндермир, зелья ---
item('bone', 'Кость');
item('bone_meal', 'Костная мука', { use: 'grow' });
item('string', 'Нить');
item('gunpowder', 'Порох');
item('spider_eye', 'Паучий глаз', { cat: 'food', food: 2, eatFx: [['poison', 1, 5]] });
item('fermented_spider_eye', 'Испорченный паучий глаз', { cat: 'potion' });
item('sugar', 'Сахар');
item('feather', 'Перо');
item('ink_sac', 'Чернильный мешок');
item('rotten_flesh', 'Гнилая плоть', { cat: 'food', food: 4, eatFx: [['hunger', 1, 30]] });
item('carrot', 'Морковь', { cat: 'food', food: 3 });
item('golden_carrot', 'Золотая морковь', { cat: 'food', food: 6 });
item('glistering_melon', 'Сверкающий ломтик арбуза', { cat: 'potion' });
item('raw_fish', 'Сырая рыба', { cat: 'food', food: 2 });
item('cooked_fish', 'Жареная рыба', { cat: 'food', food: 5 });
item('pufferfish', 'Иглобрюх', { cat: 'food', food: 1, eatFx: [['poison', 2, 15], ['hunger', 2, 15]] });
item('ender_pearl', 'Эндер-жемчуг', { stack: 16, use: 'throw', shot: 'pearl' });
item('ender_eye', 'Око Края', { use: 'eye' });
item('blaze_rod', 'Огненный стержень');
item('blaze_powder', 'Огненный порошок', { cat: 'potion' });
item('ghast_tear', 'Слеза Плаксы', { cat: 'potion' });
item('magma_cream', 'Магмовый крем', { cat: 'potion' });
item('rabbit_foot', 'Кроличья лапка', { cat: 'potion' });
item('phantom_membrane', 'Перепонка Полуночника', { cat: 'potion' });
item('turtle_scute', 'Щиток черепахи', { cat: 'potion' });
item('armadillo_scute', 'Щиток броненосца');
item('glowstone_dust', 'Светящаяся пыль', { cat: 'potion' });
item('hell_wart', 'Пекельный нарост', { cat: 'potion', use: 'wart' });
item('glass_bottle', 'Пустая бутылка', { cat: 'potion', use: 'fill' });
item('dragon_breath', 'Дыхание дракона', { cat: 'potion' });
item('nether_star', 'Звезда Пекла');
item('breeze_rod', 'Стержень вихря');
item('wind_charge', 'Ветряной заряд', { use: 'throw', shot: 'wind' });
item('snowball', 'Снежок', { stack: 16, use: 'throw', shot: 'snowball' });
item('totem', 'Тотем бессмертия', { stack: 1 });
item('shulker_shell', 'Панцирь ракушника');
item('chorus_fruit', 'Плод хоруса', { cat: 'food', food: 4, eatTp: true });
item('arrow', 'Стрела');
// зелья: обычные (пить), взрывные (бросать) и оседающие (оставляют облако)
for (const [b, n] of BASES) item(`potion_${b}`, n, { cat: 'potion', stack: 1, drink: true, fx: [], color: WATER, texKey: 'potion_bottle', layers: [['items/potion_liquid', WATER], ['items/potion_bottle']] });
for (const v of potionVariants()) {
  item(`potion_${v.id}`, `Зелье ${v.name}${v.tag}`, { cat: 'potion', stack: 1, drink: true, fx: v.fx, color: v.color, texKey: 'potion_bottle', layers: [['items/potion_liquid', v.color], ['items/potion_bottle']] });
  item(`splash_${v.id}`, `Взрывное зелье ${v.name}${v.tag}`, { cat: 'potion', stack: 1, use: 'throw', shot: 'thrown_potion', potion: true, fx: v.fx, color: v.color, texKey: 'splash_bottle', layers: [['items/splash_liquid', v.color], ['items/splash_bottle']] });
  item(`linger_${v.id}`, `Оседающее зелье ${v.name}${v.tag}`, { cat: 'potion', stack: 1, use: 'throw', shot: 'thrown_potion', potion: true, linger: true, fx: v.fx, color: v.color, texKey: 'linger_bottle', layers: [['items/linger_liquid', v.color], ['items/linger_bottle']] });
}

// еда: food — сколько сытости, heal — сколько лечит
item('apple', 'Яблоко', { cat: 'food', food: 4 });
item('raw_meat', 'Сырое мясо', { cat: 'food', food: 2 });
item('cooked_meat', 'Жареное мясо', { cat: 'food', food: 8 });
item('bread', 'Хлеб', { cat: 'food', food: 5 });
item('golden_apple', 'Золотое яблоко', { cat: 'food', food: 4, heal: 8 });
item('melon_slice', 'Ломтик арбуза', { cat: 'food', food: 2 });
item('mushroom_soup', 'Грибной суп', { cat: 'food', food: 6, stack: 1 });

// краски (из цветов) — красят пух, бетон, стекло, терракоту и кожаную одежду
for (const [c, m, hex] of COLORS) item(`dye_${c}`, `${adj(m, 'f')} краска`, { dye: c, color: hex, texKey: `dye_${c}` });

// инструменты: тир 1 дерево, 2 камень, 3 железо, 4 алмаз, 5 назарит
export const TOOL_TIERS = [
  ['wood', 'Деревянная', 'Деревянный', 2, 60, 'Деревянное'], ['stone', 'Каменная', 'Каменный', 4, 130, 'Каменное'],
  ['iron', 'Железная', 'Железный', 6, 250, 'Железное'], ['diamond', 'Алмазная', 'Алмазный', 8, 1560, 'Алмазное'],
  ['peklit', 'Назаритовая', 'Назаритовый', 10, 2030, 'Назаритовое'],
];
export const TOOL_KINDS = ['pick', 'axe', 'shovel', 'sword', 'hoe', 'spear'];
TOOL_TIERS.forEach(([t, fem, masc, speed, dur, neut], i) => {
  const tier = i + 1;
  const T = { stack: 1, cat: 'tools', dur };
  item(`${t}_pick`, `${fem} кирка`, { ...T, tool: { type: 'pick', tier, speed, dmg: 2 + i } });
  item(`${t}_axe`, `${masc} топор`, { ...T, tool: { type: 'axe', tier, speed, dmg: 4 + i * 1.5 } });
  item(`${t}_shovel`, `${fem} лопата`, { ...T, tool: { type: 'shovel', tier, speed, dmg: 2 + i * 0.5 } });
  item(`${t}_sword`, `${masc} меч`, { ...T, tool: { type: 'sword', tier, speed: 1.5, dmg: 4 + i * 1.5 } });
  item(`${t}_hoe`, `${fem} мотыга`, { ...T, tool: { type: 'hoe', tier, speed, dmg: 1 + i * 0.5 } });
  item(`${t}_spear`, `${neut} копьё`, { ...T, tool: { type: 'spear', tier, speed: 1, dmg: 3 + i * 1.5, reach: 2, throwable: true } });
});
item('seeds', 'Семена', { cat: 'plants', plant: 'wheat' });
item('wheat', 'Пшеница', { cat: 'food' });

// одежда: armor — защита, slot — куда надевать (0 голова, 1 тело, 2 ноги, 3 ступни)
export const ARMOR = [
  ['leather', ['Кожаная шапка', 'Кожаная куртка', 'Кожаные штаны', 'Кожаные ботинки'], [1, 3, 2, 1], 80],
  ['iron', ['Железный шлем', 'Железный нагрудник', 'Железные поножи', 'Железные ботинки'], [2, 6, 5, 2], 200],
  ['gold', ['Золотой шлем', 'Золотой нагрудник', 'Золотые поножи', 'Золотые ботинки'], [2, 5, 3, 1], 100],
  ['diamond', ['Алмазный шлем', 'Алмазный нагрудник', 'Алмазные поножи', 'Алмазные ботинки'], [3, 8, 6, 3], 500],
  ['peklit', ['Назаритовый шлем', 'Назаритовый нагрудник', 'Назаритовые поножи', 'Назаритовые ботинки'], [3, 8, 6, 3], 600],
];
export const ARMOR_PARTS = ['helmet', 'chest', 'legs', 'boots'];
for (const [m, names, pts, dur] of ARMOR) {
  ARMOR_PARTS.forEach((p, slot) => item(`${m}_${p}`, names[slot], { stack: 1, cat: 'armor', armor: pts[slot], slot, dur: dur * (slot === 1 ? 1.4 : 1), dyeable: m === 'leather' }));
}

export const id = (key) => BY_KEY[key].id;
export const isTag = (it, tag) => it && it.tags && it.tags.includes(tag);

// все картинки, которые нужны игре
export function allTextureNames() {
  const s = new Set();
  for (const b of BLOCKS) if (b && b.id) for (const k of ['top', 'side', 'bottom', 'front']) s.add(b.tex[k]);
  for (const it of Object.values(ITEMS)) { if (it.icon.tex) s.add(it.icon.tex); for (const [t] of it.layers || []) s.add(t); }
  return [...s];
}
