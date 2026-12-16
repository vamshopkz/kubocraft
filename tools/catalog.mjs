// Выгружает список всех блоков и предметов (для листа с картинками) и проверяет, все ли картинки есть.
import { BLOCKS, ITEMS, allTextureNames } from '../web/js/blocks.js';
import { existsSync, writeFileSync } from 'node:fs';
const root = new URL('../web/textures/', import.meta.url).pathname;
const missing = allTextureNames().filter((n) => !existsSync(root + (n.startsWith('items/') ? n : 'blocks/' + n) + '.png'));
const out = Object.values(ITEMS).filter((it) => !(it.block != null && BLOCKS[it.block].hidden)).map((it) => {
  const b = it.block != null ? BLOCKS[it.block] : null;
  return { key: it.key, name: it.name, cat: it.cat, shape: b ? b.shape : 'item', tex: b ? b.tex : null, icon: it.icon.tex || null, layers: it.layers || null, dyeable: !!it.dyeable };
});
writeFileSync(new URL('../shots/catalog.json', import.meta.url), JSON.stringify(out));
console.log('блоков:', BLOCKS.length - 1, 'всего предметов:', out.length, 'нет картинок:', missing.length ? missing.join(', ') : 'нет');
