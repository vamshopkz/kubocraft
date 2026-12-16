// Зелья Кубокрафта (только данные — их читают blocks.js, recipes.js и игрок).
// Строка: [ключ, «зелье ЧЕГО», цвет, эффекты [[эффект, сила, секунд]], долгое (секунд) или 0,
//          сильное [сила, секунд] или null, чем варить из «Странного зелья» (null — только из другого зелья)]
export const POTIONS = [
  ['night', 'ночного зрения', '#2a3ad8', [['night', 1, 180]], 480, null, 'golden_carrot'],
  ['invis', 'невидимости', '#9ea2b2', [['invis', 1, 180]], 480, null, null],
  ['leap', 'прыгучести', '#22e84c', [['jump', 1, 180]], 480, [2, 90], 'rabbit_foot'],
  ['fire_res', 'огнестойкости', '#f0a03a', [['fire_res', 1, 180]], 480, null, 'magma_cream'],
  ['swift', 'скорости', '#7cc6e6', [['speed', 1, 180]], 480, [2, 90], 'sugar'],
  ['slow', 'замедления', '#5a6c81', [['slow', 1, 90]], 240, [4, 20], null],
  ['turtle', 'черепашьей силы', '#8a6a9a', [['slow', 4, 20], ['resist', 3, 20]], 40, [[6, 4], 20], 'turtle_scute'],
  ['breath', 'подводного дыхания', '#2e5299', [['water_br', 1, 180]], 480, null, 'pufferfish'],
  ['heal', 'исцеления', '#f82423', [['heal', 1, 0]], 0, [2, 0], 'glistering_melon'],
  ['harm', 'вреда', '#5a0a10', [['harm', 1, 0]], 0, [2, 0], null],
  ['poison', 'отравления', '#4e9331', [['poison', 1, 45]], 90, [2, 21], 'spider_eye'],
  ['regen', 'восстановления', '#e05cb8', [['regen', 1, 45]], 90, [2, 22], 'ghast_tear'],
  ['strength', 'силы', '#b02a2a', [['strength', 1, 180]], 480, [2, 90], 'blaze_powder'],
  ['weak', 'слабости', '#484d48', [['weak', 1, 90]], 240, null, null],
  ['slow_fall', 'плавного падения', '#e8e8c8', [['slow_fall', 1, 90]], 240, null, 'phantom_membrane'],
  ['luck', 'удачи', '#33a800', [['luck', 1, 300]], 0, null, null],
  ['wind', 'ветряного заряда', '#bdc9ff', [['wind', 1, 180]], 0, null, 'breeze_rod'],
  ['weave', 'плетения', '#8a7a6a', [['weave', 1, 180]], 0, null, 'cobweb'],
  ['ooze', 'слизистости', '#99ffa3', [['ooze', 1, 180]], 0, null, 'slime_block'],
  ['infest', 'заражения', '#9cab9c', [['infest', 1, 180]], 0, null, 'stone'],
];
// «Испорченный паучий глаз» превращает одно зелье в другое
export const CORRUPT = [['swift', 'slow'], ['leap', 'slow'], ['heal', 'harm'], ['poison', 'harm'], ['night', 'invis']];
// простые зелья (без эффекта) — из них варят остальные
export const BASES = [
  ['water', 'Бутылка воды'], ['awkward', 'Странное зелье'], ['mundane', 'Простое зелье'], ['thick', 'Густое зелье'],
];
export const WATER = '#3a5cf0';

// все варианты: обычное, долгое, сильное
export function potionVariants() {
  const out = [];
  for (const [id, name, color, fx, long, strong] of POTIONS) {
    out.push({ id, base: id, name, color, fx, tag: '' });
    if (long) out.push({ id: id + '_long', base: id, name, color, fx: fx.map(([e, l]) => [e, l, long]), tag: ' (долгое)' });
    if (strong) out.push({ id: id + '_2', base: id, name, color, fx: fx.map(([e], i) => [e, Array.isArray(strong[0]) ? strong[0][i] : strong[0], strong[1]]), tag: ' II' });
  }
  return out;
}
