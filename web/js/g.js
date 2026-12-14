// Общее состояние игры (чтобы модули видели друг друга): мир, игрок, интерфейс, звуки, сеть…
export const G = {
  world: null,      // текущий мир (измерение, где игрок)
  dims: {},         // { overworld, hell }
  dim: 'overworld',
  meta: null,       // сохранённые данные мира (имя, зерно, режим, время…)
  player: null,
  ui: null,
  sky: null,
  mobs: null,
  items: null,
  net: null,
  sfx: null,
  settings: null,
  camera: null,
  scene: null,
  renderer: null,
  atlas: null,
  mats: null,
  time: 0,          // время суток в секундах
  paused: true,
  playing: false,
};
if (typeof window !== 'undefined') window.G = G;

export const DAY_LEN = 1200; // сколько секунд длятся сутки
