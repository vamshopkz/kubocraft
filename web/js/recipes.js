// Рецепты Кубокрафта.
//   out   — что получится (ключ предмета из blocks.js)
//   n     — сколько штук (по умолчанию 1)
//   need  — что нужно: { ключ: сколько }. '#planks' — любые доски, '#log' — любое бревно, '#stone' — любой булыжник
//   at    — где делать: нет at — в руках (сетка 2×2 в инвентаре), 'bench' — верстак (сетка 3×3),
//           'furnace' — печь, 'cutter' — камнерез, 'loom' — ткацкий станок, 'smith' — кузнечный стол.
//   Коптильня делает еду из рецептов печи, плавильная печь — всё остальное из рецептов печи.
// Новый рецепт — просто добавь строку в список.
import { BLOCKS, BY_KEY, ITEMS, WOODS, COLORS, ARMOR_PARTS } from './blocks.js?v=0.3.0';

const R = [];
const add = (out, need, n = 1, at) => R.push({ out, need, n, at });

// --- дерево ---
for (const [w] of WOODS) {
  add(`${w}_planks`, { [`${w}_log`]: 1 }, 4);
  add(`${w}_planks`, { [`stripped_${w}_log`]: 1 }, 4);
}
add('bamboo_planks', { bamboo_block: 1 }, 4);
add('bamboo_planks', { stripped_bamboo_block: 1 }, 4);
add('stick', { '#planks': 2 }, 4);
add('workbench', { '#planks': 4 });
add('torch', { stick: 1, coal: 1 }, 4);
add('chest', { '#planks': 8 }, 1, 'bench');
add('furnace', { '#stone': 8 }, 1, 'bench');
add('bookshelf', { '#planks': 6, book: 3 }, 1, 'bench');
add('paper', { wheat: 3 }, 3);
add('book', { paper: 3, leather: 1 });
add('enchant_table', { book: 1, diamond: 2, obsidian: 4 }, 1, 'bench');
add('anvil', { iron_block: 3, iron: 4 }, 1, 'bench');
add('grindstone', { stick: 2, stone: 1, '#planks': 2 }, 1, 'bench');
add('smithing_table', { iron: 2, '#planks': 4 }, 1, 'bench');
add('stonecutter', { iron: 1, stone: 3 }, 1, 'bench');
add('smoker', { furnace: 1, '#log': 4 }, 1, 'bench');
add('blast_furnace', { furnace: 1, iron: 5, smooth_stone: 3 }, 1, 'bench');
add('loom', { fluff_white: 2, '#planks': 2 }, 1, 'bench');
add('barrel', { '#planks': 6, stick: 2 }, 1, 'bench');
add('armor_stand', { stick: 6, stone: 1 }, 1, 'bench');
add('lamp', { glass: 1, coal: 2 }, 1, 'bench');
add('lamp', { glowstone: 1, '#planks': 1 }, 2, 'bench');

// --- инструменты ---
const MAT = { wood: '#planks', stone: '#stone', iron: 'iron', diamond: 'diamond' };
for (const [t, m] of Object.entries(MAT)) {
  add(`${t}_pick`, { [m]: 3, stick: 2 }, 1, 'bench');
  add(`${t}_axe`, { [m]: 3, stick: 2 }, 1, 'bench');
  add(`${t}_shovel`, { [m]: 1, stick: 2 }, 1, 'bench');
  add(`${t}_sword`, { [m]: 2, stick: 1 }, 1, 'bench');
  add(`${t}_hoe`, { [m]: 2, stick: 2 }, 1, 'bench');
  add(`${t}_spear`, { [m]: 1, stick: 3 }, 1, 'bench');
}
// назаритовые вещи — на кузнечном столе из алмазных (чары сохраняются)
for (const k of ['pick', 'axe', 'shovel', 'sword', 'hoe', 'spear']) add(`peklit_${k}`, { [`diamond_${k}`]: 1, peklit: 1 }, 1, 'smith');

// --- одежда ---
const ARMOR_COST = [5, 8, 7, 4];
for (const [m, mat] of [['leather', 'leather'], ['iron', 'iron'], ['gold', 'gold'], ['diamond', 'diamond']]) {
  ARMOR_PARTS.forEach((p, i) => add(`${m}_${p}`, { [mat]: ARMOR_COST[i] }, 1, 'bench'));
}
ARMOR_PARTS.forEach((p) => add(`peklit_${p}`, { [`diamond_${p}`]: 1, peklit: 1 }, 1, 'smith'));
// покраска кожаной одежды: кожаная вещь + краска (цвет добавляется к вещи)
for (const p of ARMOR_PARTS) for (const [c] of COLORS) R.push({ out: `leather_${p}`, need: { [`leather_${p}`]: 1, [`dye_${c}`]: 1 }, n: 1, color: c, dyeRecipe: true });

// --- печь (нужен уголь как топливо) ---
add('stone', { cobble: 8, coal: 1 }, 8, 'furnace');
add('smooth_stone', { stone: 8, coal: 1 }, 8, 'furnace');
add('glass', { sand: 8, coal: 1 }, 8, 'furnace');
add('glass', { red_sand: 8, coal: 1 }, 8, 'furnace');
add('terracotta', { clay: 8, coal: 1 }, 8, 'furnace');
add('bricks', { clay: 4, coal: 1 }, 4, 'furnace');
add('cooked_meat', { raw_meat: 1, '#planks': 1 }, 1, 'furnace');
add('cooked_meat', { raw_meat: 8, coal: 1 }, 8, 'furnace');
add('smooth_sandstone', { sandstone: 8, coal: 1 }, 8, 'furnace');
add('smooth_red_sandstone', { red_sandstone: 8, coal: 1 }, 8, 'furnace');
add('smooth_quartz', { quartz_block: 8, coal: 1 }, 8, 'furnace');
add('smooth_basalt', { basalt: 8, coal: 1 }, 8, 'furnace');
add('cracked_stone_bricks', { stone_bricks: 8, coal: 1 }, 8, 'furnace');
add('pekel_bricks', { pekelnik: 4, coal: 1 }, 4, 'furnace');
add('dye_green', { cactus: 1, coal: 1 }, 2, 'furnace');

// --- камни ---
add('stone_bricks', { stone: 4 }, 4, 'bench');
add('mossy_cobble', { cobble: 1, moss: 1 }, 1, 'bench');
add('mossy_stone_bricks', { stone_bricks: 1, moss: 1 }, 1, 'bench');
add('chiseled_stone_bricks', { stone_bricks: 1 }, 1, 'bench');
add('diorite', { cobble: 2, quartz: 2 }, 2, 'bench');
add('granite', { diorite: 1, quartz: 1 }, 1, 'bench');
add('andesite', { diorite: 1, cobble: 1 }, 2, 'bench');
for (const s of ['granite', 'diorite', 'andesite', 'tuff']) add(`polished_${s}`, { [s]: 4 }, 4, 'bench');
add('tuff_bricks', { polished_tuff: 4 }, 4, 'bench');
add('chiseled_tuff', { tuff_bricks: 1 }, 1, 'bench');
add('polished_slate', { cobbled_slate: 4 }, 4, 'bench');
add('slate_bricks', { polished_slate: 4 }, 4, 'bench');
add('slate_tiles', { slate_bricks: 4 }, 4, 'bench');
add('chiseled_slate', { polished_slate: 1 }, 1, 'bench');
add('polished_basalt', { basalt: 4 }, 4, 'bench');
add('quartz_block', { quartz: 4 });
add('quartz_bricks', { quartz_block: 4 }, 4, 'bench');
add('quartz_pillar', { quartz_block: 2 }, 2, 'bench');
add('chiseled_quartz', { quartz_block: 1 }, 1, 'bench');
add('sandstone', { sand: 4 });
add('cut_sandstone', { sandstone: 4 }, 4, 'bench');
add('chiseled_sandstone', { sandstone: 1 }, 1, 'bench');
add('red_sandstone', { red_sand: 4 });
add('cut_red_sandstone', { red_sandstone: 4 }, 4, 'bench');
add('chiseled_red_sandstone', { red_sandstone: 1 }, 1, 'bench');
add('mud', { dirt: 2, clay: 1 }, 2);
add('packed_mud', { mud: 2 }, 1);
add('mud_bricks', { packed_mud: 4 }, 4, 'bench');
add('polished_blackstone', { blackstone: 4 }, 4, 'bench');
add('blackstone_bricks', { polished_blackstone: 4 }, 4, 'bench');
add('red_pekel_bricks', { pekel_bricks: 2, mushroom_red: 2 }, 2, 'bench');
add('packed_ice', { ice: 9 }, 1, 'bench');
add('blue_ice', { packed_ice: 9 }, 1, 'bench');
add('coarse_dirt', { dirt: 2, gravel: 2 }, 4);

// --- металлы и камни-самоцветы ---
for (const m of ['coal', 'iron', 'gold', 'diamond', 'emerald', 'peklit']) {
  add(`${m}_block`, { [m]: 9 }, 1, 'bench');
  add(m, { [`${m}_block`]: 1 }, 9);
}
add('copper_block', { copper: 9 }, 1, 'bench');
add('lapis_block', { lapis: 9 }, 1, 'bench');
add('lapis', { lapis_block: 1 }, 9);
add('copper', { copper_block: 1 }, 9);
for (const p of ['', 'exposed_', 'weathered_', 'oxidized_']) add(`${p}cut_copper`, { [`${p}copper_block`]: 4 }, 4, 'bench');

// --- 0.3: новые блоки ---
add('polished_stone', { stone: 4 }, 4);
add('prismarine', { cobble: 4, dye_cyan: 1 }, 4, 'bench');
add('prismarine_bricks', { prismarine: 4 }, 4);
add('dark_prismarine', { prismarine: 4, dye_black: 1 }, 4, 'bench');
add('sea_lantern', { prismarine: 4, glowstone: 1 }, 1, 'bench');
add('sponge', { wet_sponge: 8, coal: 1 }, 8, 'furnace');
add('slime_block', { slimeball: 9 }, 1, 'bench');
add('slimeball', { slime_block: 1 }, 9);
add('honeycomb_block', { honeycomb: 4 });
add('star_stone_bricks', { star_stone: 4 }, 4);
add('purple_block', { quartz_block: 4, dye_purple: 1 }, 4, 'bench');
add('purple_pillar', { purple_block: 2 }, 2);
add('red_mushroom_block', { mushroom_red: 4 });
add('brown_mushroom_block', { mushroom_brown: 4 });
add('raw_iron_block', { iron_ore: 9 }, 1, 'bench');
add('raw_gold_block', { gold_ore: 9 }, 1, 'bench');
add('raw_copper_block', { copper_ore: 9 }, 1, 'bench');
add('red_dust_block', { red_dust: 9 }, 1, 'bench');
add('red_dust', { red_dust_block: 1 }, 9);
add('carved_pumpkin', { pumpkin: 1 });
add('jack_lantern', { carved_pumpkin: 1, torch: 1 });
add('beehive', { '#planks': 6, honeycomb: 3 }, 1, 'bench');
add('target', { hay: 1, red_dust: 4 }, 1, 'bench');
add('lodestone', { stone_bricks: 8, iron_block: 1 }, 1, 'bench');
add('note_block', { '#planks': 8, red_dust: 1 }, 1, 'bench');
add('jukebox', { '#planks': 8, diamond: 1 }, 1, 'bench');
add('tnt', { sand: 4, coal: 5 }, 1, 'bench');
add('flint', { gravel: 3 });
add('flint_and_steel', { iron: 1, flint: 1 });
add('beacon', { glass: 5, obsidian: 3, diamond: 1 }, 1, 'bench');
add('copper_grate', { copper_block: 4 }, 4, 'bench');
add('copper_bulb', { copper_block: 3, red_dust: 1, torch: 1 }, 4, 'bench');
add('lantern', { iron: 8, torch: 1 }, 1, 'bench');
add('soul_lantern', { iron: 7, torch: 1, soul_sand: 1 }, 1, 'bench');
add('campfire', { stick: 3, coal: 1, '#log': 3 }, 1, 'bench');
add('cauldron', { iron: 7 }, 1, 'bench');
add('ladder', { stick: 7 }, 3, 'bench');
add('oak_door', { oak_planks: 6 }, 3, 'bench');
add('iron_door', { iron: 6 }, 3, 'bench');
for (const [w] of WOODS) add(`${w}_fence`, { [`${w}_planks`]: 4, stick: 2 }, 3, 'bench');
for (const [c] of COLORS) {
  add(`powder_${c}`, { sand: 4, gravel: 4, [`dye_${c}`]: 1 }, 8, 'bench');
  add(`glazed_${c}`, { [`terracotta_${c}`]: 8, coal: 1 }, 8, 'furnace');
}

// --- ступеньки и плиты (для всех материалов) ---
for (const b of BLOCKS) {
  if (!b) continue;
  if (b.shape === 'stairs') add(b.key, { [b.key.slice(0, -7)]: 6 }, 4, 'bench');
  if (b.shape === 'slab') {
    const base = b.key.slice(0, -5);
    add(b.key, { [base]: 3 }, 6, 'bench');
    add(base, { [b.key]: 2 }, 1, 'bench');
  }
}

// --- краски из цветов ---
const DYES = {
  tulip_red: 'red', poppy: 'red', tulip_orange: 'orange', tulip_pink: 'pink', tulip_white: 'white',
  daisy: 'light_gray', dandelion: 'yellow', cornflower: 'blue', bluebell: 'purple', mushroom_brown: 'brown',
};
for (const [f, c] of Object.entries(DYES)) add(`dye_${c}`, { [f]: 1 }, 2);
add('dye_black', { coal: 1 }, 2);
add('dye_lime', { dye_green: 1, dye_white: 1 }, 2);
add('dye_cyan', { dye_green: 1, dye_blue: 1 }, 2);
add('dye_light_blue', { dye_blue: 1, dye_white: 1 }, 2);
add('dye_gray', { dye_black: 1, dye_white: 1 }, 2);
add('dye_light_gray', { dye_gray: 1, dye_white: 1 }, 2);
add('dye_magenta', { dye_purple: 1, dye_pink: 1 }, 2);
add('dye_purple', { dye_red: 1, dye_blue: 1 }, 2);
add('dye_pink', { dye_red: 1, dye_white: 1 }, 2);
add('dye_orange', { dye_red: 1, dye_yellow: 1 }, 2);
add('dye_brown', { dye_red: 1, dye_green: 1 }, 2);

// --- цветные блоки ---
for (const [c] of COLORS) {
  if (c !== 'white') add(`fluff_${c}`, { fluff_white: 1, [`dye_${c}`]: 1 });
  add(`concrete_${c}`, { sand: 4, gravel: 4, [`dye_${c}`]: 1 }, 8, 'bench');
  add(`terracotta_${c}`, { terracotta: 8, [`dye_${c}`]: 1 }, 8, 'bench');
  add(`glass_${c}`, { glass: 8, [`dye_${c}`]: 1 }, 8, 'bench');
}

// --- ткацкий станок: ковры и перекраска пуха ---
for (const [c] of COLORS) {
  add(`carpet_${c}`, { [`fluff_${c}`]: 2 }, 3, 'loom');
  if (c !== 'white') add(`carpet_${c}`, { carpet_white: 8, [`dye_${c}`]: 1 }, 8, 'loom');
}

// --- еда ---
add('bread', { wheat: 3 }, 1);
add('hay', { wheat: 9 }, 1);
add('wheat', { hay: 1 }, 9);
add('seeds', { wheat: 1 }, 2);
add('golden_apple', { apple: 1, gold: 8 }, 1, 'bench');
add('mushroom_soup', { mushroom_red: 1, mushroom_brown: 1 });
add('melon', { melon_slice: 9 });

// --- Пекло ---
add('portal_key', { obsidian: 4, diamond: 1 }, 1, 'bench');

// --- камнерез: из одного каменного блока — ступенька, две плиты, кирпичи и т.п. (выгоднее верстака) ---
{
  const stoneLike = (k) => BY_KEY[k] && BY_KEY[k].tool === 'pick';
  const cut = [];
  for (const r of R) {
    if (r.at !== 'bench') continue;
    const keys = Object.keys(r.need);
    if (keys.length !== 1 || keys[0][0] === '#' || !stoneLike(keys[0]) || !stoneLike(r.out)) continue;
    const per = BY_KEY[r.out].shape === 'slab' ? 2 : BY_KEY[r.out].shape === 'stairs' ? 1 : Math.max(1, Math.round(r.n / r.need[keys[0]]));
    cut.push({ out: r.out, need: { [keys[0]]: 1 }, n: per, at: 'cutter' });
  }
  R.push(...cut);
}

// теги: какие предметы подходят под '#…'
export const TAGS = {
  planks: (k) => ITEMS[k] && ITEMS[k].tags.includes('planks'),
  log: (k) => ITEMS[k] && ITEMS[k].tags.includes('log'),
  stone: (k) => k === 'cobble' || k === 'cobbled_slate' || k === 'blackstone',
};

export const RECIPES = R.filter((r) => ITEMS[r.out] && Object.keys(r.need).every((k) => k[0] === '#' || ITEMS[k]));
if (RECIPES.length !== R.length) console.warn('рецепты с неизвестными предметами:', R.filter((r) => !RECIPES.includes(r)));
void BY_KEY;
