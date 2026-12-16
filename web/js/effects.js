// Эффекты Кубокрафта: от зелий, ядов, чар и монстров. Лежат прямо в игроке или существе: o.fx = { speed: { l: 1, t: 30 } }.
// [название, цвет, мгновенный]
export const FX = {
  speed: ['Скорость', '#7cc6e6'], slow: ['Замедление', '#5a6c81'], jump: ['Прыгучесть', '#22e84c'],
  strength: ['Сила', '#b02a2a'], weak: ['Слабость', '#484d48'], regen: ['Восстановление', '#e05cb8'],
  poison: ['Отравление', '#4e9331'], wither: ['Иссушение', '#352a27'], fire_res: ['Огнестойкость', '#f0a03a'],
  water_br: ['Подводное дыхание', '#2e5299'], night: ['Ночное зрение', '#2a3ad8'], invis: ['Невидимость', '#9ea2b2'],
  slow_fall: ['Плавное падение', '#e8e8c8'], resist: ['Сопротивление', '#99453a'], luck: ['Удача', '#33a800'],
  levitate: ['Левитация', '#ceffff'], hunger: ['Голод', '#587653'], absorb: ['Поглощение', '#2552a5'],
  wind: ['Ветряной заряд', '#bdc9ff'], weave: ['Плетение', '#8a7a6a'], ooze: ['Слизистость', '#99ffa3'], infest: ['Заражение', '#9cab9c'],
  heal: ['Исцеление', '#f82423', true], harm: ['Вред', '#5a0a10', true],
};
const ROMAN = ['', '', ' II', ' III', ' IV', ' V', ' VI'];
export const fxName = (id, l) => (FX[id] ? FX[id][0] : id) + (ROMAN[l] !== undefined ? ROMAN[l] : ' ' + l);

export const fxL = (o, id) => (o && o.fx && o.fx[id] && o.fx[id].t > 0 ? o.fx[id].l : 0);

// добавить эффект (мгновенные — сразу сработают через hooks)
export function addFx(o, id, l = 1, sec = 30, hooks) {
  if (!FX[id]) return;
  if (FX[id][2]) {
    const n = 4 * 2 ** (l - 1);
    const heal = (id === 'heal') !== !!o.undead;
    if (hooks) heal ? hooks.heal(n) : hooks.hurt(n * 1.5, 'magic');
    return;
  }
  o.fx = o.fx || {};
  const cur = o.fx[id];
  if (!cur || cur.l < l || (cur.l === l && cur.t < sec)) o.fx[id] = { l, t: sec };
}
export function clearFx(o) { o.fx = {}; o.fxT = {}; }

// каждый кадр: время идёт, яд и восстановление действуют
export function tickFx(o, dt, hooks) {
  if (!o.fx) return;
  o.fxT = o.fxT || {};
  for (const [id, e] of Object.entries(o.fx)) {
    e.t -= dt;
    if (e.t <= 0) { delete o.fx[id]; delete o.fxT[id]; if (hooks.changed) hooks.changed(); continue; }
    const every = { regen: 2.5, poison: 1.25, wither: 2 }[id];
    if (!every) continue;
    o.fxT[id] = (o.fxT[id] || 0) + dt;
    if (o.fxT[id] < every / e.l) continue;
    o.fxT[id] = 0;
    if (id === 'regen') hooks.heal(1);
    else if (id === 'poison') { if (o.undead) continue; if (hooks.hp() > 1) hooks.hurt(1, 'poison'); }
    else if (id === 'wither') hooks.hurt(1, 'wither');
  }
}
